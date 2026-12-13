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
    if (!functions) { setMessage('Firebase کنکشن دستیاب نہیں۔'); return; }
    setBusy(true);
    try {
      const call = httpsCallable(functions, 'submitSchoolApplication');
      await call(form);
      setMessage('آپ کی درخواست کامیابی سے جمع ہو گئی ہے۔ منظوری کے بعد منتظم آپ سے رابطہ کرے گا۔');
      setForm(initial);
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      const msg = code.includes('failed-precondition') ? 'اس وقت رجسٹریشن بند ہے۔' : code.includes('already-exists') ? 'اس EMIS کوڈ پر درخواست یا اسکول پہلے سے موجود ہے۔' : code.includes('unavailable') || code.includes('deadline-exceeded') ? 'انٹرنیٹ یا سرور دستیاب نہیں؛ دوبارہ کوشش کریں۔' : 'درخواست جمع نہیں ہو سکی۔ تمام معلومات چیک کرکے دوبارہ کوشش کریں۔';
      setMessage(msg);
    } finally { setBusy(false); }
  };
  if (!settings) return <main className="login-shell"><section className="login-card"><p>رجسٹریشن کی دستیابی چیک ہو رہی ہے…</p></section></main>;
  if (!settings.signupButtonVisible || !settings.registrationEnabled) return <main className="login-shell"><section className="login-card"><div className="brand-mark"><School size={32}/></div><h1>اسکول رجسٹریشن فی الحال بند ہے</h1><p className="muted">نئی درخواستیں فی الحال وصول نہیں کی جا رہیں۔ براہِ کرم بعد میں دوبارہ تشریف لائیں۔</p><button className="secondary full" onClick={onBack}>لاگ اِن صفحے پر واپس جائیں</button></section></main>;
  const fields: { key: keyof FormData; label: string; type?: string; dir?: string }[] = [
    { key: 'schoolName', label: 'اسکول کا مکمل نام' }, { key: 'emisCode', label: 'EMIS کوڈ', dir: 'ltr' }, { key: 'district', label: 'ضلع' }, { key: 'tehsil', label: 'تحصیل' }, { key: 'applicantName', label: 'درخواست گزار کا نام' }, { key: 'applicantEmail', label: 'ای میل ایڈریس', type: 'email', dir: 'ltr' }, { key: 'phone', label: 'موبائل / فون نمبر', dir: 'ltr' }
  ];
  return <main className="login-shell"><section className="login-card registration-card"><div className="brand-mark"><School size={32}/></div><p className="eyebrow">SCHOOL APPLICATION</p><h1>نئے اسکول کی رجسٹریشن</h1><p className="muted">درخواست جمع ہونے کے بعد سپر ایڈمن کی منظوری ضروری ہوگی۔</p><form className="login-form" onSubmit={submit}>{fields.map(f=><label key={f.key}>{f.label}<input required dir={f.dir} type={f.type ?? 'text'} maxLength={f.key==='emisCode'?32:160} value={form[f.key]} onChange={e=>update(f.key,e.target.value)} /></label>)}<button className="primary full" type="submit" disabled={busy}>{busy ? 'درخواست جمع ہو رہی ہے…' : 'درخواست جمع کریں'} <ArrowRight size={17}/></button>{message && <div className="security-note"><CheckCircle2 size={18}/><span>{message}</span></div>}<button type="button" className="secondary full" onClick={onBack}>لاگ اِن پر واپس جائیں</button></form><p className="login-foot">اہم: اس مرحلے پر کوئی صارف اکاؤنٹ یا اسکول خودکار طور پر فعال نہیں ہوتا۔</p></section></main>;
}
