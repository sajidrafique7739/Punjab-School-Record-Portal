# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ابتدائی ویب کوڈ

یہ React + TypeScript + Vite پر مبنی ابتدائی فرنٹ اینڈ ہے۔ اس میں اردو RTL لے آؤٹ، لاگ اِن اسکرین، مرکزی ڈیش بورڈ، موبائل سائیڈبار اور منصوبہ بند ماڈیولز کے ابتدائی صفحات شامل ہیں۔

## اہم موجودہ حیثیت
- یہ ابتدائی قابلِ توسیع کوڈ ہے، مکمل تیار شدہ پروڈکشن پورٹل نہیں۔
- Firebase Authentication کا ای میل/پاس ورڈ لاگ اِن کنفیگریشن موجود ہونے پر کام کرتا ہے۔
- ابھی لاگ اِن کے بعد Firestore سے صارف کا trusted role، active status اور schoolId لوڈ/تصدیق نہیں ہوتا؛ اس لیے اسے حقیقی استعمال کے لیے جاری نہ کریں۔
- طلبہ/اساتذہ کے اصل CRUD، Excel امپورٹ، تبادلے، آڈٹ اور دیگر ماڈیولز اگلے مراحل میں بننے ہیں۔
- `firestore/firestore.rules` ایک سخت ابتدائی مسودہ ہے، مکمل قواعد نہیں۔ اسے Firebase Console میں ابھی publish نہ کریں۔ پہلے Emulator tests اور باقی collections کے قواعد مکمل کرنا ضروری ہے۔
- کوئی Firebase ڈیٹا تبدیل نہیں کیا گیا اور کوئی ویب سائٹ deploy نہیں کی گئی۔

## مقامی طور پر چلانے کا طریقہ
1. Node.js LTS اور npm والے کمپیوٹر پر ZIP extract کریں۔
2. اسی فولڈر میں `.env.example` کی کاپی بنا کر اس کا نام `.env` رکھیں۔
3. Firebase Console → Project settings → Your apps → Web app سے Web App config کی values `.env` میں درج کریں۔ کسی کو پاس ورڈ، OTP یا service-account key نہ دیں۔
4. Terminal میں چلائیں:

```bash
npm install
npm run dev
```

5. Production build چیک کرنے کے لیے:

```bash
npm run build
```

## GitHub میں شامل کرنے کا طریقہ
اس فولڈر کے اندر موجود تمام فائلیں اپنے `Punjab-School-Record-Portal` repository کی `main` branch میں upload کریں۔ `.env` اپ لوڈ نہ کریں؛ صرف `.env.example` شامل کریں۔

## اگلے تعمیراتی مراحل
1. Auth state listener + Firestore trusted user profile guard
2. School Admin/Teacher role-based navigation and route protection
3. School registration, applications and approval through trusted backend
4. Students CRUD, legacy 36-column import mapping and duplicate review
5. Teachers/service history, enrollment, results, Markaz, funds and documents
6. Transfer/recycle-bin workflows, audit events, export and emulator security tests

## ورژن 0.2.0 — لاگ اِن اور صارف پروفائل کی تصدیق
- `onAuthStateChanged` کے ذریعے Firebase login session خود چیک ہوتا ہے؛ صرف بٹن دبانے سے ڈیش بورڈ نہیں کھلتا۔
- لاگ اِن کے بعد پروفائل لازماً `users/{Firebase Auth UID}` سے پڑھا جاتا ہے۔
- صرف `active: true` اور منظور شدہ رول (`super_admin`, `school_admin`, `teacher`) قبول ہوتے ہیں۔
- School Admin کے لیے `schoolId` اور Teacher کے لیے `schoolId` + `teacherId` لازمی ہیں۔
- مینو رول کے مطابق محدود ہے؛ Teacher کو انتظامی مینو نہیں دکھائے جاتے۔
- یہ صرف frontend guard ہے۔ اصل ڈیٹا تحفظ Firestore Security Rules / trusted backend میں نافذ اور Emulator tests سے ثابت کرنا ضروری ہے۔

### اہم: پہلے بنائے گئے Main Admin پروفائل کی مطابقت
اگر آپ کا پرانا دستاویز `users/main_admin` کے نام سے بنایا گیا تھا، تو یہ کوڈ اسے خودکار طور پر Super Admin نہیں مانے گا۔ Firebase Authentication کا اصل UID دیکھ کر اسی UID کے document `users/{UID}` میں trusted administrator profile کو محفوظ طریقے سے منتقل/لنک کرنا ہوگا۔ ایسا کام کسی authenticated self-service فارم سے نہ کریں، اور client-side کوڈ سے `super_admin` رول بننے کی اجازت نہ دیں۔ اس مرحلے میں آپ کے Firebase ڈیٹا میں کوئی تبدیلی نہیں کی گئی۔

### موجودہ حدود
- ابھی کسی حقیقی Firestore collection میں CRUD نہیں ہے۔
- موجودہ `firestore/firestore.rules` صرف ابتدائی مسودہ ہے؛ اسے deploy نہ کریں۔
- رول کے مطابق مینو چھپانا مکمل سکیورٹی نہیں؛ ہر collection کی server-enforced rules الگ مکمل کرنا ضروری ہے۔

## ورژن 0.3.0 — Super Admin Dashboard
- `schoolApplications` کی تازہ 50 درخواستیں پڑھنے کا ڈیش بورڈ شامل ہے۔
- `schools` کی تازہ 100 entries اور فعال/معطل شمار دکھائے جاتے ہیں۔
- `systemSettings/registration` سے رجسٹریشن ON/OFF، Signup بٹن visibility اور approvalRequired صرف read-only دکھائے جاتے ہیں۔
- Firestore Rules میں Super Admin کے لیے applications، settings اور audit logs کی read access شامل؛ client-side write بدستور بند ہے۔
- منظوری، مسترد، suspend/reactivate یا registration settings کی تبدیلی اس مرحلے میں فعال نہیں: انہیں trusted Cloud Functions/API، server-side enforcement اور audit logging کے ساتھ نافذ کرنا ضروری ہے۔
- اس ماحول میں npm dependencies install نہ ہو سکیں؛ اس لیے production build یا Firebase Emulator test کامیاب ہونے کی تصدیق نہیں کی گئی۔

## ورژن 0.4 — محفوظ انتظامی کارروائیاں
اس ورژن میں `functions/` کے اندر server-side callable Cloud Functions شامل ہیں: `submitSchoolApplication`, `reviewSchoolApplication`, `setSchoolStatus`, `updateRegistrationSettings`۔ Super Admin UI ان callable actions کو استعمال کرتا ہے۔ تفصیلی Firebase setup، deployment اور test checklist کے لیے `README_URDU_V0.4.md` دیکھیں۔


## ورژن 0.5 — Student Management

اس ورژن میں School Admin کے لیے بنیادی طلبہ مینجمنٹ ماڈیول شامل کیا گیا ہے:
- اسکول کے اپنے طلبہ کی فہرست اور تلاش (نام، Student ID، B-Form، والد، موبائل، کلاس)۔
- نیا داخلہ فارم: طالب علم، B-Form، تاریخ پیدائش، موبائل، والد/سرپرست/والدہ کی تفصیل، پتہ، کیٹیگری، کلاس، سیکشن، سیشن اور اضافی معلومات۔
- مستقل Student ID Firestore document ID سے خودکار بنتی ہے؛ B-Form document ID نہیں۔
- B-Form کی اسکول کے اندر duplicate جانچ؛ خالی B-Form کی اجازت۔
- موجودہ ریکارڈ میں ترمیم، CSV export، Recycle Bin، soft delete اور restore۔
- Soft delete/restore callable Cloud Functions کے ذریعے؛ School ID کی server-side تصدیق اور studentHistory/auditLogs event۔
- Firestore Rules میں deletedStudents اور studentHistory کی school-wise حدود۔

### اہم تنصیب
1. `npm install` چلائیں۔
2. `.env` میں Firebase Web App کی درست معلومات رکھیں۔
3. Cloud Functions کے لیے `cd functions && npm install && npm run build` چلائیں، پھر Firebase Functions deploy کریں۔
4. `firestore/firestore.rules` کو Firebase پر deploy کریں۔
5. پہلے Firebase Emulator میں School Admin کے اپنے schoolId، cross-school access، teacher denial، soft delete اور restore کے ٹیسٹ کریں۔
6. GitHub Pages پر صرف frontend deploy ہوگا؛ callable functions کے لیے Firebase project میں Cloud Functions فعال ہونا ضروری ہے۔

یہ ZIP ابھی deploy شدہ پورٹل نہیں ہے۔ اس ماحول میں dependencies ڈاؤن لوڈ نہ ہونے کی وجہ سے build verification مکمل نہیں ہو سکی؛ Firebase credentials اور production deployment بھی باقی ہیں۔


## موجودہ ریلیز

تازہ ترین ابتدائی پیکج `v0.8` ہے۔ اس میں طلبہ اور اساتذہ دونوں کے لیے Excel ٹیمپلیٹ، امپورٹ پیش نظارہ، بنیادی validation، ڈپلیکیٹ جانچ، تصدیقی بیچ امپورٹ اور Excel ایکسپورٹ شامل ہیں۔ تفصیل اور نامکمل کام کے لیے `README_URDU_V0.8.md` دیکھیں۔


## تازہ ترین ورژن
اس پروجیکٹ کا تازہ Starter ورژن v0.9 ہے۔ تفصیل کے لیے `README_URDU_V0.9.md` دیکھیں۔

## تازہ ترین ورژن
اس پروجیکٹ کا تازہ Starter ورژن v1.0 ہے۔ اس میں کردار کے مطابق Sync کنٹرول، ابتدائی اور incremental sync queries، reconnect پر sync، چار رنگی sync status اور Firestore composite indexes شامل ہیں۔ تفصیل کے لیے `README_URDU_V1.0.md` دیکھیں۔

## ورژن 1.2.0 — مارکاز، فنڈز، دستاویزات اور طلبہ کے تبادلے

اس ریلیز میں پہلے سے موجود خالی مینو کی جگہ درج ذیل کام کرنے والے ماڈیول شامل کیے گئے ہیں:

- **مارکاز و ٹارگٹس:** مارکاز نام/کوڈ، تعلیمی سیشن، طلبہ و اساتذہ کے اہداف اور موجودہ تعداد؛ اسکول کے دائرے میں اندراج، مطالعہ اور آرکائیو۔
- **NSB / FTF فنڈز:** فنڈ کی قسم، مالی سال، واؤچر/حوالہ، تاریخ، وصولی یا خرچ، رقم اور تفصیل؛ رقم صفر سے زیادہ لازم ہے۔
- **اسکول دستاویزات:** PDF، JPG، PNG، Word اور Excel فائلیں زیادہ سے زیادہ 10MB تک Firebase Storage میں اپ لوڈ؛ Firestore میں صرف میٹاڈیٹا اور Storage path محفوظ ہوتا ہے۔ فائل کھولتے وقت موجودہ authenticated session سے download URL حاصل کیا جاتا ہے، مستقل URL دستاویز میں محفوظ نہیں کیا جاتا۔
- **طلبہ کے تبادلے:** بھیجنے والا School Admin درخواست بھیجتا ہے؛ وصول کرنے والا اسکول منظوری یا مسترد کرتا ہے۔ منظوری صرف Cloud Function میں ہوتی ہے اور اسی وقت طالب علم کا schoolId تبدیل، transferHistory، studentHistory اور auditLogs درج ہوتے ہیں۔ ایک طالب علم کی بیک وقت دو زیرِ التوا درخواستیں روکی جاتی ہیں۔
- Firestore rules میں ان نئی collections کی school scoping اور read/write permissions شامل ہیں؛ Storage rules بھی شامل ہیں۔ ضروری Firestore indexes شامل کیے گئے ہیں۔
- Super Admin نئے تین آپریشن ماڈیولز کا مطالعہ کر سکتا ہے؛ اسکول کی سطح پر اندراج صرف متعلقہ School Admin کرتا ہے۔

### v1.2 کی تنصیب / Firebase
1. `npm install` اور `npm run build` مقامی کمپیوٹر پر چلائیں۔
2. Firebase Console میں Cloud Storage فعال کریں اور `.env` میں `VITE_FIREBASE_STORAGE_BUCKET` درست رکھیں۔
3. پہلے Emulator پر Firestore اور Storage rules ٹیسٹ کریں۔
4. تمام Functions build ہونے کے بعد `firebase deploy --only firestore:rules,firestore:indexes,storage,functions` چلائیں۔
5. دو test schools بنا کر transfer flow آزمائیں: source school درخواست بھیجے، target school منظور کرے، اور تصدیق کریں کہ طالب علم نئے اسکول میں نظر آتا ہے جبکہ transfer history دونوں اسکولوں کے لیے محفوظ ہے۔
6. مختلف schoolId کے صارفین سے ایک دوسرے کے فنڈز، مارکاز اور دستاویزات تک رسائی کی نفی لازماً ٹیسٹ کریں۔

### موجودہ تصدیقی حد
اس ماحول میں npm dependencies نیٹ ورک ٹائم آؤٹ کی وجہ سے انسٹال نہیں ہو سکیں؛ اس لیے اس ریلیز کا TypeScript production build، Firebase Emulator test یا live deployment کامیاب ہونے کی تصدیق نہیں کی گئی۔ Firebase Storage فعال کرنا اور rules/functions deploy کرنا ابھی باقی ہے۔

## تازہ ترین ورژن — v1.3.0
`README_URDU_V1.3.md` دیکھیں۔ اس ریلیز میں Super Admin کے لیے صارف اکاؤنٹس بنانا/فعال یا غیر فعال کرنا، آڈٹ لاگز دیکھنا، رجسٹریشن سیٹنگز، اور عوامی رجسٹریشن بٹن کی سرور سے کنٹرول شدہ visibility شامل ہے۔

## تازہ ترین ورژن 1.6.0
نوٹیفکیشنز اور JSON بیک اپ Restore Preview شامل ہیں۔ تفصیل کے لیے `README_URDU_V1.6.md` دیکھیں۔

---

## ورژن 1.7.0 — Sync اور Live Notifications

- Sync scope کو وسیع کیا گیا: School Admin کے تعلیمی/انتظامی ریکارڈ، Teacher کا ذاتی پروفائل و سروس ہسٹری، اور Super Admin کے مرکزی و مجاز اسکول ریکارڈ۔
- جہاں قابلِ اعتماد timestamp موجود ہو incremental sync؛ transfer request/history جیسے ریکارڈ full refresh ہوتے ہیں تاکہ update fields کی کمی سے تبدیلیاں ضائع نہ ہوں۔
- ہر صارف کی آخری sync UID کے حساب سے الگ محفوظ ہے۔
- Notifications اب real-time listener سے اپ ڈیٹ ہوتی ہیں اور تمام unread اطلاعات کو پڑھا ہوا نشان زد کیا جا سکتا ہے۔
- نئے composite Firestore indexes شامل کیے گئے۔
- مکمل build، Firebase deployment اور Android APK کی جانچ ابھی باقی ہے۔

---

## تازہ ورژن 1.9.0
Android Capacitor پلگ اِن کے ذریعے Back Button اور Network Status integration شامل ہے۔ Teacher اور Super Admin کے Sync pending-write watchers وسیع کیے گئے ہیں۔ تفصیل کے لیے `README_URDU_V1.9.md` دیکھیں۔
