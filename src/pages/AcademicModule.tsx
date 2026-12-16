import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where, type DocumentData } from 'firebase/firestore';
import { BookOpen, ClipboardCheck, ChartNoAxesCombined, Plus, RefreshCw, Search, Edit3, Archive } from 'lucide-react';
import { db } from '../lib/firebase';
import type { PortalUser, SectionKey } from '../types';

type Field = { key: string; label: string; required?: boolean; type?: string; options?: string[] };
type Config = { title: string; collection: string; description: string; icon: typeof BookOpen; fields: Field[] };
const configs: Partial<Record<SectionKey, Config>> = {
  enrollment: { title: 'Class Enrollment', collection: 'classEnrollments', description: 'Records of academic sessions, classes, sections, and student counts', icon: BookOpen, fields: [
    { key: 'session', label: 'Academic Session', required: true }, { key: 'className', label: 'Class', required: true, options: ['Nursery','KG','Prep','1','2','3','4','5','6','7','8','9','10'] }, { key: 'section', label: 'Section' }, { key: 'boys', label: 'Students (Boys)', type: 'number' }, { key: 'girls', label: 'Students (Girls)', type: 'number' }, { key: 'teacherName', label: 'Class Teacher' }, { key: 'remarks', label: 'Notes' }
  ] },
  attendance: { title: 'Student Attendance', collection: 'studentAttendance', description: 'Daily attendance summary by class and section', icon: ClipboardCheck, fields: [
    { key: 'date', label: 'Date', required: true, type: 'date' }, { key: 'session', label: 'Academic Session', required: true }, { key: 'className', label: 'Class', required: true }, { key: 'section', label: 'Section' }, { key: 'total', label: 'Total Students', required: true, type: 'number' }, { key: 'present', label: 'Present', required: true, type: 'number' }, { key: 'absent', label: 'Absent', required: true, type: 'number' }, { key: 'remarks', label: 'Reason / Notes' }
  ] },
  results: { title: 'Examination Results', collection: 'studentResults', description: 'Record students, exams, subjects, and marks', icon: ChartNoAxesCombined, fields: [
    { key: 'session', label: 'Academic Session', required: true }, { key: 'studentId', label: 'Student ID', required: true }, { key: 'studentName', label: 'Student Name', required: true }, { key: 'className', label: 'Class', required: true }, { key: 'exam', label: 'Examination', required: true, options: ['First Term','Mid Term','Third Term','Annual'] }, { key: 'subject', label: 'Subject', required: true }, { key: 'totalMarks', label: 'Total Marks', required: true, type: 'number' }, { key: 'obtainedMarks', label: 'Obtained Marks', required: true, type: 'number' }, { key: 'remarks', label: 'Remarks' }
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
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load records. Check Security Rules and indexes.'); }
    finally { setBusy(false); }
  }, [config, user.role, user.schoolId]);
  useEffect(() => { void load(); }, [load]);

  const startNew = () => { if (!config) return; setEditing(null); setDraft(emptyDraft(config.fields)); setFormOpen(true); setError(''); setMessage(''); };
  const startEdit = (row: Record<string, any> & {id:string}) => { if (!config) return; setEditing(row.id); setDraft(Object.fromEntries(config.fields.map(f => [f.key, String(row[f.key] ?? '')]))); setFormOpen(true); setError(''); setMessage(''); };
  const save = async () => {
    if (!db || !config || !user.schoolId || !canManage) return;
    const missing = config.fields.find(f => f.required && !String(draft[f.key] ?? '').trim());
    if (missing) { setError(`${missing.label} is required.`); return; }
    if (section === 'attendance') {
      const total = Number(draft.total), present = Number(draft.present), absent = Number(draft.absent);
      if ([total,present,absent].some(n => !Number.isFinite(n) || n < 0) || present + absent !== total) { setError('Present and absent students must add up to the total number of students.'); return; }
    }
    if (section === 'results') {
      const total = Number(draft.totalMarks), obtained = Number(draft.obtainedMarks);
      if (!Number.isFinite(total) || !Number.isFinite(obtained) || total <= 0 || obtained < 0 || obtained > total) { setError('Obtained marks must be zero or greater and cannot exceed total marks.'); return; }
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const payload: DocumentData = { ...draft, schoolId: user.schoolId, updatedAt: serverTimestamp(), updatedBy: user.uid };
      for (const f of config.fields) if (f.type === 'number') payload[f.key] = Number(draft[f.key] || 0);
      if (editing) await updateDoc(doc(db, config.collection, editing), payload);
      else await addDoc(collection(db, config.collection), { ...payload, createdAt: serverTimestamp(), createdBy: user.uid, status: 'active' });
      setFormOpen(false); setEditing(null); setMessage('Record saved successfully.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save the record.'); }
    finally { setBusy(false); }
  };
  const archive = async (id: string) => {
    if (!db || !config || !canManage || !window.confirm('Do you want to archive this record?')) return;
    setBusy(true); setError('');
    try { await updateDoc(doc(db, config.collection, id), { status: 'archived', archivedAt: serverTimestamp(), updatedBy: user.uid }); await load(); setMessage('Record archived.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not archive the record.'); }
    finally { setBusy(false); }
  };
  const shown = useMemo(() => rows.filter(r => r.status !== 'archived' && Object.values(r).some(v => String(v ?? '').toLowerCase().includes(search.toLowerCase()))), [rows, search]);
  if (!config) return null;
  const Icon = config.icon;
  return <div className="students-module"><section className="panel">
    <div className="students-toolbar"><div><div className="module-page-icon"><Icon/></div><h3>{config.title}</h3><p className="muted">{config.description} · Records stored by school</p></div><div className="student-actions"><button className="secondary" onClick={() => void load()} disabled={busy}><RefreshCw size={16}/> Refresh</button>{canManage && <button className="primary" onClick={startNew}><Plus size={16}/> New Record</button>}</div></div>
    <label className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search records"/></label>
    {error && <p className="notice error-notice">{error}</p>}{message && <p className="notice">{message}</p>}
    <div className="table-wrap"><table className="data-table"><thead><tr>{config.fields.map(f=><th key={f.key}>{f.label}</th>)}{canManage&&<th>Action</th>}</tr></thead><tbody>{shown.map(row=><tr key={row.id}>{config.fields.map(f=><td key={f.key}>{String(row[f.key] ?? '—')}</td>)}{canManage&&<td><div className="row-actions"><button className="icon-action" title="Edit" onClick={()=>startEdit(row)}><Edit3 size={16}/></button><button className="icon-action danger" title="Archive" onClick={()=>void archive(row.id)}><Archive size={16}/></button></div></td>}</tr>)}</tbody></table>{!shown.length&&<p className="empty-state">{busy?'Loading records…':'No records are available in this module yet.'}</p>}</div>
    <p className="students-footnote">Records displayed: {shown.length} · Records are archived instead of permanently deleted.</p>
  </section>
  {formOpen&&<section className="panel"><div className="modal-head"><div><h3>{editing?'Edit Record':'New Record'}</h3><p>Enter all required information.</p></div><button className="secondary" onClick={()=>setFormOpen(false)}>Close</button></div><div className="student-form-grid">{config.fields.map(f=><label key={f.key}>{f.label}{f.required?' *':''}{f.options?<select value={draft[f.key]??''} onChange={e=>setDraft(p=>({...p,[f.key]:e.target.value}))}><option value="">Select</option>{f.options.map(o=><option key={o} value={o}>{o}</option>)}</select>:<input type={f.type||'text'} min={f.type==='number'?0:undefined} value={draft[f.key]??''} onChange={e=>setDraft(p=>({...p,[f.key]:e.target.value}))}/>}</label>)}</div><div className="modal-actions"><button className="secondary" onClick={()=>setFormOpen(false)}>Cancel</button><button className="primary" disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save'}</button></div></section>}
  </div>;
}
