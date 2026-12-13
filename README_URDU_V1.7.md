# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 1.7.0

## اس ریلیز میں

### بہتر Sync کنٹرول
- School Admin کے لیے طلبہ، اساتذہ، حذف شدہ طلبہ کا آرکائیو، سروس ہسٹری، اصلاحی درخواستیں، انرولمنٹ، حاضری، نتائج، مارکاز، فنڈز، دستاویزات، طالب علم ہسٹری اور دونوں اطراف کے تبادلہ ریکارڈ کی سنک فہرست شامل کی گئی۔
- Teacher کے لیے اپنا پروفائل، اپنی سروس ہسٹری اور اپنے نوٹیفکیشنز سنک ہوتے ہیں۔
- Super Admin کے لیے مرکزی Collections اور تمام مجاز اسکول Collections شامل کیے گئے۔
- پہلی کامیاب سنک مکمل ڈیٹا گروپس کی ابتدائی ڈاؤن لوڈ کرتی ہے؛ بعد کی سنک میں جہاں timestamp field موجود ہے وہاں پچھلی سنک کے بعد کی تبدیلیاں لی جاتی ہیں۔ Transfer history/request جیسے غیر یکساں timestamps والے ریکارڈ دوبارہ مکمل پڑھ کر تازہ رکھے جاتے ہیں۔
- ہر صارف کی آخری سنک UID کے حساب سے الگ محفوظ ہوتی ہے۔
- آف لائن/زیرِ التوا/نیا ڈیٹا/مکمل سنک کے رنگ اور اسٹیٹس برقرار ہیں۔
- Firestore persistent local cache استعمال ہوتی ہے؛ privileged approvals اور server-only کارروائیاں آف لائن مکمل نہیں کی جاتیں۔

### Live Notifications
- نوٹیفکیشن صفحہ اب Firestore `onSnapshot` کے ذریعے نئی اطلاعات خودکار دکھاتا ہے۔
- ایک اطلاع یا تمام غیر پڑھی اطلاعات کو پڑھا ہوا نشان زد کرنے کی سہولت۔
- ہر query `recipientUid` سے محدود ہے؛ دوسرے صارف کی اطلاع پڑھنے کی اجازت نہیں۔

### Firestore Indexes
- نئے school-scoped incremental sync queries اور transfer sides کے لیے composite indexes شامل کیے گئے۔

## اہم تکنیکی نوٹ
- Sync ڈیٹا کو Firebase سے سرور کے ذریعے پڑھ کر Firestore persistent local cache میں رکھتی ہے؛ یہ ہر collection کے لیے مکمل offline-first CRUD implementation کا متبادل نہیں۔
- Firestore Security Rules ہی اصل اجازت نافذ کرتے ہیں۔ اگر Firebase Console میں نئی indexes deploy نہ ہوں تو متعلقہ query index error دے سکتی ہے۔
- مکمل Production Build، Firebase Emulator، live deployment اور Android WebView APK ٹیسٹ الگ سے کرنا باقی ہیں۔
