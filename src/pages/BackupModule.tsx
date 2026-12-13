import { useState } from 'react';
import { collection, getDocs, query, where, limit, documentId } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { Download, ShieldCheck, Archive, AlertTriangle, FileUp, Eye, RotateCcw } from 'lucide-react';
import { db, functions } from '../lib/firebase';
import type { PortalUser } from '../types';

const schoolCollections = ['students','deletedStudents','teachers','teacherServiceHistory','teacherCorrectionRequests','classEnrollments','studentAttendance','studentResults','markazTargets','schoolFunds','schoolDocuments','transferRequests','transferHistory','studentHistory'];
const restorableCollections = ['students','deletedStudents','teachers','teacherServiceHistory','teacherCorrectionRequests','classEnrollments','studentAttendance','studentResults','markazTargets','schoolFunds','schoolDocuments','studentHistory'];
type BackupRow = Record<string, unknown> & { id: string };
type BackupData = { manifest?: Record<string, unknown>; collections?: Record<string, unknown> };
type Preview = { fileName: string; counts: Record<string, number>; warnings: string[] };
export default function BackupModule({ user }: { user: PortalUser }) {
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState(''); const [error, setError] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null); const [restoreData, setRestoreData] = useState<Record<string, BackupRow[]> | null>(null);
  const [restoreProgress, setRestoreProgress] = useState('');
  const createBackup = async () => {
    if (!db || (user.role === 'teacher' && !user.teacherId)) return;
    setBusy(true); setError(''); setStatus('');
    try {
      const output: { manifest: Record<string, unknown>; collections: Record<string, unknown> } = { manifest: { product: 'Punjab School Record Management Portal', formatVersion: 1, createdAt: new Date().toISOString(), createdBy: user.uid, role: user.role, schoolId: user.schoolId ?? null, notice: 'یہ ڈیٹا بیک اپ ہے؛ بحالی create-only ہے اور موجودہ ریکارڈ overwrite نہیں ہوں گے۔' }, collections: {} };
      const data = output.collections;
      if (user.role === 'teacher') {
        const snap = await getDocs(query(collection(db, 'teachers'), where(documentId(), '==', user.teacherId), limit(1)));
        data.teachers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const history = await getDocs(query(collection(db, 'teacherServiceHistory'), where('teacherId', '==', user.teacherId), limit(1000)));
        data.teacherServiceHistory = history.docs.map(d => ({ id: d.id, ...d.data() }));
      } else {
        for (const name of schoolCollections) {
          const q = user.role === 'super_admin' ? query(collection(db, name), limit(5000)) : query(collection(db, name), where('schoolId', '==', user.schoolId), limit(5000));
          const snap = await getDocs(q); data[name] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        }
      }
      const blob = new Blob([JSON.stringify(output, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `punjab-school-backup-${user.schoolId ?? 'central'}-${new Date().toISOString().slice(0,10)}.json`; a.click(); URL.revokeObjectURL(url);
      setStatus(`بیک اپ فائل تیار ہے۔ ${Object.entries(data).map(([k,v]) => `${k}: ${(v as unknown[]).length}`).join('، ')}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'بیک اپ تیار نہیں ہو سکا۔'); } finally { setBusy(false); }
  };
  const inspectBackup = async (file?: File) => {
    setPreview(null); setRestoreData(null); setError(''); setRestoreProgress(''); if (!file) return;
    if (file.size > 25 * 1024 * 1024) { setError('فائل 25MB سے بڑی ہے؛ پہلے اسے چھوٹے حصوں میں تقسیم کریں۔'); return; }
    try {
      const parsed = JSON.parse(await file.text()) as BackupData; const manifest = parsed.manifest; const collections = parsed.collections;
      if (!manifest || manifest.product !== 'Punjab School Record Management Portal' || manifest.formatVersion !== 1 || !collections || typeof collections !== 'object' || Array.isArray(collections)) throw new Error('یہ پورٹل کا درست v1 JSON بیک اپ نہیں ہے۔');
      if (user.role === 'teacher') throw new Error('Teacher کو Restore کی اجازت نہیں؛ صرف اپنا ذاتی ایکسپورٹ دستیاب ہے۔');
      if (user.role === 'school_admin' && manifest.schoolId !== user.schoolId) throw new Error('اس بیک اپ کا School ID آپ کے موجودہ اسکول سے مطابقت نہیں رکھتا۔');
      if (user.role === 'school_admin' && manifest.role === 'super_admin') throw new Error('مرکزی بیک اپ کو School Admin استعمال نہیں کر سکتا۔');
      const warnings: string[] = []; const counts: Record<string, number> = {}; const safeData: Record<string, BackupRow[]> = {};
      for (const [name, value] of Object.entries(collections)) {
        if (!schoolCollections.includes(name)) throw new Error(`غیر مجاز یا نامعلوم collection: ${name}`);
        if (!Array.isArray(value)) throw new Error(`${name} کی ساخت درست نہیں۔`);
        counts[name] = value.length;
        if (!restorableCollections.includes(name)) { warnings.push(`${name}: اس Collection میں transfer کی حساس کارروائی ہے، اسے خودکار بحالی میں شامل نہیں کیا گیا۔`); continue; }
        safeData[name] = [];
        for (const [i, row] of value.entries()) {
          if (!row || typeof row !== 'object' || Array.isArray(row) || typeof (row as Record<string, unknown>).id !== 'string') throw new Error(`${name} میں ریکارڈ نمبر ${i + 1} کی ID درست نہیں۔`);
          const record = row as BackupRow;
          if (user.role === 'school_admin' && record.schoolId !== user.schoolId) throw new Error(`${name} کے ریکارڈ نمبر ${i + 1} میں دوسرے اسکول کی شناخت ہے۔`);
          if (typeof record.schoolId !== 'string' || !record.schoolId) throw new Error(`${name} کے ریکارڈ نمبر ${i + 1} میں School ID موجود نہیں۔`);
          safeData[name].push(record);
        }
      }
      if (Object.values(counts).some(n => n >= 5000)) warnings.push('کم از کم ایک Collection میں 5,000 ریکارڈ کی حد پوری ہے؛ ممکن ہے اصل بیک اپ نامکمل ہو۔');
      warnings.push('بحالی صرف نئے document IDs بنائے گی؛ پہلے سے موجود IDs چھوڑ دی جائیں گی، overwrite نہیں ہوں گی۔');
      warnings.push('Transfer Requests اور Transfer History کو جان بوجھ کر Restore نہیں کیا جاتا۔');
      setRestoreData(safeData); setPreview({ fileName: file.name, counts, warnings });
    } catch (e) { setError(e instanceof Error ? e.message : 'JSON بیک اپ پڑھا نہیں جا سکا۔'); }
  };
  const restore = async () => {
    if (!functions || !restoreData || !preview || user.role === 'teacher') return;
    if (!confirm('اہم تنبیہ: بحالی منتخب ریکارڈز کو Firebase میں صرف نئے IDs کے طور پر شامل کرے گی۔ موجودہ ریکارڈ overwrite نہیں ہوں گے۔ کیا آپ نے بیک اپ اور اسکول کی شناخت چیک کر لی ہے؟')) return;
    setBusy(true); setError(''); setRestoreProgress('محفوظ بحالی شروع ہو رہی ہے…'); let created = 0; let skipped = 0;
    try {
      const call = httpsCallable(functions, 'restoreSchoolBackupChunk', { timeout: 120000 });
      for (const [name, rows] of Object.entries(restoreData)) {
        for (let i = 0; i < rows.length; i += 100) {
          const result = await call({ collectionName: name, records: rows.slice(i, i + 100) });
          const data = result.data as { created: number; skipped: number; processed: number };
          created += data.created; skipped += data.skipped;
          setRestoreProgress(`${name}: ${Math.min(i + 100, rows.length)} / ${rows.length} · نئے ${created} · پہلے سے موجود ${skipped}`);
        }
      }
      setStatus(`بحالی مکمل۔ نئے ریکارڈ: ${created}، پہلے سے موجود اور چھوڑے گئے: ${skipped}۔`); setRestoreProgress('بحالی مکمل ہو گئی۔');
    } catch (e) { setError(e instanceof Error ? e.message : 'بحالی مکمل نہیں ہو سکی۔ دوبارہ چلانے پر پہلے سے بحال شدہ IDs خود بخود چھوڑ دی جائیں گی۔'); }
    finally { setBusy(false); }
  };
  return <div className="students-module">
    <section className="panel"><div className="module-page-icon"><Archive/></div><h3>محفوظ بیک اپ / ڈیٹا ایکسپورٹ</h3><p className="muted">آپ کی اجازت کے مطابق ڈیٹا JSON فائل میں محفوظ کیا جائے گا۔</p><div className="security-note"><ShieldCheck size={20}/><span>School Admin صرف اپنے اسکول کا ڈیٹا، Teacher اپنا ذاتی سروس ریکارڈ، اور Super Admin مجاز مرکزی ڈیٹا حاصل کر سکتا ہے۔</span></div><button className="primary" disabled={busy || !db} onClick={() => void createBackup()}><Download size={16}/>{busy ? 'کام جاری ہے…' : 'ابھی بیک اپ بنائیں'}</button>{status && <p className="notice success-notice">{status}</p>}{error && <p className="notice error-notice">{error}</p>}</section>
    <section className="panel"><h3><Eye size={18}/> بیک اپ Restore Preview</h3><p>JSON بیک اپ منتخب کریں۔ فارمیٹ، اسکول کی شناخت، Collection کی اجازت اور ہر ریکارڈ کی جانچ ہوگی۔</p><label className="primary file-pick"><FileUp size={16}/> JSON بیک اپ منتخب کریں<input type="file" accept="application/json,.json" onChange={e => void inspectBackup(e.target.files?.[0])}/></label>{preview && <div className="restore-preview"><h4>Preview: {preview.fileName}</h4><div className="table-wrap"><table className="data-table"><thead><tr><th>Collection</th><th>ریکارڈز</th></tr></thead><tbody>{Object.entries(preview.counts).map(([name,count]) => <tr key={name}><td>{name}</td><td>{count}</td></tr>)}</tbody></table></div>{preview.warnings.map((w,i) => <p className="notice" key={i}>{w}</p>)}<button className="primary" disabled={busy || !functions || Object.values(restoreData ?? {}).every(rows => rows.length === 0)} onClick={() => void restore()}><RotateCcw size={16}/>{busy ? 'بحالی جاری ہے…' : 'تصدیق کے بعد محفوظ Restore کریں'}</button>{restoreProgress && <p className="notice">{restoreProgress}</p>}</div>}</section>
    <section className="panel"><h3><AlertTriangle size={18}/> بحالی کے حفاظتی اصول</h3><p>Restore صرف Cloud Function کے ذریعے چلتا ہے۔ School Admin کی اجازت ہر ریکارڈ کے schoolId سے دوبارہ چیک ہوتی ہے۔ پہلے سے موجود document ID کو چھوڑ دیا جاتا ہے، اور ہر 100 ریکارڈ کے حصے کا Audit Log بنایا جاتا ہے۔ تبادلوں کی درخواستیں اور تاریخ خودکار Restore سے خارج ہیں۔</p></section>
  </div>;
}
