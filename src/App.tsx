import { useEffect, useMemo, useState } from 'react';
import { Activity, Archive, Bell, ArrowLeftRight, BookOpen, Building2, ChartNoAxesCombined, ChevronDown, ClipboardList, FileSpreadsheet, FileText, GraduationCap, LayoutDashboard, LogIn, Menu, School, Settings, ShieldCheck, Users, Wallet, X, LogOut, AlertTriangle, Wifi, WifiOff } from 'lucide-react';
import type { SectionKey, PortalUser, Role } from './types';
import { auth, db, functions as firebaseFunctions, firebaseConfigured } from './lib/firebase';
import { onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Network } from '@capacitor/network';
import SuperAdmin from './pages/SuperAdmin';
import Students from './pages/Students';
import Teachers from './pages/Teachers';
import SchoolRegistration from './components/SchoolRegistration';
import SyncControl from './components/SyncControl';
import AcademicModule from './pages/AcademicModule';
import OperationsModule from './pages/OperationsModule';
import TransfersModule from './pages/TransfersModule';
import AdminModule from './pages/AdminModule';
import BackupModule from './pages/BackupModule';
import Notifications from './pages/Notifications';

const navigation: { key: SectionKey; label: string; icon: typeof LayoutDashboard; group: string }[] = [
  { key: 'overview', label: 'Dashboard', icon: LayoutDashboard, group: 'General' },
  { key: 'schools', label: 'Schools', icon: School, group: 'Administration' },
  { key: 'students', label: 'Student Records', icon: GraduationCap, group: 'Academic Records' },
  { key: 'teachers', label: 'Teachers & Staff', icon: Users, group: 'Academic Records' },
  { key: 'enrollment', label: 'Class Enrollment', icon: BookOpen, group: 'Academic Records' },
  { key: 'attendance', label: 'Student Attendance', icon: ClipboardList, group: 'Academic Records' },
  { key: 'results', label: 'Results', icon: ChartNoAxesCombined, group: 'Academic Records' },
  { key: 'markaz', label: 'Markaz & Targets', icon: Building2, group: 'Additional Modules' },
  { key: 'funds', label: 'Funds / NSB / FTF', icon: Wallet, group: 'Additional Modules' },
  { key: 'documents', label: 'Documents', icon: FileText, group: 'Additional Modules' },
  { key: 'transfers', label: 'Transfers', icon: ArrowLeftRight, group: 'Administration' },
  { key: 'users', label: 'Users & Roles', icon: ShieldCheck, group: 'Super Admin' },
  { key: 'audit', label: 'Activity Logs', icon: Activity, group: 'Super Admin' },
  { key: 'settings', label: 'System Settings', icon: Settings, group: 'Super Admin' },
  { key: 'backup', label: 'Backup / Restore', icon: Archive, group: 'Administration' },
  { key: 'notifications', label: 'Notifications', icon: Bell, group: 'General' },
];
const titles: Record<SectionKey, string> = { overview: 'Main Dashboard', schools: 'School Management', students: 'Student Records', teachers: 'Teachers & Staff / Personal Service Record', enrollment: 'Class Enrollment', attendance: 'Student Attendance', results: 'Examination Results', markaz: 'Markaz & Enrollment Targets', funds: 'School Funds, NSB & FTF', documents: 'Document Records', transfers: 'Student Transfers', users: 'Users & Permissions', audit: 'Activity & Audit Logs', settings: 'System Settings', backup: 'Data Backup & Restore', notifications: 'Notifications' };
const stats = [{ label: 'Registered Schools', value: '—', note: 'After data connection' }, { label: 'Total Students', value: '—', note: 'Stored by school' }, { label: 'Teachers & Staff', value: '—', note: 'Including service records' }, { label: 'Pending Applications', value: '—', note: 'Approval Required' }];
const roleNames: Record<Role, string> = { super_admin: 'Super Admin', school_admin: 'School Admin', teacher: 'Teacher' };

function parseProfile(uid: string, email: string, raw: Record<string, unknown>): PortalUser | null {
  const role = raw.role;
  if (raw.active !== true || (role !== 'super_admin' && role !== 'school_admin' && role !== 'teacher')) return null;
  const schoolId = typeof raw.schoolId === 'string' ? raw.schoolId : undefined;
  const teacherId = typeof raw.teacherId === 'string' ? raw.teacherId : undefined;
  if (role === 'school_admin' && !schoolId) return null;
  if (role === 'teacher' && (!schoolId || !teacherId)) return null;
  return { uid, email, role, active: true, schoolId, teacherId };
}

function allowedNavigation(role: Role) {
  if (role === 'super_admin') return navigation;
  if (role === 'school_admin') return navigation.filter(n => !['schools', 'users', 'audit', 'settings'].includes(n.key));
  return navigation.filter(n => ['overview', 'teachers', 'documents', 'notifications'].includes(n.key));
}

function App() {
  const [section, setSection] = useState<SectionKey>('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [portalUser, setPortalUser] = useState<PortalUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [registrationVisible, setRegistrationVisible] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => { const online = () => setIsOnline(true); const offline = () => setIsOnline(false); window.addEventListener('online', online); window.addEventListener('offline', offline); return () => { window.removeEventListener('online', online); window.removeEventListener('offline', offline); }; }, []);
  // Native Android bridge: keep the portal's network badge/SyncControl in step with WebView connectivity.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let networkHandle: { remove: () => Promise<void> } | undefined;
    let backHandle: { remove: () => Promise<void> } | undefined;
    let alive = true;
    void Network.getStatus().then(status => { if (alive) { setIsOnline(status.connected); window.dispatchEvent(new Event(status.connected ? 'online' : 'offline')); } }).catch(() => undefined);
    void Network.addListener('networkStatusChange', status => {
      setIsOnline(status.connected);
      window.dispatchEvent(new Event(status.connected ? 'online' : 'offline'));
    }).then(handle => { networkHandle = handle; });
    void CapacitorApp.addListener('backButton', () => {
      if (menuOpen) { setMenuOpen(false); return; }
      if (section !== 'overview') { setSection('overview'); return; }
      void CapacitorApp.exitApp();
    }).then(handle => { backHandle = handle; });
    return () => { alive = false; void networkHandle?.remove(); void backHandle?.remove(); };
  }, [menuOpen, section]);
  useEffect(() => { if (!firebaseFunctions) return; let alive = true; httpsCallable(firebaseFunctions, 'getPublicRegistrationSettings')({}).then((result: { data: unknown }) => { if (alive) setRegistrationVisible((result.data as { signupButtonVisible?: boolean }).signupButtonVisible === true); }).catch(() => { if (alive) setRegistrationVisible(false); }); return () => { alive = false; }; }, [portalUser?.uid]);

  useEffect(() => {
    if (!auth || !db) { setAuthLoading(false); return; }
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser: User | null) => {
      setProfileError('');
      if (!firebaseUser) { setPortalUser(null); setAuthLoading(false); return; }
      setAuthLoading(true);
      try {
        // Trusted profile is looked up by Firebase Auth UID, never by a client-selected role.
        const profileSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (!profileSnap.exists()) {
          setPortalUser(null);
          setProfileError('You are signed in to Firebase, but no user profile was found in the users collection for this Auth UID. An administrator must securely link your profile.');
        } else {
          const profile = parseProfile(firebaseUser.uid, firebaseUser.email ?? '', profileSnap.data() as Record<string, unknown>);
          if (!profile) {
            setPortalUser(null);
            setProfileError('Your user profile is inactive or incomplete. Ask the administrator to verify your active role and the required schoolId / teacherId.');
          } else {
            setPortalUser(profile);
            setSection('overview');
          }
        }
      } catch {
        setPortalUser(null);
        setProfileError('User permissions could not be verified. Please check the Firestore connection and Security Rules.');
      } finally { setAuthLoading(false); }
    });
    return unsubscribe;
  }, []);

  const visibleNavigation = useMemo(() => portalUser ? allowedNavigation(portalUser.role) : [], [portalUser]);
  const signIn = async () => {
    setNotice('');
    if (!firebaseConfigured || !auth) { setNotice('Firebase is not connected. Add your Firebase Web App configuration to the .env file.'); return; }
    if (!email.trim() || !password) { setNotice('Please enter your email address and password.'); return; }
    setLoginBusy(true);
    try { await signInWithEmailAndPassword(auth, email.trim(), password); setPassword(''); }
    catch (error) {
      const code = (error as { code?: string }).code;
      const messages: Record<string, string> = {
        'auth/invalid-credential': 'Incorrect email address or password.',
        'auth/user-not-found': 'No account exists for this email address.',
        'auth/wrong-password': 'Incorrect password.',
        'auth/too-many-requests': 'Too many attempts. Please try again later.',
        'auth/network-request-failed': 'No internet connection. Reconnect and try again.',
        'auth/invalid-email': 'Please enter a valid email address.',
      };
      setNotice(messages[code ?? ''] ?? 'Login failed. Check Firebase Authentication settings and account status.');
    }
    finally { setLoginBusy(false); }
  };
  const resetPassword = async () => {
    setNotice('');
    if (!firebaseConfigured || !auth) { setNotice('Firebase must be configured before resetting your password.'); return; }
    if (!email.trim()) { setNotice('Enter your email address to reset your password.'); return; }
    setResetBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('If an account exists for this email, a password reset link has been sent. Check your Inbox and Spam folder.');
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'auth/invalid-email') setNotice('Please enter a valid email address.');
      else if (code === 'auth/network-request-failed') setNotice('No internet connection. Reconnect and try again.');
      else setNotice('The password reset request could not be completed. Check Firebase Authentication email action settings.');
    } finally { setResetBusy(false); }
  };
  const logout = async () => { if (auth) await signOut(auth); setPortalUser(null); setPassword(''); setSection('overview'); };

  if (authLoading) return <main className="login-shell"><section className="login-card"><div className="brand-mark"><School size={34}/></div><h1>Verifying portal access</h1><p className="muted">Checking Firebase sign-in and user permissions.</p></section></main>;

  if (!portalUser && registrationOpen) return <SchoolRegistration onBack={() => setRegistrationOpen(false)} />;

  if (!portalUser) return <main className="login-shell"><section className="login-card"><div className="brand-mark"><School size={34}/></div><p className="eyebrow">PUNJAB SCHOOL RECORD MANAGEMENT</p><h1>School Record Management Portal</h1><p className="muted">All school records in one secure, integrated system</p><div className="login-form"><label>Email Address<input dir="ltr" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@example.com" autoComplete="username"/></label><label>Password<input dir="ltr" type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password"/></label><button className="primary full" onClick={signIn} disabled={loginBusy}><LogIn size={18}/> {loginBusy ? 'Signing in…' : 'Login'}</button><button type="button" className="secondary full" onClick={resetPassword} disabled={resetBusy || loginBusy}>{resetBusy ? 'Sending request…' : 'Forgot password? Send reset link'}</button>{registrationVisible && <button type="button" className="secondary full" onClick={() => setRegistrationOpen(true)}>School Sign Up</button>}{notice && <p className="notice">{notice}</p>}{profileError && <div className="security-note profile-warning"><AlertTriangle size={20}/><span>{profileError}</span></div>}{profileError && auth?.currentUser && <button className="secondary full" onClick={logout}>Log Out</button>}</div><div className="login-foot"><span className={firebaseConfigured ? 'dot good' : 'dot warn'} />{firebaseConfigured ? 'Firebase configuration is available' : 'Firebase connection setup is pending'}</div></section><p className="copyright">© Punjab School Record Portal</p></main>;

  const groups = [...new Set(visibleNavigation.map(n=>n.group))];
  const displayName = portalUser.role === 'super_admin' ? 'Super Admin' : portalUser.role === 'school_admin' ? 'School Admin' : 'Teacher';
  return <div className="app-shell"><aside className={`sidebar ${menuOpen?'open':''}`}><div className="side-brand"><div className="brand-small"><School/></div><div><b>School Record</b><small>Management Portal</small></div><button className="icon-btn close-menu" onClick={()=>setMenuOpen(false)}><X/></button></div><div className="profile-mini"><div className="avatar">{portalUser.role==='super_admin'?'SA':portalUser.role==='school_admin'?'HA':'T'}</div><div><b>{displayName}</b><small>{roleNames[portalUser.role]}</small></div><ChevronDown size={16}/></div><nav>{groups.map(group=><div className="nav-group" key={group}><small>{group}</small>{visibleNavigation.filter(n=>n.group===group).map(item=>{const Icon=item.icon;return <button key={item.key} className={`nav-link ${section===item.key?'active':''}`} onClick={()=>{setSection(item.key);setMenuOpen(false)}}><Icon size={18}/><span>{item.label}</span></button>})}</div>)}</nav><div className="sidebar-bottom"><span className="dot good"/> Verified User</div></aside><div className="main-area"><header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMenuOpen(true)}><Menu/></button><div><span className="crumb">Punjab School Portal</span><h2>{titles[section]}</h2></div><div className="top-actions"><SyncControl user={portalUser}/><span className={`role-pill ${isOnline?'':'offline-pill'}`} title={isOnline?'Device is connected to the network':'Device is offline'}>{isOnline?<Wifi size={14}/>:<WifiOff size={14}/>} {isOnline?'Online':'Offline'}</span><span className="role-pill">{roleNames[portalUser.role]}</span><button className="logout" onClick={logout}><LogOut size={15}/> Log Out</button></div></header><main className="content"><div className="welcome"><div><p className="eyebrow">Welcome</p><h1>{displayName} Portal</h1><p>{portalUser.role==='teacher'?'View your service record and related information.':portalUser.role==='school_admin'?'Manage your school records.':'Manage schools, students, teachers, and academic records.'}</p></div><div className="date-chip">{portalUser.schoolId ? `School ID: ${portalUser.schoolId}` : 'Punjab · School Records'}</div></div>{portalUser.role==='super_admin' && section==='schools' ? <SuperAdmin/> : section==='students' ? <Students user={portalUser}/> : section==='teachers' ? <Teachers user={portalUser}/> : ['enrollment','attendance','results'].includes(section) ? <AcademicModule section={section} user={portalUser}/> : ['markaz','funds','documents'].includes(section) ? <OperationsModule section={section} user={portalUser}/> : section==='transfers' ? <TransfersModule user={portalUser}/> : ['users','audit','settings'].includes(section) ? <AdminModule section={section} user={portalUser}/> : section==='backup' ? <BackupModule user={portalUser}/> : section==='notifications' ? <Notifications user={portalUser}/> : section==='overview'?<><div className="stat-grid">{(portalUser.role==='teacher'?[{label:'Account Role',value:'Teacher',note:'Personal records only'},{label:'School Identity',value:'Available',note:'Linked School'},{label:'Service Record',value:'—',note:'Data module coming later'},{label:'Edit Permission',value:'No',note:'Corrections by application'}]:stats).map((s,i)=><div className="stat-card" key={s.label}><div className="stat-icon">{[<School/>,<GraduationCap/>,<Users/>,<ClipboardList/>][i]}</div><p>{s.label}</p><strong>{s.value}</strong><small>{s.note}</small></div>)}</div><div className="two-col"><section className="panel"><div className="panel-head"><h3>Key Modules</h3><span>Based on your permissions</span></div><div className="module-grid">{visibleNavigation.filter(n=>n.key!=='overview').slice(0,8).map(n=>{const Icon=n.icon;return <button className="module-tile" key={n.key} onClick={()=>setSection(n.key)}><Icon/><b>{n.label}</b><small>Open Module</small></button>})}</div></section><section className="panel"><div className="panel-head"><h3>Account Verification</h3><span>Firestore Profile</span></div><div className="check-row"><span className="check pending">✓</span><div><b>Firebase Authentication</b><small>Authentication identity received</small></div></div><div className="check-row"><span className="check pending">✓</span><div><b>Role and Active Status</b><small>{roleNames[portalUser.role]} · Active</small></div></div><div className="check-row"><span className="check pending">✓</span><div><b>School Scope</b><small>{portalUser.schoolId ?? 'Super Admin only'}</small></div></div><div className="security-note"><ShieldCheck size={20}/><span>This is a UI-level check. Firestore Security Rules and backend tests are also required for complete protection.</span></div></section></div></>:<section className="panel module-page"><div className="module-page-icon"><FileSpreadsheet size={26}/></div><h3>{titles[section]}</h3><p>This module is included in the portal master plan. Its Firestore read/write operations, form validation, permissions, and Excel workflows will be implemented in a later phase.</p><div className="feature-list"><span><ShieldCheck/> School-scoped data protection</span><span><Archive/> Saved history of changes and dates</span><span><FileSpreadsheet/> Excel Import / Export preparation</span></div><button className="secondary" onClick={()=>setSection('overview')}>Back to Dashboard</button></section>}<footer>Punjab School Record Management Portal <span>·</span> Version 1.13.0</footer></main></div></div>;
}
export default App;
