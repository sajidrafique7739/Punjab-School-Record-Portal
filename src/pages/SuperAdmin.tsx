import { useCallback, useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { AlertCircle, Building2, CheckCircle2, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import { db, functions } from '../lib/firebase';

type Application = { id: string; schoolName?: string; name?: string; emisCode?: string; district?: string; tehsil?: string; status?: string; applicationStatus?: string; createdAt?: { toDate?: () => Date } };
type School = { id: string; name?: string; emisCode?: string; district?: string; status?: string; applicationStatus?: string };
type Registration = { registrationEnabled?: boolean; signupButtonVisible?: boolean; approvalRequired?: boolean };
const label = (v?: string) => ({ pending: 'زیرِ التوا', approved: 'منظور', rejected: 'مسترد', active: 'فعال', suspended: 'معطل' }[v ?? ''] ?? v ?? 'نامعلوم');

export default function SuperAdmin() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [settings, setSettings] = useState<Registration | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const refresh = useCallback(async () => {
    if (!db) { setError('Firebase کنفیگریشن موجود نہیں؛ .env میں Web App کی معلومات شامل کریں۔'); return; }
    setBusy(true); setError('');
    try {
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
      setError('Firestore سے معلومات نہیں مل سکیں۔ Security Rules، collection names اور index configuration چیک کریں۔');
    } finally { setBusy(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const runAdminAction = async (name: string, payload: Record<string, unknown>) => {
    if (!functions) { setError('Firebase Functions کنفیگر نہیں۔'); return; }
    setBusy(true); setError(''); setActionMessage('');
    try {
      const call = httpsCallable(functions, name);
      await call(payload);
      setActionMessage('کارروائی کامیابی سے مکمل ہوئی۔');
      await refresh();
    } catch (e) {
      console.error(e);
      setError('کارروائی مکمل نہیں ہوئی۔ Super Admin اجازت، Cloud Functions deployment اور Firebase کنکشن چیک کریں۔');
    } finally { setBusy(false); }
  };
  const pending = applications.filter(a => (a.status ?? a.applicationStatus) === 'pending').length;
  const active = schools.filter(s => s.status === 'active').length;
  const suspended = schools.filter(s => s.status === 'suspended').length;
  return <div className="admin-board" dir="rtl">
    <div className="admin-toolbar"><div><p className="eyebrow">SUPER ADMIN CONTROL CENTER</p><h3>مرکزی انتظامی کنٹرول</h3><p>اسکول درخواستیں، رجسٹریشن کی حالت اور اداروں کا خلاصہ</p></div><button className="secondary" onClick={() => void refresh()} disabled={busy}><RefreshCw size={16}/> {busy ? 'لوڈ ہو رہا ہے…' : 'تازہ کریں'}</button></div>
    {error && <div className="admin-alert"><AlertCircle size={18}/>{error}</div>}
    {actionMessage && <div className="security-note"><CheckCircle2 size={18}/>{actionMessage}</div>}
    <div className="admin-stats">
      <div className="admin-stat"><Building2/><span>کل اسکول</span><b>{loaded ? schools.length : '—'}</b></div>
      <div className="admin-stat"><CheckCircle2/><span>فعال اسکول</span><b>{loaded ? active : '—'}</b></div>
      <div className="admin-stat"><AlertCircle/><span>معطل اسکول</span><b>{loaded ? suspended : '—'}</b></div>
      <div className="admin-stat"><Clock3/><span>زیرِ التوا درخواستیں</span><b>{loaded ? pending : '—'}</b></div>
    </div>
    <section className="panel admin-panel"><div className="panel-head"><h3>اسکول رجسٹریشن کنٹرول</h3><span>systemSettings/registration</span></div>
      {settings ? <div className="setting-grid"><div><span>نئی رجسٹریشن</span><b className={settings.registrationEnabled ? 'state-on' : 'state-off'}>{settings.registrationEnabled ? 'کھلی ہوئی' : 'بند'}</b></div><div><span>Signup بٹن</span><b className={settings.signupButtonVisible ? 'state-on' : 'state-off'}>{settings.signupButtonVisible ? 'نمایاں' : 'چھپا ہوا'}</b></div><div><span>منظوری لازمی</span><b>{settings.approvalRequired ? 'ہاں' : 'نہیں'}</b></div></div> : <p className="empty-note">رجسٹریشن سیٹنگ کا ریکارڈ ابھی موجود نہیں یا اسے پڑھنے کی اجازت نہیں۔</p>}
      <div className="setting-actions"><button className="secondary" disabled={busy || !settings} onClick={() => void runAdminAction('updateRegistrationSettings', { registrationEnabled: !settings?.registrationEnabled, signupButtonVisible: Boolean(settings?.signupButtonVisible), approvalRequired: Boolean(settings?.approvalRequired) })}>رجسٹریشن {settings?.registrationEnabled ? 'بند' : 'کھولیں'}</button><button className="secondary" disabled={busy || !settings} onClick={() => void runAdminAction('updateRegistrationSettings', { registrationEnabled: Boolean(settings?.registrationEnabled), signupButtonVisible: !settings?.signupButtonVisible, approvalRequired: Boolean(settings?.approvalRequired) })}>Signup بٹن {settings?.signupButtonVisible ? 'چھپائیں' : 'دکھائیں'}</button><button className="secondary" disabled={busy || !settings} onClick={() => void runAdminAction('updateRegistrationSettings', { registrationEnabled: Boolean(settings?.registrationEnabled), signupButtonVisible: Boolean(settings?.signupButtonVisible), approvalRequired: !settings?.approvalRequired })}>منظوری لازمی {settings?.approvalRequired ? 'بند' : 'لازم کریں'}</button></div>
      <div className="security-note"><ShieldCheck size={18}/><span>تمام تبدیلیاں محفوظ Cloud Functions کے ذریعے ہوتی ہیں؛ ہر تبدیلی کا audit log بنتا ہے۔</span></div>
    </section>
    <section className="panel admin-panel"><div className="panel-head"><h3>حالیہ اسکول درخواستیں</h3><span>زیادہ سے زیادہ 50 ریکارڈ</span></div>
      {applications.length ? <div className="table-wrap"><table className="admin-table"><thead><tr><th>اسکول</th><th>EMIS</th><th>ضلع</th><th>تحصیل</th><th>درخواست</th><th>عمل</th></tr></thead><tbody>{applications.map(a=><tr key={a.id}><td>{a.schoolName ?? a.name ?? '—'}</td><td dir="ltr">{a.emisCode ?? '—'}</td><td>{a.district ?? '—'}</td><td>{a.tehsil ?? '—'}</td><td><span className="status-chip">{label(a.status ?? a.applicationStatus)}</span></td><td>{(a.status ?? a.applicationStatus) === 'pending' ? <><button className="tiny-action" disabled={busy} onClick={() => void runAdminAction('reviewSchoolApplication', { applicationId: a.id, decision: 'approved' })}>منظور</button> <button className="tiny-action danger" disabled={busy} onClick={() => void runAdminAction('reviewSchoolApplication', { applicationId: a.id, decision: 'rejected' })}>مسترد</button></> : '—'}</td></tr>)}</tbody></table></div> : <p className="empty-note">{loaded ? 'ابھی کوئی اسکول درخواست دستیاب نہیں۔' : 'ڈیٹا لوڈ کیا جا رہا ہے۔'}</p>}
    </section>
    <section className="panel admin-panel"><div className="panel-head"><h3>اسکول ڈائریکٹری</h3><span>زیادہ سے زیادہ 100 ریکارڈ</span></div>
      {schools.length ? <div className="table-wrap"><table className="admin-table"><thead><tr><th>اسکول</th><th>EMIS</th><th>ضلع</th><th>حیثیت</th><th>عمل</th></tr></thead><tbody>{schools.map(s=><tr key={s.id}><td>{s.name ?? '—'}</td><td dir="ltr">{s.emisCode ?? '—'}</td><td>{s.district ?? '—'}</td><td><span className="status-chip">{label(s.status)}</span></td><td><button className="tiny-action" disabled={busy} onClick={() => void runAdminAction('setSchoolStatus', { schoolId: s.id, status: s.status === 'suspended' ? 'active' : 'suspended' })}>{s.status === 'suspended' ? 'بحال کریں' : 'معطل کریں'}</button></td></tr>)}</tbody></table></div> : <p className="empty-note">{loaded ? 'ابھی کوئی اسکول ریکارڈ دستیاب نہیں۔' : 'ڈیٹا لوڈ کیا جا رہا ہے۔'}</p>}
    </section>
  </div>;
}
