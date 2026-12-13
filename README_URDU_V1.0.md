# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — v1.0

## v1.0 میں شامل
- اوپر مستقل Sync کنٹرول: سنک کے دوران گھومتا ہوا آئیکن۔
- چار حالتیں: سنہری (مکمل سنک)، سرخ (آف لائن/سرور دستیاب نہیں)، نیلا (اپ لوڈ باقی)، سبز (نیا ڈیٹا موصول)۔
- ہر Auth UID کے لیے الگ آخری سنک ٹائم؛ پہلے لاگ اِن پر ابتدائی ڈاؤن لوڈ، بعد میں incremental queries۔
- School Admin کے لیے اپنے اسکول کے طلبہ، اساتذہ اور Recycle Bin کا ڈیٹا؛ Teacher کے لیے صرف اپنا سروس ریکارڈ اور ہسٹری؛ Super Admin کے لیے اسکول اور درخواستیں۔
- Firestore persistent local cache اور Firestore SDK کی reconnect write queue کے ساتھ ہم آہنگی۔
- آن لائن واپسی پر خودکار ابتدائی sync اور Firestore کی queued writes خودکار طور پر اپ لوڈ ہوتی ہیں؛ دستی Sync بٹن بھی موجود ہے۔

## اہم تکنیکی حدود
- Incremental sync کے لیے موجودہ ریکارڈز میں `updatedAt` (اور archive میں `deletedAt`) ہونا چاہیے۔ پرانے ریکارڈز جن میں یہ فیلڈ نہیں، ان کے لیے ایک مرتبہ دوبارہ ابتدائی sync یا منتظم کی migration درکار ہو سکتی ہے۔
- Firestore کی persistent cache مشترکہ براؤزر پروفائل میں رہ سکتی ہے؛ حساس آلات پر logout کے بعد cache کو صاف/الگ کرنے کی باقاعدہ جانچ ضروری ہے۔ اس ورژن میں cache purge خودکار طور پر نافذ نہیں، کیونکہ Firebase کے فعال tabs کے دوران persistence terminate کرنا خطرناک ہے۔
- نیٹ ورک indicator ڈیوائس کی connectivity بتاتا ہے؛ حقیقی Firebase availability صرف sync کے نتیجے سے ثابت ہوتی ہے۔
- Android WebView، حقیقی Firebase project، rules deployment اور offline/online acceptance tests ابھی الگ سے کرنے ہیں۔

## چلانے کا طریقہ
1. `.env.example` کی نقل `.env` بنائیں اور Firebase Web App کی values درج کریں۔
2. `npm install`
3. `npm run build`
4. Firebase Functions اور Firestore Rules کو مطلوبہ Firebase project پر الگ سے deploy اور test کریں۔

## v1.1 — تعلیمی ریکارڈ ماڈیولز
- کلاس انرولمنٹ: سیشن، کلاس، سیکشن، لڑکوں/لڑکیوں کی تعداد اور کلاس ٹیچر۔
- طلبہ کی روزانہ حاضری: تاریخ، کلاس، کل/حاضر/غیر حاضر؛ حاضر اور غیر حاضر کا مجموعہ کل تعداد کے برابر ہونا لازم ہے۔
- امتحانی نتائج: طالب علم، سیشن، امتحان، مضمون، کل اور حاصل کردہ نمبر؛ حاصل کردہ نمبر کل نمبروں سے زیادہ نہیں ہو سکتے۔
- یہ تینوں ماڈیول Firestore collections `classEnrollments`, `studentAttendance`, `studentResults` استعمال کرتے ہیں۔
- اسکول منتظم اپنے اسکول کا ریکارڈ بنا/ترمیم/آرکائیو کر سکتا ہے۔ استاد اپنے اسکول کا ریکارڈ صرف پڑھ سکتا ہے۔ Super Admin تمام اسکولوں کا ریکارڈ پڑھ سکتا ہے۔ مستقل حذف بند ہے۔
- Firestore rules میں ہر collection کے لیے اسکول کی حد بندی اور رول کی پابندی شامل کی گئی ہے۔

### v1.1 تعیناتی نوٹ
`firestore/firestore.rules` کو Firebase پر deploy کرنا لازم ہے۔ یہ ماڈیول تبھی کام کریں گے جب صارف کے `users/{uid}` پروفائل میں درست `role`, `active`, `schoolId` موجود ہوں اور Firestore کنفیگریشن مکمل ہو۔
