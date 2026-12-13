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
  { key: 'overview', label: 'ڈیش بورڈ', icon: LayoutDashboard, group: 'عمومی' },
  { key: 'schools', label: 'اسکولز', icon: School, group: 'انتظام' },
  { key: 'students', label: 'طلبہ کا ریکارڈ', icon: GraduationCap, group: 'تعلیمی ریکارڈ' },
  { key: 'teachers', label: 'اساتذہ و عملہ', icon: Users, group: 'تعلیمی ریکارڈ' },
  { key: 'enrollment', label: 'کلاس انرولمنٹ', icon: BookOpen, group: 'تعلیمی ریکارڈ' },
  { key: 'attendance', label: 'طلبہ کی حاضری', icon: ClipboardList, group: 'تعلیمی ریکارڈ' },
  { key: 'results', label: 'نتائج', icon: ChartNoAxesCombined, group: 'تعلیمی ریکارڈ' },
  { key: 'markaz', label: 'مارکاز و ٹارگٹس', icon: Building2, group: 'اضافی ماڈیولز' },
  { key: 'funds', label: 'فنڈز / NSB / FTF', icon: Wallet, group: 'اضافی ماڈیولز' },
  { key: 'documents', label: 'دستاویزات', icon: FileText, group: 'اضافی ماڈیولز' },
  { key: 'transfers', label: 'تبادلے', icon: ArrowLeftRight, group: 'انتظام' },
  { key: 'users', label: 'صارفین اور رولز', icon: ShieldCheck, group: 'سپر ایڈمن' },
  { key: 'audit', label: 'سرگرمی لاگز', icon: Activity, group: 'سپر ایڈمن' },
  { key: 'settings', label: 'سسٹم سیٹنگز', icon: Settings, group: 'سپر ایڈمن' },
  { key: 'backup', label: 'بیک اپ / بحالی', icon: Archive, group: 'انتظام' },
  { key: 'notifications', label: 'نوٹیفکیشنز', icon: Bell, group: 'عمومی' },
];
const titles: Record<SectionKey, string> = { overview: 'مرکزی ڈیش بورڈ', schools: 'اسکول مینجمنٹ', students: 'طلبہ کا ریکارڈ', teachers: 'اساتذہ و عملہ / ذاتی سروس ریکارڈ', enrollment: 'کلاس انرولمنٹ', attendance: 'طلبہ کی حاضری', results: 'امتحانی نتائج', markaz: 'مارکاز اور انرولمنٹ ٹارگٹس', funds: 'اسکول فنڈز، NSB اور FTF', documents: 'دستاویزات کا ریکارڈ', transfers: 'طلبہ کے تبادلے', users: 'صارفین اور اجازتیں', audit: 'سرگرمی اور آڈٹ لاگز', settings: 'سسٹم سیٹنگز', backup: 'ڈیٹا بیک اپ اور بحالی', notifications: 'نوٹیفکیشنز' };
const stats = [{ label: 'رجسٹرڈ اسکولز', value: '—', note: 'ڈیٹا کنکشن کے بعد' }, { label: 'کل طلبہ', value: '—', note: 'اسکول کے مطابق محفوظ' }, { label: 'اساتذہ و عملہ', value: '—', note: 'سروس ریکارڈ سمیت' }, { label: 'زیرِ التوا درخواستیں', value: '—', note: 'منظوری درکار' }];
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
          setProfileError('You are signed in to Firebase, but no user profile was found for this Auth UID. Please contact the administrator.');
        } else {
          const profile = parseProfile(firebaseUser.uid, firebaseUser.email ?? '', profileSnap.data() as Record<string, unknown>);
          if (!profile) {
            setPortalUser(null);
            setProfileError('صارف پروفائل غیر فعال یا نامکمل ہے۔ فعال رول اور مطلوبہ schoolId / teacherId کی تصدیق منتظم سے کروائیں۔');
          } else {
            setPortalUser(profile);
            setSection('overview');
          }
        }
      } catch (error) {
        setPortalUser(null);
        const firestoreError = error as { code?: string; message?: string };
        const errorCode = firestoreError.code ?? 'unknown';
        const errorMessage = firestoreError.message ?? 'No additional details provided';
        setProfileError(`Firestore profile read failed (${errorCode}): ${errorMessage}`);
      } finally { setAuthLoading(false); }
    });
    return unsubscribe;
  }, []);

  const visibleNavigation = useMemo(() => portalUser ? allowedNavigation(portalUser.role) : [], [portalUser]);
  const signIn = async () => {
    setNotice('');
    if (!firebaseConfigured || !auth) { setNotice('Firebase is not connected yet. Add your Firebase Web App settings to the .env file.'); return; }
    if (!email.trim() || !password) { setNotice('Please enter your email address and password.'); return; }
    setLoginBusy(true);
    try { await signInWithEmailAndPassword(auth, email.trim(), password); setPassword(''); }
    catch (error) {
      const code = (error as { code?: string }).code;
      const messages: Record<string, string> = {
        'auth/invalid-credential': 'Incorrect email address or password.',
        'auth/user-not-found': 'No account exists with this email address.',
        'auth/wrong-password': 'Incorrect password.',
        'auth/too-many-requests': 'Too many attempts. Please try again later.',
        'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
        'auth/invalid-email': 'Please enter a valid email address.',
      };
      setNotice(messages[code ?? ''] ?? 'Login failed. Check Firebase Authentication settings and your account status.');
    }
    finally { setLoginBusy(false); }
  };
  const resetPassword = async () => {
    setNotice('');
    if (!firebaseConfigured || !auth) { setNotice('Firebase must be configured before you can reset your password.'); return; }
    if (!email.trim()) { setNotice('Enter your email address first to reset your password.'); return; }
    setResetBusy(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.');
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'auth/invalid-email') setNotice('Please enter a valid email address.');
      else if (code === 'auth/network-request-failed') setNotice('Network error. Check your internet connection and try again.');
      else setNotice('Password reset could not be completed. Check Firebase Authentication email action settings.');
    } finally { setResetBusy(false); }
  };
  const logout = async () => { if (auth) await signOut(auth); setPortalUser(null); setPassword(''); setSection('overview'); };

  if (authLoading) return <main className="login-shell"><section className="login-card"><div className="brand-mark"><School size={34}/></div><h1>Verifying Portal Access</h1><p className="muted">Checking your Firebase sign-in and user permissions.</p></section></main>;

  if (!portalUser && registrationOpen) return <SchoolRegistration onBack={() => setRegistrationOpen(false)} />;

  if (!portalUser) return <main className="login-shell"><section className="login-card"><div className="brand-mark"><School size={34}/></div><p className="eyebrow">PUNJAB SCHOOL RECORD MANAGEMENT</p><h1>School Record Management Portal</h1><p className="muted">All school records in one secure and integrated system</p><div className="login-form"><label>Email Address<input dir="ltr" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@example.com" autoComplete="username"/></label><label>Password<input dir="ltr" type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="اپنا Password درج کریں" autoComplete="current-password"/></label><button className="primary full" onClick={signIn} disabled={loginBusy}><LogIn size={18}/> {loginBusy ? 'Signing in…' : 'Login'}</button><button type="button" className="secondary full" onClick={resetPassword} disabled={resetBusy || loginBusy}>{resetBusy ? 'Sending request…' : 'Password بھول گئے؟ ری سیٹ لنک بھیجیں'}</button>{registrationVisible && <button type="button" className="secondary full" onClick={() => setRegistrationOpen(true)}>School Sign Up</button>}{notice && <p className="notice">{notice}</p>}{profileError && <div className="security-note profile-warning"><AlertTriangle size={20}/><span>{profileError}</span></div>}{profileError && auth?.currentUser && <button className="secondary full" onClick={logout}>Log Out</button>}</div><div className="login-foot"><span className={firebaseConfigured ? 'dot good' : 'dot warn'} />{firebaseConfigured ? 'Firebase is configured' : 'Firebase configuration is missing'}</div></section><p className="copyright">© Punjab School Record Portal</p></main>;

  const groups = [...new Set(visibleNavigation.map(n=>n.group))];
  const displayName = portalUser.role === 'super_admin' ? 'مرکزی منتظم' : portalUser.role === 'school_admin' ? 'اسکول منتظم' : 'استاد';
  return <div className="app-shell"><aside className={`sidebar ${menuOpen?'open':''}`}><div className="side-brand"><div className="brand-small"><School/></div><div><b>اسکول ریکارڈ</b><small>مینجمنٹ پورٹل</small></div><button className="icon-btn close-menu" onClick={()=>setMenuOpen(false)}><X/></button></div><div className="profile-mini"><div className="avatar">{portalUser.role==='super_admin'?'SA':portalUser.role==='school_admin'?'HA':'T'}</div><div><b>{displayName}</b><small>{roleNames[portalUser.role]}</small></div><ChevronDown size={16}/></div><nav>{groups.map(group=><div className="nav-group" key={group}><small>{group}</small>{visibleNavigation.filter(n=>n.group===group).map(item=>{const Icon=item.icon;return <button key={item.key} className={`nav-link ${section===item.key?'active':''}`} onClick={()=>{setSection(item.key);setMenuOpen(false)}}><Icon size={18}/><span>{item.label}</span></button>})}</div>)}</nav><div className="sidebar-bottom"><span className="dot good"/> تصدیق شدہ صارف</div></aside><div className="main-area"><header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMenuOpen(true)}><Menu/></button><div><span className="crumb">Punjab School Portal</span><h2>{titles[section]}</h2></div><div className="top-actions"><SyncControl user={portalUser}/><span className={`role-pill ${isOnline?'':'offline-pill'}`} title={isOnline?'ڈیوائس نیٹ ورک سے منسلک ہے':'ڈیوائس آف لائن ہے'}>{isOnline?<Wifi size={14}/>:<WifiOff size={14}/>} {isOnline?'آن لائن':'آف لائن'}</span><span className="role-pill">{roleNames[portalUser.role]}</span><button className="logout" onClick={logout}><LogOut size={15}/> لاگ آؤٹ</button></div></header><main className="content"><div className="welcome"><div><p className="eyebrow">خوش آمدید</p><h1>{displayName} کا پورٹل</h1><p>{portalUser.role==='teacher'?'اپنا سروس ریکارڈ اور متعلقہ معلومات دیکھیں۔':portalUser.role==='school_admin'?'اپنے اسکول کا ریکارڈ منظم کریں۔':'اسکول، طلبہ، اساتذہ اور تعلیمی ریکارڈ کا انتظام کریں۔'}</p></div><div className="date-chip">{portalUser.schoolId ? `School ID: ${portalUser.schoolId}` : 'Punjab · School Records'}</div></div>{portalUser.role==='super_admin' && section==='schools' ? <SuperAdmin/> : section==='students' ? <Students user={portalUser}/> : section==='teachers' ? <Teachers user={portalUser}/> : ['enrollment','attendance','results'].includes(section) ? <AcademicModule section={section} user={portalUser}/> : ['markaz','funds','documents'].includes(section) ? <OperationsModule section={section} user={portalUser}/> : section==='transfers' ? <TransfersModule user={portalUser}/> : ['users','audit','settings'].includes(section) ? <AdminModule section={section} user={portalUser}/> : section==='backup' ? <BackupModule user={portalUser}/> : section==='notifications' ? <Notifications user={portalUser}/> : section==='overview'?<><div className="stat-grid">{(portalUser.role==='teacher'?[{label:'اکاؤنٹ رول',value:'Teacher',note:'صرف ذاتی ریکارڈ'},{label:'اسکول شناخت',value:'موجود',note:'منسلک اسکول'},{label:'سروس ریکارڈ',value:'—',note:'ڈیٹا ماڈیول بعد میں'},{label:'ترمیم کی اجازت',value:'نہیں',note:'درخواست کے ذریعے اصلاح'}]:stats).map((s,i)=><div className="stat-card" key={s.label}><div className="stat-icon">{[<School/>,<GraduationCap/>,<Users/>,<ClipboardList/>][i]}</div><p>{s.label}</p><strong>{s.value}</strong><small>{s.note}</small></div>)}</div><div className="two-col"><section className="panel"><div className="panel-head"><h3>اہم ماڈیولز</h3><span>آپ کی اجازت کے مطابق</span></div><div className="module-grid">{visibleNavigation.filter(n=>n.key!=='overview').slice(0,8).map(n=>{const Icon=n.icon;return <button className="module-tile" key={n.key} onClick={()=>setSection(n.key)}><Icon/><b>{n.label}</b><small>ماڈیول کھولیں</small></button>})}</div></section><section className="panel"><div className="panel-head"><h3>اکاؤنٹ کی تصدیق</h3><span>Firestore پروفائل</span></div><div className="check-row"><span className="check pending">✓</span><div><b>Firebase Authentication</b><small>لاگ اِن شناخت موصول ہوئی</small></div></div><div className="check-row"><span className="check pending">✓</span><div><b>رول اور فعال حالت</b><small>{roleNames[portalUser.role]} · Active</small></div></div><div className="check-row"><span className="check pending">✓</span><div><b>اسکول کی حد بندی</b><small>{portalUser.schoolId ?? 'صرف مرکزی منتظم'}</small></div></div><div className="security-note"><ShieldCheck size={20}/><span>یہ تصدیق UI کی سطح پر ہے؛ مکمل تحفظ کے لیے Firestore Security Rules اور backend tests بھی لازم ہیں۔</span></div></section></div></>:<section className="panel module-page"><div className="module-page-icon"><FileSpreadsheet size={26}/></div><h3>{titles[section]}</h3><p>یہ ماڈیول پورٹل کے ماسٹر پلان میں شامل ہے۔ اس کی اصل Firestore reading/writing، فارم validation، اجازتیں اور Excel کارروائیاں اگلے مرحلے میں نافذ کی جائیں گی۔</p><div className="feature-list"><span><ShieldCheck/> اسکول کے مطابق ڈیٹا کی پابندی</span><span><Archive/> تبدیلیوں اور تاریخ کا محفوظ ریکارڈ</span><span><FileSpreadsheet/> Excel امپورٹ / ایکسپورٹ کی تیاری</span></div><button className="secondary" onClick={()=>setSection('overview')}>ڈیش بورڈ پر واپس جائیں</button></section>}<footer>Punjab School Record Management Portal <span>·</span> ورژن 1.12.0</footer></main></div></div>;
}
export default App;
