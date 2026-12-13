# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — Starter v1.5.0

## اس ریلیز میں نیا

### استاد کی اصلاحی درخواستوں کا مکمل منظوری ورک فلو
- Teacher اپنے ذاتی سروس ریکارڈ کو صرف پڑھ سکتا ہے؛ وہ اصل Teacher ریکارڈ براہِ راست تبدیل نہیں کر سکتا۔
- Teacher نام، CNIC، Personal Number، موبائل، ای میل، عہدہ، کیٹیگری، BPS اور قابلیت میں اصلاح کی درخواست وجہ سمیت بھیج سکتا ہے۔
- اسی اسکول کا فعال School Admin زیرِ التوا درخواستیں دیکھ سکتا ہے اور منظور یا مسترد کر سکتا ہے۔
- منظوری پر Cloud Function تازہ ریکارڈ کی جانچ، CNIC duplicate guard، اصل Teacher ریکارڈ کی تبدیلی، سروس ہسٹری اور آڈٹ لاگ ایک Firestore transaction میں محفوظ کرتی ہے۔
- مسترد ہونے پر وجہ/فیصلہ کرنے والے/وقت سمیت درخواست کا status محفوظ ہوتا ہے۔
- ایک ہی درخواست پر دوبارہ فیصلہ کرنے کی کوشش server-side رد ہوتی ہے۔
- Firestore rules میں correction requests کی براہِ راست client writes بند رہتی ہیں؛ صرف trusted callable function فیصلہ لکھتی ہے۔
- زیرِ التوا درخواستوں کی schoolId + status query کے لیے composite index شامل ہے۔

## پہلے سے موجود Excel سہولت
- طلبہ اور اساتذہ دونوں کے لیے موجودہ ExcelTransfer component برقرار ہے۔
- اس ورژن میں Excel کے مکمل column mapping / error workbook / resumable batch workflow کی تکمیل کا دعویٰ نہیں کیا جا رہا؛ یہ آئندہ کام ہے۔

## جانچ اور حدود
- TypeScript/TSX syntax transpilation، JSON parsing اور ZIP integrity کی جانچ کی گئی۔
- مکمل TypeScript type-check / production build، Firebase Emulator tests اور live deployment اس ماحول میں نہیں چلائے گئے؛ اس لیے انہیں کامیاب قرار نہیں دیا جا رہا۔
- تعیناتی سے پہلے Firebase Emulator میں cross-school isolation، teacher write denial، duplicate CNIC، pending request double-decision اور approval/rejection audit tests لازمی چلائیں۔

## تعیناتی
1. Root میں `npm install` اور `npm run build` چلائیں۔
2. `functions` میں `npm install` اور `npm run build` چلائیں۔
3. Firestore rules اور indexes، پھر Functions کو Emulator میں ٹیسٹ کریں۔
4. کامیاب ٹیسٹ کے بعد `firebase deploy --only firestore:rules,firestore:indexes,functions` چلائیں۔

## ورژن 1.5.0 — Excel mapping اور محفوظ بیک اپ
- طلبہ اور اساتذہ کے Excel import میں دستی column mapping شامل؛ مختلف اردو/انگریزی header names کو متعلقہ field سے ملایا جا سکتا ہے۔
- فائل 15MB حد، لازمی فیلڈ، موجودہ اور فائل کے اندر duplicate checks، preview اور error workbook export شامل۔
- موجودہ ریکارڈ کو import کے دوران خودکار overwrite نہیں کیا جاتا؛ درست قطاروں کی explicit confirmation ضروری ہے۔
- Backup ماڈیول: School Admin اپنے schoolId کے records، Teacher اپنا ذاتی service record، اور Super Admin مجاز مرکزی collections کا JSON backup بنا سکتا ہے۔
- Restore کو جان بوجھ کر خودکار نہیں کیا گیا؛ اگلے مرحلے میں preview، scope verification، duplicate review اور resumable restore batch لازم ہوں گے۔
- یاد دہانی: Excel import/export طلبہ اور اساتذہ دونوں کے لیے فعال ہے۔

## ورژن 1.6.0 — نوٹیفکیشنز اور Restore Preview
- نوٹیفکیشنز کا نیا صفحہ؛ صارف صرف اپنے UID کے نوٹیفکیشن دیکھ سکتا ہے۔
- استاد کی اصلاح کی درخواست پر متعلقہ School Admin کو server-side اطلاع بھیجی جاتی ہے۔
- اصلاح منظور/مسترد ہونے پر متعلقہ استاد کو server-side اطلاع بھیجی جاتی ہے۔
- نوٹیفکیشن کو پڑھا ہوا نشان زد کرنے کی اجازت صرف recipient کو ہے؛ اصل اطلاع کے متن/شناخت میں ترمیم ممنوع ہے۔
- بیک اپ JSON فائل کے لیے ساخت، format version، collection allowlist، School ID اور ہر ریکارڈ کی schoolId کا Preview شامل ہے۔
- Restore ابھی صرف Preview ہے؛ کوئی ڈیٹا واپس Firebase میں نہیں لکھا جاتا۔ اصل Restore کے لیے محفوظ server-side batching اور duplicate policy درکار ہے۔
- نوٹیفکیشن query کے لیے Firestore composite index شامل کیا گیا ہے۔
