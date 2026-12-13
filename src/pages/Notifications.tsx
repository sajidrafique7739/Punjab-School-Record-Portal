import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { db } from '../lib/firebase';
import type { PortalUser } from '../types';

type Notice = { id: string; title?: string; message?: string; type?: string; createdAt?: { toDate?: () => Date }; isRead?: boolean };
export default function Notifications({ user }: { user: PortalUser }) {
  const [items, setItems] = useState<Notice[]>([]); const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  useEffect(() => {
    if (!db) { setError('Firebase کنفیگر نہیں ہے۔'); setBusy(false); return; }
    setBusy(true); setError('');
    const q = query(collection(db, 'notifications'), where('recipientUid', '==', user.uid), orderBy('createdAt', 'desc'), limit(100));
    const unsubscribe = onSnapshot(q, snap => {
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as Notice)));
      setBusy(false); setError('');
    }, e => { setError(e.message || 'نوٹیفکیشن لوڈ نہیں ہو سکیں۔'); setBusy(false); });
    return unsubscribe;
  }, [user.uid]);
  const markRead = async (item: Notice) => {
    if (!db || item.isRead) return;
    try { await updateDoc(doc(db, 'notifications', item.id), { isRead: true, readAt: new Date() }); }
    catch { setError('نوٹیفکیشن پڑھا ہوا نشان زد نہیں ہو سکا۔ کنکشن بحال ہونے پر دوبارہ کوشش کریں۔'); }
  };
  const markAllRead = async () => {
    const unread = items.filter(x => !x.isRead);
    for (const item of unread) await markRead(item);
  };
  const unread = items.filter(x => !x.isRead).length;
  return <div className="students-module"><section className="panel"><div className="panel-head"><h3><Bell size={18}/> نوٹیفکیشنز</h3><div className="student-actions"><span className="status-chip">غیر پڑھی ہوئی: {unread}</span><button className="secondary" onClick={markAllRead} disabled={busy || unread === 0}><CheckCheck size={15}/> سب پڑھ لیا</button></div></div>{error && <p className="notice error-notice">{error}</p>}{busy && <p className="empty-note">لوڈ ہو رہا ہے…</p>}{!busy && items.length === 0 && <div className="empty-state">فی الحال کوئی نوٹیفکیشن موجود نہیں۔</div>}<div className="notification-list">{items.map(item => <article className={`notification-item ${item.isRead ? 'read' : 'unread'}`} key={item.id}><div><b>{item.title || 'نئی اطلاع'}</b><p>{item.message || 'آپ کے اکاؤنٹ کے لیے نئی اطلاع موجود ہے۔'}</p><small>{item.createdAt?.toDate?.().toLocaleString('ur-PK') || 'وقت دستیاب نہیں'}</small></div>{!item.isRead && <button className="icon-action" title="پڑھ لیا" onClick={() => void markRead(item)}><CheckCheck size={17}/></button>}</article>)}</div></section></div>;
}
