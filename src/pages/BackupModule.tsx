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
      const output: { manifest: Record<string, unknown>; collections: Record<string, unknown> } = { manifest: { product: 'Punjab School Record Management Portal', formatVersion: 1, createdAt: new Date().toISOString(), createdBy: user.uid, role: user.role, schoolId: user.schoolId ?? null, notice: 'This is a data backup. Restore is create-only; existing records will not be overwritten.' }, collections: {} };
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
      setStatus(`Backup file is ready. ${Object.entries(data).map(([k,v]) => `${k}: ${(v as unknown[]).length}`).join('; ')}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create backup.'); } finally { setBusy(false); }
  };
  const inspectBackup = async (file?: File) => {
    setPreview(null); setRestoreData(null); setError(''); setRestoreProgress(''); if (!file) return;
    if (file.size > 25 * 1024 * 1024) { setError('File exceeds 25 MB. Split it into smaller files first.'); return; }
    try {
      const parsed = JSON.parse(await file.text()) as BackupData; const manifest = parsed.manifest; const collections = parsed.collections;
      if (!manifest || manifest.product !== 'Punjab School Record Management Portal' || manifest.formatVersion !== 1 || !collections || typeof collections !== 'object' || Array.isArray(collections)) throw new Error('This is not a valid portal v1 JSON backup.');
      if (user.role === 'teacher') throw new Error('Teachers are not allowed to restore data; only personal export is available.');
      if (user.role === 'school_admin' && manifest.schoolId !== user.schoolId) throw new Error('The School ID in this backup does not match your current school.');
      if (user.role === 'school_admin' && manifest.role === 'super_admin') throw new Error('School Admin cannot use a global backup.');
      const warnings: string[] = []; const counts: Record<string, number> = {}; const safeData: Record<string, BackupRow[]> = {};
      for (const [name, value] of Object.entries(collections)) {
        if (!schoolCollections.includes(name)) throw new Error(`Unauthorized or unknown collection: ${name}`);
        if (!Array.isArray(value)) throw new Error(`Invalid structure for ${name}.`);
        counts[name] = value.length;
        if (!restorableCollections.includes(name)) { warnings.push(`${name}: This collection contains sensitive transfer operations and is excluded from automatic restore.`); continue; }
        safeData[name] = [];
        for (const [i, row] of value.entries()) {
          if (!row || typeof row !== 'object' || Array.isArray(row) || typeof (row as Record<string, unknown>).id !== 'string') throw new Error(`${name}: Invalid ID in record ${i + 1}.`);
          const record = row as BackupRow;
          if (user.role === 'school_admin' && record.schoolId !== user.schoolId) throw new Error(`${name}: Record ${i + 1} belongs to another school.`);
          if (typeof record.schoolId !== 'string' || !record.schoolId) throw new Error(`${name}: Record ${i + 1} has no School ID.`);
          safeData[name].push(record);
        }
      }
      if (Object.values(counts).some(n => n >= 5000)) warnings.push('At least one collection reached the 5,000-record limit; the original backup may be incomplete.');
      warnings.push('Restore creates only new document IDs. Existing IDs are skipped and never overwritten.');
      warnings.push('Transfer Requests and Transfer History are intentionally excluded from restore.');
      setRestoreData(safeData); setPreview({ fileName: file.name, counts, warnings });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read the JSON backup.'); }
  };
  const restore = async () => {
    if (!functions || !restoreData || !preview || user.role === 'teacher') return;
    if (!confirm('Important: Restore will add selected records to Firebase using new IDs only. Existing records will not be overwritten. Have you checked the backup and school identity?')) return;
    setBusy(true); setError(''); setRestoreProgress('Starting secure restore…'); let created = 0; let skipped = 0;
    try {
      const call = httpsCallable(functions, 'restoreSchoolBackupChunk', { timeout: 120000 });
      for (const [name, rows] of Object.entries(restoreData)) {
        for (let i = 0; i < rows.length; i += 100) {
          const result = await call({ collectionName: name, records: rows.slice(i, i + 100) });
          const data = result.data as { created: number; skipped: number; processed: number };
          created += data.created; skipped += data.skipped;
          setRestoreProgress(`${name}: ${Math.min(i + 100, rows.length)} / ${rows.length} · New: ${created} · Existing/skipped: ${skipped}`);
        }
      }
      setStatus(`Restore complete. New records: ${created}; existing/skipped: ${skipped}.`); setRestoreProgress('Restore completed.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Restore could not be completed. If run again, previously restored IDs will be skipped automatically.'); }
    finally { setBusy(false); }
  };
  return <div className="students-module">
    <section className="panel"><div className="module-page-icon"><Archive/></div><h3>Secure Backup / Data Export</h3><p className="muted">Data will be saved to a JSON file based on your permissions.</p><div className="security-note"><ShieldCheck size={20}/><span>School Admin can export only their school data, Teachers can export their personal service record, and Super Admin can export authorized global data.</span></div><button className="primary" disabled={busy || !db} onClick={() => void createBackup()}><Download size={16}/>{busy ? 'Working…' : 'Create Backup Now'}</button>{status && <p className="notice success-notice">{status}</p>}{error && <p className="notice error-notice">{error}</p>}</section>
    <section className="panel"><h3><Eye size={18}/> Backup Restore Preview</h3><p>Select a JSON backup. The format, school identity, collection permissions, and each record will be validated.</p><label className="primary file-pick"><FileUp size={16}/> Choose JSON Backup<input type="file" accept="application/json,.json" onChange={e => void inspectBackup(e.target.files?.[0])}/></label>{preview && <div className="restore-preview"><h4>Preview: {preview.fileName}</h4><div className="table-wrap"><table className="data-table"><thead><tr><th>Collection</th><th>Records</th></tr></thead><tbody>{Object.entries(preview.counts).map(([name,count]) => <tr key={name}><td>{name}</td><td>{count}</td></tr>)}</tbody></table></div>{preview.warnings.map((w,i) => <p className="notice" key={i}>{w}</p>)}<button className="primary" disabled={busy || !functions || Object.values(restoreData ?? {}).every(rows => rows.length === 0)} onClick={() => void restore()}><RotateCcw size={16}/>{busy ? 'Restoring…' : 'Confirm and Run Secure Restore'}</button>{restoreProgress && <p className="notice">{restoreProgress}</p>}</div>}</section>
    <section className="panel"><h3><AlertTriangle size={18}/> Restore Safety Rules</h3><p>Restore runs only through a Cloud Function. School Admin permissions are rechecked against each record's schoolId. Existing document IDs are skipped, and an audit log is created for every batch of 100 records. Transfer applications and dates are excluded from automatic restore.</p></section>
  </div>;
}
