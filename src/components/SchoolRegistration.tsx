import { useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { ArrowRight, CheckCircle2, School } from 'lucide-react';
import { functions } from '../lib/firebase';

type PublicSettings = { signupButtonVisible: boolean; registrationEnabled: boolean };
type FormData = { schoolName: string; emisCode: string; district: string; tehsil: string; applicantName: string; applicantEmail: string; phone: string };
const initial: FormData = { schoolName: '', emisCode: '', district: '', tehsil: '', applicantName: '', applicantEmail: '', phone: '' };
export default function SchoolRegistration({ onBack }: { onBack: () => void }) {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!functions) { setSettings({ signupButtonVisible: false, registrationEnabled: false }); return; }
    httpsCallable<Record<string, never>, PublicSettings>(functions, 'getPublicRegistrationSettings')({}).then(r => setSettings(r.data)).catch(() => setSettings({ signupButtonVisible: false, registrationEnabled: false }));
  }, []);
  const update = (key: keyof FormData, value: string) => setForm(old => ({ ...old, [key]: value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMessage('');
    if (!functions) { setMessage('Firebase connection is unavailable.'); return; }
    setBusy(true);
    try {
      const call = httpsCallable(functions, 'submitSchoolApplication');
      await call(form);
      setMessage('Your application was submitted successfully. The administrator will contact you after approval.');
      setForm(initial);
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      const msg = code.includes('failed-precondition') ? 'Registration is currently closed.' : code.includes('already-exists') ? 'An application or school with this EMIS code already exists.' : code.includes('unavailable') || code.includes('deadline-exceeded') ? 'Internet or server is unavailable. Please try again.' : 'Could not submit the application. Check all information and try again.';
      setMessage(msg);
    } finally { setBusy(false); }
  };
  if (!settings) return <main className="login-shell"><section className="login-card"><p>Checking registration availability…</p></section></main>;
  if (!settings.signupButtonVisible || !settings.registrationEnabled) return <main className="login-shell"><section className="login-card"><div className="brand-mark"><School size={32}/></div><h1>School Registration Is Currently Closed</h1><p className="muted">New applications are not being accepted at this time. Please try again later.</p><button className="secondary full" onClick={onBack}>Back to Login</button></section></main>;
  const fields: { key: keyof FormData; label: string; type?: string; dir?: string }[] = [
    { key: 'schoolName', label: 'Full School Name' }, { key: 'emisCode', label: 'EMIS Code', dir: 'ltr' }, { key: 'district', label: 'District' }, { key: 'tehsil', label: 'Tehsil' }, { key: 'applicantName', label: 'Applicant Name' }, { key: 'applicantEmail', label: 'Email Address', type: 'email', dir: 'ltr' }, { key: 'phone', label: 'Mobile / Phone Number', dir: 'ltr' }
  ];
  return <main className="login-shell"><section className="login-card registration-card"><div className="brand-mark"><School size={32}/></div><p className="eyebrow">SCHOOL APPLICATION</p><h1>School Sign Up</h1><p className="muted">Super Admin approval is required after submitting the application.</p><form className="login-form" onSubmit={submit}>{fields.map(f=><label key={f.key}>{f.label}<input required dir={f.dir} type={f.type ?? 'text'} maxLength={f.key==='emisCode'?32:160} value={form[f.key]} onChange={e=>update(f.key,e.target.value)} /></label>)}<button className="primary full" type="submit" disabled={busy}>{busy ? 'Submitting application…' : 'Submit Application'} <ArrowRight size={17}/></button>{message && <div className="security-note"><CheckCircle2 size={18}/><span>{message}</span></div>}<button type="button" className="secondary full" onClick={onBack}>Back to Login</button></form><p className="login-foot">Important: No user account or school is activated automatically at this stage.</p></section></main>;
}
