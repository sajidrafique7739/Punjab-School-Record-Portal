# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 1.11.0

## اس ریلیز میں
- Sync ناکام ہونے کی صورت میں واضح سرخ `سنک ناکام` حالت۔
- Permission denied، Firebase unavailable اور offline حالت کے لیے الگ پیغام۔
- Sync مکمل ہونے پر Pending Writes کی گنتی کو زبردستی صفر نہیں کیا جاتا؛ Firestore snapshot metadata اصل حیثیت طے کرتی ہے۔
- ایپ دوبارہ foreground میں آنے پر، اگر آخری کامیاب Sync ایک منٹ سے پرانی ہو، incremental sync کی کوشش۔
- موجودہ Firestore persistent local cache برقرار؛ آف لائن Firestore writes کنکشن واپس آنے پر SDK کے ذریعے بھیجی جاتی ہیں۔

## اہم حدود
- یہ release خود سے الگ IndexedDB queue نہیں بناتی؛ Firestore SDK کی persistent cache/write queue استعمال کرتی ہے۔
- `hasPendingWrites` صرف ان دستاویزات کو گنتا ہے جو متعلقہ listener snapshots میں نظر آتی ہیں؛ یہ ہر قسم کے مقامی حذف/تمام queued operations کی قطعی گنتی نہیں۔
- Conflict resolution ابھی مکمل نہیں؛ ایک ہی ریکارڈ پر بیک وقت تبدیلی کی صورت میں business-level حل درکار ہے۔
- Firebase Rules/Indexes اور APK کی live testing/deployment اس ZIP سے خودکار طور پر نہیں ہوتی۔

## جانچ
ZIP integrity اور سورس فائلوں کے بنیادی syntax checks کیے جائیں۔ مکمل production build کے لیے dependencies install اور Firebase environment درکار ہے۔
