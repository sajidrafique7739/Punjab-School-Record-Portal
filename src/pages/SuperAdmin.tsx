import { useCallback, useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { AlertCircle, Building2, CheckCircle2, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import { db, functions } from '../lib/firebase';

type Application = { id: string; schoolName?: string; name?: string; emisCode?: string; district?: string; tehsil?: string; status?: string; applicationStatus?: string; createdAt?: { toDate?: () => Date } };
type School = { id: string; name?: string; emisCode?: string; district?: string; status?: string; applicationStatus?: string };
type Registration = { registrationEnabled?: boolean; signupButtonVisible?: boolean; approvalRequired?: boolean };
const label = (v?: string) => ({ pending: 'Pending', approved: 'Approved', rejected: 'Rejected', active: 'Active', suspended: 'Suspended' }[v ?? ''] ?? v ?? 'Unknown');

export default function SuperAdmin() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [settings, setSettings] = useState<Registration | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const refresh = useCallback(async () => {
    if (!db) { setError('Firebase is not configured. Add Web App settings to .env.'); return; }
    setBusy(true); setError('');
    try {
      if (!functions) throw new Error('Firebase Functions are not configured.');
      // Idempotent: creates the safe defaults only if the settings document is missing.
      await httpsCallable(functions, 'initializeRegistrationSettings')({});
      const [a, s, r] = await Promise.all([
        getDocs(query(collection(db, 'schoolApplications'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'schools'), orderBy('createdAt', 'desc'), limit(100))),
        getDoc(doc(db, 'systemSettings', 'registration')),
      ]);
      setApplications(a.docs.map(d => ({ id: d.id, ...d.data() } as Application)));
      setSchools(s.docs.map(d => ({ id: d.id, ...d.data() } as School)));
      setSettings(r.exists() ? r.data() as Registration : null);
      setLoaded(true);
    } catch (e) {
      console.error(e);
      setError('Could not retrieve data from Firestore. Check Security Rules, collection names, and index configuration.');
    } finally { setBusy(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const runAdminAction = async (name: string, payload: Record<string, unknown>) => {
    if (!functions) { setError('Firebase Functions are not configured.'); return; }
    setBusy(true); setError(''); setActionMessage('');
    try {
      const call = httpsCallable(functions, name);
      await call(payload);
      setActionMessage('Action completed successfully.');
      await refresh();
    } catch (e) {
      console.error(e);
      setError('Action failed. Check Super Admin permissions, Cloud Functions deployment, and Firebase connection.');
    } finally { setBusy(false); }
  };
  const pending = applications.filter(a => (a.status ?? a.applicationStatus) === 'pending').length;
  const active = schools.filter(s => s.status === 'active').length;
  const suspended = schools.filter(s => s.status === 'suspended').length;
  return <div className="admin-board" dir="ltr">
    <div className="admin-toolbar"><div><p className="eyebrow">SUPER ADMIN CONTROL CENTER</p><h3>Main Administration Control</h3><p>School applications, registration status, and institution overview</p></div><button className="secondary" onClick={() => void refresh()} disabled={busy}><RefreshCw size={16}/> {busy ? 'Loading…' : 'Refresh'}</button></div>
    {error && <div className="admin-alert"><AlertCircle size={18}/>{error}</div>}
    {actionMessage && <div className="security-note"><CheckCircle2 size={18}/>{actionMessage}</div>}
    <div className="admin-stats">
      <div className="admin-stat"><Building2/><span>Total Schools</span><b>{loaded ? schools.length : '—'}</b></div>
      <div className="admin-stat"><CheckCircle2/><span>Active Schools</span><b>{loaded ? active : '—'}</b></div>
      <div className="admin-stat"><AlertCircle/><span>Suspended Schools</span><b>{loaded ? suspended : '—'}</b></div>
      <div className="admin-stat"><Clock3/><span>Pending Applications</span><b>{loaded ? pending : '—'}</b></div>
    </div>
    <section className="panel admin-panel"><div className="panel-head"><h3>School Registration Control</h3><span>systemSettings/registration</span></div>
      {settings ? <div className="setting-grid"><div><span>New Registration</span><b className={settings.registrationEnabled ? 'state-on' : 'state-off'}>{settings.registrationEnabled ? 'Open' : 'Closed'}</b></div><div><span>Sign-up Button</span><b className={settings.signupButtonVisible ? 'state-on' : 'state-off'}>{settings.signupButtonVisible ? 'Visible' : 'Hidden'}</b></div><div><span>Approval Required</span><b>{settings.approvalRequired ? 'Yes' : 'No'}</b></div></div> : <p className="empty-note">Registration settings are not available yet, or permission to read them was denied.</p>}
      <div className="setting-actions"><button className="secondary" disabled={busy || !settings} onClick={() => void runAdminAction('updateRegistrationSettings', { registrationEnabled: !settings?.registrationEnabled, signupButtonVisible: Boolean(settings?.signupButtonVisible), approvalRequired: Boolean(settings?.approvalRequired) })}>Registration {settings?.registrationEnabled ? 'Closed' : 'Open'}</button><button className="secondary" disabled={busy || !settings} onClick={() => void runAdminAction('updateRegistrationSettings', { registrationEnabled: Boolean(settings?.registrationEnabled), signupButtonVisible: !settings?.signupButtonVisible, approvalRequired: Boolean(settings?.approvalRequired) })}>Sign-up Button {settings?.signupButtonVisible ? 'Hide' : 'Show'}</button><button className="secondary" disabled={busy || !settings} onClick={() => void runAdminAction('updateRegistrationSettings', { registrationEnabled: Boolean(settings?.registrationEnabled), signupButtonVisible: Boolean(settings?.signupButtonVisible), approvalRequired: !settings?.approvalRequired })}>Approval Required {settings?.approvalRequired ? 'Closed' : 'Require'}</button></div>
      <div className="security-note"><ShieldCheck size={18}/><span>All changes are processed through secure Cloud Functions; every change creates an audit log.</span></div>
    </section>
    <section className="panel admin-panel"><div className="panel-head"><h3>Recent School Applications</h3><span>Up to 50 records</span></div>
      {applications.length ? <div className="table-wrap"><table className="admin-table"><thead><tr><th>School</th><th>EMIS</th><th>District</th><th>Tehsil</th><th>Application</th><th>Action</th></tr></thead><tbody>{applications.map(a=><tr key={a.id}><td>{a.schoolName ?? a.name ?? '—'}</td><td dir="ltr">{a.emisCode ?? '—'}</td><td>{a.district ?? '—'}</td><td>{a.tehsil ?? '—'}</td><td><span className="status-chip">{label(a.status ?? a.applicationStatus)}</span></td><td>{(a.status ?? a.applicationStatus) === 'pending' ? <><button className="tiny-action" disabled={busy} onClick={() => void runAdminAction('reviewSchoolApplication', { applicationId: a.id, decision: 'approved' })}>Approved</button> <button className="tiny-action danger" disabled={busy} onClick={() => void runAdminAction('reviewSchoolApplication', { applicationId: a.id, decision: 'rejected' })}>Rejected</button></> : '—'}</td></tr>)}</tbody></table></div> : <p className="empty-note">{loaded ? 'No school applications are available yet.' : 'Loading data…'}</p>}
    </section>
    <section className="panel admin-panel"><div className="panel-head"><h3>School Directory</h3><span>Up to 100 records</span></div>
      {schools.length ? <div className="table-wrap"><table className="admin-table"><thead><tr><th>School</th><th>EMIS</th><th>District</th><th>Status</th><th>Action</th></tr></thead><tbody>{schools.map(s=><tr key={s.id}><td>{s.name ?? '—'}</td><td dir="ltr">{s.emisCode ?? '—'}</td><td>{s.district ?? '—'}</td><td><span className="status-chip">{label(s.status)}</span></td><td><button className="tiny-action" disabled={busy} onClick={() => void runAdminAction('setSchoolStatus', { schoolId: s.id, status: s.status === 'suspended' ? 'active' : 'suspended' })}>{s.status === 'suspended' ? 'Restore' : 'Suspend'}</button></td></tr>)}</tbody></table></div> : <p className="empty-note">{loaded ? 'No school records are available yet.' : 'Loading data…'}</p>}
    </section>
  </div>;
}
