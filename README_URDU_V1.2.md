# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 1.2.0

## اس ریلیز میں
- مارکاز اور انرولمنٹ ٹارگٹس کا اسکول وار ریکارڈ۔
- NSB / FTF فنڈز کی وصولی اور اخراجات کا ریکارڈ، رقم کی validation سمیت۔
- Firebase Storage میں اسکول دستاویزات کی محفوظ اپ لوڈ؛ 10MB حد اور منظور شدہ MIME types۔ Firestore میں download token URL کے بجائے صرف Storage path محفوظ ہوتا ہے۔
- دو اسکولوں کے درمیان طالب علم کی تبادلہ درخواست، وصول کنندہ اسکول کی منظوری/مسترد، اور server-side transfer history + audit logs۔
- نئی collections کے direct client writes بند؛ creation/archive callable Cloud Functions سے validate اور audit ہوتے ہیں۔
- Super Admin آپریشن ریکارڈ پڑھ سکتا ہے؛ School Admin صرف اپنے اسکول میں اندراج کرتا ہے۔ Teacher صرف مجاز دستاویزات/ریکارڈ پڑھ سکتا ہے۔

## لازمی Firebase تنصیب
1. `.env` میں Web App config اور Storage bucket کی درست values دیں۔
2. Firebase Console میں Cloud Storage فعال کریں۔
3. Dependencies: root پر `npm install`؛ پھر `functions` فولڈر میں `npm install`۔
4. Build: root پر `npm run build`؛ functions کے لیے `cd functions && npm run build`۔
5. پہلے Firebase Emulator میں Firestore Rules، Storage Rules اور دو اسکولوں کے تبادلہ ورک فلو کی جانچ کریں۔
6. کامیاب ٹیسٹ کے بعد `firebase deploy --only firestore:rules,firestore:indexes,storage,functions` چلائیں۔

## لازمی سکیورٹی ٹیسٹ
- اسکول A کا منتظم اسکول B کے فنڈز، مارکاز یا دستاویزات نہ پڑھ سکے۔
- استاد یا غیر مجاز صارف فنڈ/مارکاز/دستاویز میٹاڈیٹا نہ بنا یا تبدیل کر سکے۔
- صرف متعلقہ اسکول کا منتظم تبادلہ شروع کرے؛ صرف وصول کنندہ اسکول فیصلہ کرے۔
- منظوری کے بعد طالب علم کا schoolId بدلے اور دونوں اسکولوں کی تاریخ/آڈٹ درج ہو۔
- غیر منظور شدہ MIME، 10MB سے بڑی فائل یا دوسرے اسکول کے Storage path پر اپ لوڈ مسترد ہو۔

## تصدیق کی حد
اس پیکج میں سورس، JSON، قواعد اور TypeScript/TSX syntax کی static جانچ کی گئی۔ اس ماحول میں `npm install` نیٹ ورک ٹائم آؤٹ ہوا، اس لیے مکمل type-check، production build، Firebase Emulator یا live deployment کی کامیابی کی تصدیق نہیں کی گئی۔ اسے production میں deploy کرنے سے پہلے اوپر دیے گئے ٹیسٹ لازماً مکمل کریں۔

## ورژن 1.3.0 — صارفین، آڈٹ اور سسٹم سیٹنگز
- Super Admin کے لیے صارف اکاؤنٹ بنانے کا صفحہ شامل ہے؛ Firebase Admin Auth کے ذریعے اکاؤنٹ اور `users/{uid}` پروفائل ایک ساتھ provision ہوتے ہیں۔
- School Admin اور Teacher اکاؤنٹ بناتے وقت فعال اسکول کی تصدیق؛ Teacher کے لیے اسی اسکول کا موجودہ `teacherId` لازمی ہے۔
- صارف کو فعال/غیر فعال کرنے کی callable کارروائی؛ خود اپنا اکاؤنٹ غیر فعال نہیں کیا جا سکتا۔
- آڈٹ لاگز کی تلاش اور تازہ ترین 500 اندراجات کا مطالعہ۔ آڈٹ لاگز کلائنٹ سے تبدیل یا حذف نہیں ہو سکتے۔
- رجسٹریشن بٹن کی visibility اور نئی درخواستوں کی قبولیت سرور پر محفوظ ہوتی ہے۔ اسکول کی منظوری لازمی رکھی گئی ہے۔
- `users` collection میں client writes بند ہیں؛ اکاؤنٹس صرف trusted Cloud Functions سے بنتے/بدلتے ہیں۔

### ورژن 1.3 کی اہم تعیناتی ہدایات
1. پہلے Cloud Functions dependencies انسٹال کر کے `npm run build` چلائیں، پھر Functions deploy کریں۔
2. Firestore Rules deploy کریں۔
3. کم از کم ایک Super Admin کا `users/{Auth UID}` پروفائل پہلے سے محفوظ ہونا چاہیے۔
4. صارف بنانے کے لیے Super Admin کا Firebase Authentication میں لاگ اِن ہونا ضروری ہے۔ عارضی پاس ورڈ محفوظ ذریعے سے نئے صارف کو دیں اور پہلی لاگ اِن کے بعد تبدیل کروائیں۔
5. اس سورس میں خودکار ای میل دعوت یا لازمی first-login password change ابھی شامل نہیں؛ یہ اگلے سکیورٹی مرحلے کا کام ہے۔
