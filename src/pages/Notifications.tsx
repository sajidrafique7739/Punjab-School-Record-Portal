import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { db } from '../lib/firebase';
import type { PortalUser } from '../types';

type Notice = { id: string; title?: string; message?: string; type?: string; createdAt?: { toDate?: () => Date }; isRead?: boolean };
export default function Notifications({ user }: { user: PortalUser }) {
  const [items, setItems] = useState<Notice[]>([]); const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  useEffect(() => {
    if (!db) { setError('Firebase is not configured.'); setBusy(false); return; }
    setBusy(true); setError('');
    const q = query(collection(db, 'notifications'), where('recipientUid', '==', user.uid), orderBy('createdAt', 'desc'), limit(100));
    const unsubscribe = onSnapshot(q, snap => {
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as Notice)));
      setBusy(false); setError('');
    }, e => { setError(e.message || 'Could not load notifications.'); setBusy(false); });
    return unsubscribe;
  }, [user.uid]);
  const markRead = async (item: Notice) => {
    if (!db || item.isRead) return;
    try { await updateDoc(doc(db, 'notifications', item.id), { isRead: true, readAt: new Date() }); }
    catch { setError('Could not mark notification as read. Please try again when the connection is restored.'); }
  };
  const markAllRead = async () => {
    const unread = items.filter(x => !x.isRead);
    for (const item of unread) await markRead(item);
  };
  const unread = items.filter(x => !x.isRead).length;
  return <div className="students-module"><section className="panel"><div className="panel-head"><h3><Bell size={18}/> Notifications</h3><div className="student-actions"><span className="status-chip">Unread: {unread}</span><button className="secondary" onClick={markAllRead} disabled={busy || unread === 0}><CheckCheck size={15}/> Mark all as read</button></div></div>{error && <p className="notice error-notice">{error}</p>}{busy && <p className="empty-note">Loading…</p>}{!busy && items.length === 0 && <div className="empty-state">No notifications available at this time.</div>}<div className="notification-list">{items.map(item => <article className={`notification-item ${item.isRead ? 'read' : 'unread'}`} key={item.id}><div><b>{item.title || 'New Notification'}</b><p>{item.message || 'A new notification is available for your account.'}</p><small>{item.createdAt?.toDate?.().toLocaleString('ur-PK') || 'Time unavailable'}</small></div>{!item.isRead && <button className="icon-action" title="Mark as read" onClick={() => void markRead(item)}><CheckCheck size={17}/></button>}</article>)}</div></section></div>;
}
