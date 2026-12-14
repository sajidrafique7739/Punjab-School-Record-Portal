import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, documentId, getDocFromServer, getDocsFromServer, onSnapshot, query, Timestamp, waitForPendingWrites, where, type Query } from 'firebase/firestore';
import { Check, CloudDownload, CloudOff, LoaderCircle, RefreshCw, UploadCloud } from 'lucide-react';
import { db } from '../lib/firebase';
import type { PortalUser } from '../types';

type State = 'synced' | 'offline' | 'pending' | 'received' | 'syncing' | 'failed';
type Props = { user: PortalUser };
const keyFor = (scope: { uid: string; role: string; schoolId?: string; teacherId?: string }) => `psrp:last-sync:${scope.uid}:${scope.role}:${scope.schoolId ?? 'central'}:${scope.teacherId ?? 'all'}`;
const schoolCollections: Array<{ name: string; timeField: string }> = [
  { name: 'students', timeField: 'updatedAt' }, { name: 'teachers', timeField: 'updatedAt' },
  { name: 'deletedStudents', timeField: 'deletedAt' }, { name: 'teacherServiceHistory', timeField: 'eventAt' },
  { name: 'teacherCorrectionRequests', timeField: '' }, { name: 'classEnrollments', timeField: 'updatedAt' },
  { name: 'studentAttendance', timeField: 'updatedAt' }, { name: 'studentResults', timeField: 'updatedAt' },
  { name: 'markazTargets', timeField: 'updatedAt' }, { name: 'schoolFunds', timeField: 'updatedAt' },
  { name: 'schoolDocuments', timeField: 'updatedAt' }, { name: 'studentHistory', timeField: 'eventDate' },
];
const centralCollections: Array<{ name: string; timeField: string }> = [
  { name: 'schools', timeField: '' }, { name: 'schoolApplications', timeField: '' },
  { name: 'users', timeField: '' }, { name: 'auditLogs', timeField: 'createdAt' },
  { name: 'systemSettings', timeField: 'updatedAt' },
];

export default function SyncControl({ user }: Props) {
  const [state, setState] = useState<State>(navigator.onLine ? 'synced' : 'offline');
  const [busy, setBusy] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [message, setMessage] = useState('Checking data sync status.');
  const [lastSync, setLastSync] = useState<number>(() => Number(localStorage.getItem(keyFor({ uid: user.uid, role: user.role, schoolId: user.schoolId, teacherId: user.teacherId })) || 0));
  const busyRef = useRef(false);
  const scope = useMemo(() => ({ uid: user.uid, role: user.role, schoolId: user.schoolId, teacherId: user.teacherId }), [user.uid, user.role, user.schoolId, user.teacherId]);

  useEffect(() => {
    const online = () => { if (pendingCount > 0) { setState('pending'); setMessage('Internet restored; pending changes are being sent to Firebase.'); } };
    const offline = () => { setState('offline'); setMessage(`You are offline. ${pendingCount} local changes will be sent when the connection is restored.`); };
    window.addEventListener('online', online); window.addEventListener('offline', offline);
    return () => { window.removeEventListener('online', online); window.removeEventListener('offline', offline); };
  }, [pendingCount]);

  // Watch all permitted school-scoped data groups for local pending writes.
  useEffect(() => {
    if (!db) return;
    const targets: Query[] = [];
    if (scope.role === 'school_admin' && scope.schoolId) {
      for (const item of schoolCollections) targets.push(query(collection(db, item.name), where('schoolId', '==', scope.schoolId)));
      for (const name of ['transferRequests', 'transferHistory']) {
        targets.push(query(collection(db, name), where('fromSchoolId', '==', scope.schoolId)));
        targets.push(query(collection(db, name), where('toSchoolId', '==', scope.schoolId)));
      }
      targets.push(query(collection(db, 'notifications'), where('recipientUid', '==', scope.uid)));
    } else if (scope.role === 'teacher' && scope.schoolId && scope.teacherId) {
      targets.push(query(collection(db, 'teachers'), where(documentId(), '==', scope.teacherId)));
      targets.push(query(collection(db, 'teacherServiceHistory'), where('schoolId', '==', scope.schoolId), where('teacherId', '==', scope.teacherId)));
      targets.push(query(collection(db, 'teacherCorrectionRequests'), where('schoolId', '==', scope.schoolId), where('teacherId', '==', scope.teacherId)));
      targets.push(query(collection(db, 'notifications'), where('recipientUid', '==', scope.uid)));
    } else if (scope.role === 'super_admin') {
      for (const item of centralCollections) targets.push(query(collection(db, item.name)));
      for (const item of schoolCollections) targets.push(query(collection(db, item.name)));
      targets.push(query(collection(db, 'transferRequests')));
      targets.push(query(collection(db, 'transferHistory')));
      targets.push(query(collection(db, 'notifications'), where('recipientUid', '==', scope.uid)));
    }
    let active = true;
    const pendingByTarget: Record<number, number> = {};
    const unsub = targets.map((target, index) => onSnapshot(target, { includeMetadataChanges: true }, snap => {
      if (!active) return;
      pendingByTarget[index] = snap.docs.filter(d => d.metadata.hasPendingWrites).length;
      const totalPending = Object.values(pendingByTarget).reduce((sum, count) => sum + count, 0);
      setPendingCount(totalPending);
      if (totalPending > 0 && !busyRef.current) {
        setState(navigator.onLine ? 'pending' : 'offline');
        setMessage('Local changes have not yet been fully uploaded to Firebase.');
      } else if (!snap.metadata.fromCache && !busyRef.current && navigator.onLine) {
        setState(old => old === 'pending' ? 'synced' : old);
      }
    }, () => { if (!navigator.onLine) setState('offline'); }));
    return () => { active = false; unsub.forEach(fn => fn()); };
  }, [scope]);

  const sync = useCallback(async (automatic = false) => {
    if (!db) { setState('offline'); setMessage('Firebase is not configured.'); return; }
    if (!navigator.onLine) { setState('offline'); setMessage('Internet is unavailable. Continue working while the local Firestore cache is available.'); return; }
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setState('syncing'); setMessage('Authorized data is syncing with Firebase…');
    try {
      const since = Number(localStorage.getItem(keyFor(scope)) || 0);
      const initial = since === 0;
      const cutoff = Timestamp.fromMillis(Math.max(0, since - 3000));
      let received = 0; let checked = 0;
      const fetchCollection = async (name: string, timeField: string, schoolId?: string) => {
        let q: Query = collection(db, name);
        if (schoolId) q = query(q, where('schoolId', '==', schoolId));
        if (!initial && timeField) q = query(q, where(timeField, '>=', cutoff));
        const snap = await getDocsFromServer(q);
        received += snap.size; checked++;
      };

      if (scope.role === 'school_admin' && scope.schoolId) {
        for (const item of schoolCollections) await fetchCollection(item.name, item.timeField, scope.schoolId);
        // Transfers can belong to either side of a school-to-school transaction.
        for (const name of ['transferRequests', 'transferHistory']) {
          for (const side of ['fromSchoolId', 'toSchoolId']) {
            let tq: Query = query(collection(db, name), where(side, '==', scope.schoolId));
            const transferSnap = await getDocsFromServer(tq); received += transferSnap.size; checked++;
          }
        }
        // Notifications are strictly recipient-scoped.
        const noticeQuery: Query = query(collection(db, 'notifications'), where('recipientUid', '==', scope.uid));
        const notices = await getDocsFromServer(noticeQuery); received += notices.size; checked++;
      } else if (scope.role === 'teacher' && scope.schoolId && scope.teacherId) {
        const teacher = await getDocFromServer(doc(db, 'teachers', scope.teacherId));
        received += teacher.exists() ? 1 : 0; checked++;
        const history = await getDocsFromServer(query(collection(db, 'teacherServiceHistory'), where('schoolId', '==', scope.schoolId), where('teacherId', '==', scope.teacherId)));
        received += history.size; checked++;
        const corrections = await getDocsFromServer(query(collection(db, 'teacherCorrectionRequests'), where('schoolId', '==', scope.schoolId), where('teacherId', '==', scope.teacherId)));
        received += corrections.size; checked++;
        const noticeQuery: Query = query(collection(db, 'notifications'), where('recipientUid', '==', scope.uid));
        const notices = await getDocsFromServer(noticeQuery); received += notices.size; checked++;
      } else if (scope.role === 'super_admin') {
        for (const item of centralCollections) await fetchCollection(item.name, item.timeField);
        for (const item of schoolCollections) await fetchCollection(item.name, item.timeField);
        await fetchCollection('transferRequests', '');
        await fetchCollection('transferHistory', '');
        const noticeQuery: Query = query(collection(db, 'notifications'), where('recipientUid', '==', scope.uid));
        const notices = await getDocsFromServer(noticeQuery); received += notices.size; checked++;
      }
      await waitForPendingWrites(db);
      const now = Date.now(); localStorage.setItem(keyFor(scope), String(now)); setLastSync(now);
      // Do not force the pending counter to zero: snapshot metadata is the source of truth.
      setState(pendingCount > 0 ? 'pending' : received > 0 ? 'received' : 'synced');
      setMessage(`${initial ? 'Initial sync complete' : 'Incremental sync complete'}; checked ${checked} data groups and received/verified ${received} records.`);
      window.setTimeout(() => setState(current => current === 'received' ? 'synced' : current), 5000);
    } catch (error) {
      const code = (error as { code?: string }).code;
      setState(navigator.onLine ? 'failed' : 'offline');
      setMessage(code === 'permission-denied' ? 'Firebase denied access to a data group. Check the user role and Security Rules.' : code === 'unavailable' || !navigator.onLine ? 'Firebase or internet is unavailable. Local changes are preserved and will be retried when the connection is restored.' : 'Sync could not be completed. Local cache is preserved. Please try again.');
    } finally { busyRef.current = false; setBusy(false); }
  }, [scope]);

  useEffect(() => {
    const reconnect = () => { void sync(true); };
    const foreground = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        const checkpoint = Number(localStorage.getItem(keyFor(scope)) || 0);
        if (!checkpoint || Date.now() - checkpoint > 60_000) void sync(true);
      }
    };
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', foreground);
    return () => { window.removeEventListener('online', reconnect); document.removeEventListener('visibilitychange', foreground); };
  }, [scope, sync]);
  // Every authenticated session runs initial or incremental sync according to its saved checkpoint.
  useEffect(() => { if (navigator.onLine) void sync(true); }, [scope.uid, sync]);

  const color = state === 'offline' || state === 'failed' ? 'red' : state === 'pending' ? 'blue' : state === 'received' ? 'green' : 'gold';
  const Icon = state === 'offline' || state === 'failed' ? CloudOff : state === 'pending' ? UploadCloud : state === 'received' ? CloudDownload : state === 'syncing' ? LoaderCircle : state === 'synced' ? Check : RefreshCw;
  return <div className="sync-control">
    <button className={`sync-button sync-${color} ${busy ? 'sync-rotating' : ''}`} onClick={() => void sync(false)} disabled={busy} title={`${message}${pendingCount ? ` · Pending: ${pendingCount}` : ''}${lastSync ? ` · Last sync: ${new Date(lastSync).toLocaleString('ur-PK')}` : ''}`} aria-label="Sync data with Firebase">
      <Icon size={18}/>
    </button>
    <span className={`sync-label sync-label-${color}`}>{state === 'syncing' ? 'Syncing' : state === 'offline' ? 'Offline' : state === 'failed' ? 'Sync failed' : state === 'pending' ? `Upload pending${pendingCount ? ` (${pendingCount})` : ''}` : state === 'received' ? 'New data received' : 'Fully synced'}</span>
    <span className="sync-tooltip">{message}{pendingCount ? ` · Pending changes: ${pendingCount}` : ''}</span>
  </div>;
}
