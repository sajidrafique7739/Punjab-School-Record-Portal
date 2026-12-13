import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Archive, FileText, Landmark, Plus, RefreshCw, Search, Upload } from 'lucide-react';
import { db, functions, storage } from '../lib/firebase';
import type { PortalUser, SectionKey } from '../types';

type Field = { key:string; label:string; required?:boolean; type?:string; options?:string[] };
type Config = { title:string; description:string; collection:string; icon:typeof Landmark; fields:Field[] };

const configs: Partial<Record<SectionKey,Config>> = {
 markaz:{title:'مارکاز و ٹارگٹس',description:'مارکاز، اسکول انرولمنٹ اہداف اور پیش رفت کا ریکارڈ',collection:'markazTargets',icon:Landmark,fields:[
  {key:'markazName',label:'مارکاز کا نام',required:true},{key:'markazCode',label:'مارکاز کوڈ'},{key:'session',label:'تعلیمی سیشن',required:true},{key:'targetStudents',label:'طلبہ کا ہدف',type:'number'},{key:'actualStudents',label:'موجودہ طلبہ',type:'number'},{key:'targetTeachers',label:'اساتذہ کا ہدف',type:'number'},{key:'actualTeachers',label:'موجودہ اساتذہ',type:'number'},{key:'remarks',label:'نوٹس'}]},
 funds:{title:'اسکول فنڈز / NSB / FTF',description:'فنڈ وصولی، اخراجات اور بیلنس کا ریکارڈ',collection:'schoolFunds',icon:Landmark,fields:[
  {key:'fundType',label:'فنڈ کی قسم',required:true,options:['NSB','FTF','دیگر']},{key:'financialYear',label:'مالی سال',required:true},{key:'referenceNo',label:'واؤچر / حوالہ نمبر'},{key:'entryDate',label:'تاریخ',required:true,type:'date'},{key:'entryType',label:'اندراج کی قسم',required:true,options:['وصولی','خرچ']},{key:'amount',label:'رقم (روپے)',required:true,type:'number'},{key:'description',label:'تفصیل',required:true},{key:'remarks',label:'نوٹس'}]},
 documents:{title:'اسکول دستاویزات',description:'اسکول کی اہم دستاویزات محفوظ اپ لوڈ اور تلاش کریں',collection:'schoolDocuments',icon:FileText,fields:[
  {key:'title',label:'دستاویز کا عنوان',required:true},{key:'documentType',label:'دستاویز کی قسم',required:true,options:['سرکاری خط','نوٹیفکیشن','NSB / FTF','اسکول ریکارڈ','دیگر']},{key:'documentDate',label:'دستاویز کی تاریخ',type:'date'},{key:'description',label:'تفصیل'}]}
};

export default function OperationsModule({section,user}:{section:SectionKey;user:PortalUser}){
 const cfg=configs[section];
 const [rows,setRows]=useState<any[]>([]);
 const [draft,setDraft]=useState<Record<string,string>>({});
 const [file,setFile]=useState<File|null>(null);
 const [open,setOpen]=useState(false);
 const [search,setSearch]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');

 const canManage=user.role==='school_admin'&&!!user.schoolId;

 const load=useCallback(async()=>{
  if(!db||!cfg||(user.role!=='super_admin'&&!user.schoolId))return;
  setBusy(true);
  setError('');
  try{
   const base=collection(db,cfg.collection);
   const q=user.role==='super_admin'?query(base):query(base,where('schoolId','==',user.schoolId));
   const snap=await getDocs(q);
   setRows(snap.docs.map(d=>({id:d.id,...d.data()})));
  }catch(e){
   setError(e instanceof Error?e.message:'ریکارڈ لوڈ نہیں ہو سکا۔ قواعد اور انڈیکس چیک کریں۔');
  }finally{
   setBusy(false);
  }
 },[cfg,user.schoolId,user.role]);

 useEffect(()=>{void load();},[load]);

 const shown=useMemo(()=>rows.filter(r=>r.status!=='archived'&&Object.values(r).some(v=>String(v??'').toLowerCase().includes(search.toLowerCase()))),[rows,search]);

 if(!cfg)return null;
 const Icon=cfg.icon;

 const save=async()=>{
  if(!db||!user.schoolId||!canManage)return;
  const missing=cfg.fields.find(f=>f.required&&!String(draft[f.key]??'').trim());
  if(missing){setError(`${missing.label} لازمی ہے۔`);return;}
  if(section==='funds'&&(!Number.isFinite(Number(draft.amount))||Number(draft.amount)<=0)){setError('رقم صفر سے زیادہ درج کریں۔');return;}
  setBusy(true);
  setError('');
  let uploadedPath:string|null=null;
  try{
   let attachment:any=null;
   if(section==='documents'){
    if(!file){setError('دستاویز کی فائل منتخب کریں۔');setBusy(false);return;}
    if(!storage){throw new Error('Firebase Storage کنفیگر نہیں۔');}
    const allowed=['application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.ms-excel'];
    if(!allowed.includes(file.type)||file.size>10*1024*1024)throw new Error('صرف PDF، JPG، PNG، Word یا Excel فائل 10MB تک اپ لوڈ کریں۔');
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
    const path=`schoolFiles/${user.schoolId}/${Date.now()}_${safeName}`;
    await uploadBytes(ref(storage,path),file,{contentType:file.type,customMetadata:{schoolId:user.schoolId,uploadedBy:user.uid}});
    uploadedPath=path;
    attachment={storagePath:path,fileName:file.name,fileSize:file.size,mimeType:file.type};
   }

   const payload:Record<string,unknown>={...draft,...(attachment??{})};
   for(const f of cfg.fields)if(f.type==='number')payload[f.key]=Number(draft[f.key]||0);
   if(!functions)throw new Error('Firebase Functions کنفیگر نہیں۔');
   await httpsCallable(functions,'createSchoolOperationRecord')({collectionName:cfg.collection,record:payload});
   setDraft({});
   setFile(null);
   setOpen(false);
   setNotice('ریکارڈ محفوظ ہو گیا۔');
   await load();
  }catch(e){
   if(uploadedPath&&storage){
    try{await deleteObject(ref(storage,uploadedPath));}catch{/* orphan cleanup is best effort */}
   }
   setError(e instanceof Error?e.message:'ریکارڈ محفوظ نہیں ہو سکا۔');
  }finally{
   setBusy(false);
  }
 };

 const archive=async(id:string)=>{
  if(!db||!functions||!canManage||!confirm('کیا یہ ریکارڈ آرکائیو کرنا چاہتے ہیں؟'))return;
  setBusy(true);
  try{
   await httpsCallable(functions,'archiveSchoolOperationRecord')({collectionName:cfg.collection,recordId:id});
   setNotice('ریکارڈ آرکائیو ہو گیا۔');
   await load();
  }catch(e){
   setError(e instanceof Error?e.message:'آرکائیو نہیں ہو سکا۔');
  }finally{
   setBusy(false);
  }
 };

 return <div className="students-module">
  <section className="panel">
   <div className="students-toolbar">
    <div>
     <div className="module-page-icon"><Icon/></div>
     <h3>{cfg.title}</h3>
     <p className="muted">{cfg.description} · {user.role==='super_admin'?'تمام اسکولوں کا مطالعہ':'صرف متعلقہ اسکول'}</p>
    </div>
    <div className="student-actions">
     <button className="secondary" onClick={()=>void load()} disabled={busy}><RefreshCw size={16}/> تازہ کریں</button>
     {canManage&&<button className="primary" onClick={()=>{setDraft({});setFile(null);setOpen(true);setError('');}}><Plus size={16}/> نیا اندراج</button>}
    </div>
   </div>

   <label className="search-box">
    <Search size={16}/>
    <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="ریکارڈ تلاش کریں"/>
   </label>

   {error&&<p className="notice error-notice">{error}</p>}
   {notice&&<p className="notice success-notice">{notice}</p>}

   <div className="table-wrap">
    <table className="data-table">
     <thead>
      <tr>
       {cfg.fields.map(f=><th key={f.key}>{f.label}</th>)}
       {section==='documents'&&<th>فائل</th>}
       {canManage&&<th>عمل</th>}
      </tr>
     </thead>
     <tbody>
      {shown.map(r=><tr key={r.id}>
       {cfg.fields.map(f=><td key={f.key}>{String(r[f.key]??'—')}</td>)}
       {section==='documents'&&<td>{r.storagePath?<button className="text-link" onClick={async()=>{
        try{
         if(!storage)throw new Error('Storage دستیاب نہیں۔');
         const url=await getDownloadURL(ref(storage,r.storagePath));
         window.open(url,'_blank','noopener,noreferrer');
        }catch(e){
         setError(e instanceof Error?e.message:'فائل نہیں کھل سکی۔');
        }
       }}>{r.fileName||'دستاویز کھولیں'}</button>:'—'}</td>}
       {canManage&&<td><button className="icon-action danger" onClick={()=>void archive(r.id)} title="آرکائیو"><Archive size={16}/></button></td>}
      </tr>)}
     </tbody>
    </table>
    {!shown.length&&<p className="empty-state">{busy?'لوڈ ہو رہا ہے…':'ابھی کوئی ریکارڈ موجود نہیں۔'}</p>}
   </div>
   <p className="students-footnote">فعال ریکارڈ: {shown.length} · مستقل حذف کے بجائے آرکائیو۔</p>
  </section>

  {open&&<section className="panel">
   <div className="modal-head">
    <div><h3>نیا اندراج</h3><p>معلومات درج کر کے محفوظ کریں۔</p></div>
    <button className="secondary" onClick={()=>setOpen(false)}>بند کریں</button>
   </div>
   <div className="student-form-grid">
    {cfg.fields.map(f=><label key={f.key}>
     {f.label}{f.required?' *':''}
     {f.options?<select value={draft[f.key]??''} onChange={e=>setDraft(p=>({...p,[f.key]:e.target.value}))}>
      <option value="">منتخب کریں</option>
      {f.options.map(o=><option key={o}>{o}</option>)}
     </select>:<input type={f.type||'text'} min={f.type==='number'?0:undefined} value={draft[f.key]??''} onChange={e=>setDraft(p=>({...p,[f.key]:e.target.value}))}/>}
    </label>)}
    {section==='documents'&&<label>فائل منتخب کریں
     <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" onChange={e=>setFile(e.target.files?.[0]??null)}/>
     <small>زیادہ سے زیادہ 10MB</small>
    </label>}
   </div>
   <div className="modal-actions">
    <button className="secondary" onClick={()=>setOpen(false)}>منسوخ</button>
    <button className="primary" disabled={busy} onClick={()=>void save()}>{busy?'محفوظ ہو رہا ہے…':<><Upload size={16}/> محفوظ کریں</>}</button>
   </div>
  </section>}
 </div>;
}
