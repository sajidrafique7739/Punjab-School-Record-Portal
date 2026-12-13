# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 1.10.0

## اس ورژن کی نمایاں تبدیلیاں

### محفوظ JSON بیک اپ Restore
- اب School Admin اور Super Admin کے لیے Restore کا باقاعدہ عمل شامل ہے۔
- فائل کا formatVersion، collection allowlist، document ID اور schoolId چیک ہوتا ہے۔
- اصل لکھائی صرف Cloud Function `restoreSchoolBackupChunk` کے ذریعے ہوتی ہے؛ کلائنٹ کو براہِ راست Restore write کی اجازت نہیں دی گئی۔
- School Admin کا ہر ریکارڈ اس کے اپنے schoolId سے ملنا لازمی ہے۔
- ایک درخواست میں زیادہ سے زیادہ 100 ریکارڈ؛ موجودہ document IDs overwrite نہیں ہوتے بلکہ skip ہوتے ہیں۔
- ہر chunk کے لیے Audit Log بنتا ہے؛ ناکامی کی صورت میں وہی فائل دوبارہ چلانے سے پہلے بحال شدہ IDs skip ہو جاتی ہیں۔
- transferRequests اور transferHistory خودکار Restore سے خارج ہیں، کیونکہ ان میں دو اسکولوں کی مشترکہ کارروائی ہوتی ہے۔

### Sync
- Teacher کے لیے teacherCorrectionRequests بھی مجاز incremental/initial sync چیک میں شامل ہے۔

### Security
- Notification کو صرف ایک مرتبہ read-mark کیا جا سکتا ہے؛ readAt لازماً Firestore timestamp ہو۔

## اہم عملی احتیاط
- Cloud Function deploy ہونے اور Firestore Rules اپ ڈیٹ ہونے کے بعد ہی Restore دستیاب ہوگا۔
- Restore صرف نئے ریکارڈ بناتا ہے؛ پہلے سے موجود IDs skip ہوتی ہیں۔ مختلف ID کے ساتھ ایک ہی شخص/طالب علم کا duplicate ممکن ہے، اس لیے فائل کا انتخاب اور بیک اپ کی تاریخ لازماً چیک کریں۔
- Timestamp values جو JSON میں plain objects بن چکی ہوں، وہ Firestore Timestamp کے طور پر خود بخود واپس تبدیل نہیں کی جاتیں؛ اس لیے تاریخ والے فیلڈز کی بحالی کے بعد جانچ ضروری ہے۔
- Super Admin کے بیک اپ میں 5,000 فی collection کی حد برقرار ہے۔
- مکمل Production Build، Firebase Emulator اور حقیقی APK build اس ماحول میں ابھی verify نہیں کیے گئے۔

## Build / Deploy

```bash
npm install
npm run build
cd functions
npm install
npm run build
cd ..
firebase deploy --only functions,firestore:rules,firestore:indexes
```
