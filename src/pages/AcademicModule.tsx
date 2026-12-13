import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { BookOpen, ClipboardCheck, ChartNoAxesCombined, Plus, RefreshCw, Search, Edit3, Archive } from 'lucide-react';
import { db } from '../lib/firebase';
import type { PortalUser, SectionKey } from '../types';

type Field = { key: string; label: string; required?: boolean; type?: string; options?: string[] };
type Config = { title: string; collection: string; description: string; icon: typeof BookOpen; fields: Field[] };
const configs: Partial<Record<SectionKey, Config>> = {
  enrollment: { title: 'کلاس انرولمنٹ', collection: 'classEnrollments', description: 'تعلیمی سیشن، کلاس، سیکشن اور طلبہ کی تعداد کا ریکارڈ', icon: BookOpen, fields: [
    { key: 'session', label: 'تعلیمی سیشن', required: true }, { key: 'className', label: 'کلاس', required: true, options: ['Nursery','KG','Prep','1','2','3','4','5','6','7','8','9','10'] }, { key: 'section', label: 'سیکشن' }, { key: 'boys', label: 'طلبہ (لڑکے)', type: 'number' }, { key: 'girls', label: 'طالبات (لڑکیاں)', type: 'number' }, { key: 'teacherName', label: 'کلاس ٹیچر' }, { key: 'remarks', label: 'نوٹس' }
  ] },
  attendance: { title: 'طلبہ کی حاضری', collection: 'studentAttendance', description: 'روزانہ کلاس اور سیکشن کی مجموعی حاضری', icon: ClipboardCheck, fields: [
    { key: 'date', label: 'تاریخ', required: true, type: 'date' }, { key: 'session', label: 'تعلیمی سیشن', required: true }, { key: 'className', label: 'کلاس', required: true }, { key: 'section', label: 'سیکشن' }, { key: 'total', label: 'کل طلبہ', required: true, type: 'number' }, { key: 'present', label: 'حاضر', required: true, type: 'number' }, { key: 'absent', label: 'غیر حاضر', required: true, type: 'number' }, { key: 'remarks', label: 'وجہ / نوٹس' }
  ] },
  results: { title: 'امتحانی نتائج', collection: 'studentResults', description: 'طالب علم، امتحان، مضمون اور حاصل کردہ نمبروں کا ریکارڈ', icon: ChartNoAxesCombined, fields: [
    { key: 'session', label: 'تعلیمی سیشن', required: true }, { key: 'studentId', label: 'Student ID', required: true }, { key: 'studentName', label: 'طالب علم کا نام', required: true }, { key: 'className', label: 'کلاس', required: true }, { key: 'exam', label: 'امتحان', required: true, options: ['First Term','Mid Term','Third Term','Annual'] }, { key: 'subject', label: 'مضمون', required: true }, { key: 'totalMarks', label: 'کل نمبر', required: true, type: 'number' }, { key: 'obtainedMarks', label: 'حاصل کردہ نمبر', required: true, type: 'number' }, { key: 'remarks', label: 'ریمارکس' }
  ] }
};
const emptyDraft = (fields: Field[]) => Object.fromEntries(fields.map(f => [f.key, f.type === 'date' ? new Date().toISOString().slice(0,10) : ''])) as Record<string,string>;

export default function AcademicModule({ section, user }: { section: SectionKey; user: PortalUser }) {
  const config = configs[section];
  const [rows, setRows] = useState<(Record<string, any> & { id: string })[]>([]);
  const [draft, setDraft] = useState<Record<string,string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canManage = user.role === 'school_admin' && !!user.schoolId;

  const load = useCallback(async () => {
    if (!db || !config) return;
    setBusy(true); setError('');
    try {
      const base = collection(db, config.collection);
      const q = user.role === 'super_admin' ? query(base) : user.schoolId ? query(base, where('schoolId', '==', user.schoolId)) : null;
      if (!q) { setRows([]); return; }
      const snap = await getDocs(q);
      setRows(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) { setError(e instanceof Error ? e.message : 'ریکارڈ لوڈ نہیں ہو سکا۔ سکیورٹی رولز اور انڈیکس چیک کریں۔'); }
    finally { setBusy(false); }
  }, [config, user.role, user.schoolId]);
  useEffect(() => { void load(); }, [load]);

  const startNew = () => { if (!config) return; setEditing(null); setDraft(emptyDraft(config.fields)); setFormOpen(true); setError(''); setMessage(''); };
  const startEdit = (row: Record<string, any> & {id:string}) => { if (!config) return; setEditing(row.id); setDraft(Object.fromEntries(config.fields.map(f => [f.key, String(row[f.key] ?? '')]))); setFormOpen(true); setError(''); setMessage(''); };
  const save = async () => {
    if (!db || !config || !user.schoolId || !canManage) return;
    const missing = config.fields.find(f => f.required && !String(draft[f.key] ?? '').trim());
    if (missing) { setError(`${missing.label} لازمی ہے۔`); return; }
    if (section === 'attendance') {
      const total = Number(draft.total), present = Number(draft.present), absent = Number(draft.absent);
      if ([total,present,absent].some(n => !Number.isFinite(n) || n < 0) || present + absent !== total) { setError('حاضر اور غیر حاضر طلبہ کا مجموعہ کل طلبہ کے برابر ہونا چاہیے۔'); return; }
    }
    if (section === 'results') {
      const total = Number(draft.totalMarks), obtained = Number(draft.obtainedMarks);
      if (!Number.isFinite(total) || !Number.isFinite(obtained) || total <= 0 || obtained < 0 || obtained > total) { setError('حاصل کردہ نمبر صفر یا اس سے زیادہ اور کل نمبروں سے کم یا برابر ہونے چاہئیں۔'); return; }
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const payload: Record<string, unknown> = { ...draft, schoolId: user.schoolId, updatedAt: serverTimestamp(), updatedBy: user.uid };
      for (const f of config.fields) if (f.type === 'number') payload[f.key] = Number(draft[f.key] || 0);
      if (editing) await updateDoc(doc(db, config.collection, editing), payload);
      else await addDoc(collection(db, config.collection), { ...payload, createdAt: serverTimestamp(), createdBy: user.uid, status: 'active' });
      setFormOpen(false); setEditing(null); setMessage('ریکارڈ کامیابی سے محفوظ ہو گیا۔'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'ریکارڈ محفوظ نہیں ہو سکا۔'); }
    finally { setBusy(false); }
  };
  const archive = async (id: string) => {
    if (!db || !config || !canManage || !window.confirm('کیا آپ یہ ریکارڈ آرکائیو کرنا چاہتے ہیں؟')) return;
    setBusy(true); setError('');
    try { await updateDoc(doc(db, config.collection, id), { status: 'archived', archivedAt: serverTimestamp(), updatedBy: user.uid }); await load(); setMessage('ریکارڈ آرکائیو ہو گیا۔'); }
    catch (e) { setError(e instanceof Error ? e.message : 'ریکارڈ آرکائیو نہیں ہوا۔'); }
    finally { setBusy(false); }
  };
  const shown = useMemo(() => rows.filter(r => r.status !== 'archived' && Object.values(r).some(v => String(v ?? '').toLowerCase().includes(search.toLowerCase()))), [rows, search]);
  if (!config) return null;
  const Icon = config.icon;
  return <div className="students-module"><section className="panel">
    <div className="students-toolbar"><div><div className="module-page-icon"><Icon/></div><h3>{config.title}</h3><p className="muted">{config.description} · اسکول کے مطابق محفوظ ریکارڈ</p></div><div className="student-actions"><button className="secondary" onClick={() => void load()} disabled={busy}><RefreshCw size={16}/> تازہ کریں</button>{canManage && <button className="primary" onClick={startNew}><Plus size={16}/> نیا ریکارڈ</button>}</div></div>
    <label className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="ریکارڈ تلاش کریں"/></label>
    {error && <p className="notice error-notice">{error}</p>}{message && <p className="notice">{message}</p>}
    <div className="table-wrap"><table className="data-table"><thead><tr>{config.fields.map(f=><th key={f.key}>{f.label}</th>)}{canManage&&<th>عمل</th>}</tr></thead><tbody>{shown.map(row=><tr key={row.id}>{config.fields.map(f=><td key={f.key}>{String(row[f.key] ?? '—')}</td>)}{canManage&&<td><div className="row-actions"><button className="icon-action" title="ترمیم" onClick={()=>startEdit(row)}><Edit3 size={16}/></button><button className="icon-action danger" title="آرکائیو" onClick={()=>void archive(row.id)}><Archive size={16}/></button></div></td>}</tr>)}</tbody></table>{!shown.length&&<p className="empty-state">{busy?'ریکارڈ لوڈ ہو رہے ہیں…':'اس ماڈیول میں ابھی کوئی ریکارڈ موجود نہیں۔'}</p>}</div>
    <p className="students-footnote">دکھائے گئے ریکارڈ: {shown.length} · مستقل حذف کے بجائے آرکائیو استعمال ہوتا ہے۔</p>
  </section>
  {formOpen&&<section className="panel"><div className="modal-head"><div><h3>{editing?'ریکارڈ میں ترمیم':'نیا ریکارڈ'}</h3><p>تمام لازمی معلومات درج کریں۔</p></div><button className="secondary" onClick={()=>setFormOpen(false)}>بند کریں</button></div><div className="student-form-grid">{config.fields.map(f=><label key={f.key}>{f.label}{f.required?' *':''}{f.options?<select value={draft[f.key]??''} onChange={e=>setDraft(p=>({...p,[f.key]:e.target.value}))}><option value="">منتخب کریں</option>{f.options.map(o=><option key={o} value={o}>{o}</option>)}</select>:<input type={f.type||'text'} min={f.type==='number'?0:undefined} value={draft[f.key]??''} onChange={e=>setDraft(p=>({...p,[f.key]:e.target.value}))}/>}</label>)}</div><div className="modal-actions"><button className="secondary" onClick={()=>setFormOpen(false)}>منسوخ</button><button className="primary" disabled={busy} onClick={()=>void save()}>{busy?'محفوظ ہو رہا ہے…':'محفوظ کریں'}</button></div></section>}
  </div>;
}
