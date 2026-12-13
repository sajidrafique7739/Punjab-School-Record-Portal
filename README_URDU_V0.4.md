# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — Starter v0.4

## اس مرحلے میں کیا شامل ہوا؟
- Super Admin کے لیے callable Cloud Functions: اسکول درخواست منظور/مسترد، اسکول معطل/بحال، رجسٹریشن اور Signup بٹن کنٹرول۔
- عوامی درخواست جمع کرنے کے لیے `submitSchoolApplication`؛ یہ سرور پر `systemSettings/registration` پڑھ کر رجسٹریشن بند ہونے پر درخواست رد کرتا ہے۔
- ہر privileged تبدیلی کے ساتھ `auditLogs` میں سرور کی طرف سے اندراج۔
- Super Admin UI میں منظوری/مسترد، معطل/بحال اور رجسٹریشن کنٹرول کے بٹن۔
- تمام privileged writes Admin SDK کے ذریعے؛ browser سے براہِ راست حساس write نہیں۔

## اہم: ابھی کیا باقی ہے؟
یہ Starter ہے، مکمل production deployment نہیں۔ Firebase project، Authentication، Firestore database، Cloud Functions deployment، اور حقیقی Super Admin profile کی provisioning آپ کے اپنے Firebase project میں کرنی ہوگی۔ یہاں کوئی Firebase project یا live data تبدیل نہیں کیا گیا۔ اس مرحلے میں build/test چلانے کے لیے npm dependencies انسٹال نہیں کی گئیں؛ deployment سے پہلے لازماً build اور Emulator tests کریں۔

## Firebase میں ابتدائی تیاری
1. Firebase Console میں Authentication کے Email/Password provider کو فعال کریں۔
2. Firestore میں `users/{YOUR_AUTH_UID}` دستاویز بنائیں، جہاں UID اسی Super Admin کے Firebase Authentication UID کے عین مطابق ہو۔ فیلڈز:
   - `role`: `super_admin`
   - `active`: `true`
   - `email`: منتظم کا ای میل (اختیاری)
3. `systemSettings/registration` دستاویز بنائیں:
   - `registrationEnabled`: `false`
   - `signupButtonVisible`: `false`
   - `approvalRequired`: `true`
4. Web App کی Firebase config `.env` میں رکھیں؛ `.env.example` دیکھیں۔
5. Functions کے لیے Node.js 22 اور Firebase CLI درکار ہیں۔

## Build اور deploy
پروجیکٹ کی root directory میں:

```bash
npm install
npm run build
```

Cloud Functions:

```bash
cd functions
npm install
npm run build
cd ..
firebase deploy --only firestore:rules,functions
```

Frontend کو اپنے منتخب hosting provider پر build کے بعد deploy کریں۔ GitHub Pages کے لیے Vite base path اور repository configuration الگ سے مقرر کرنا ہوگا۔

## دستی جانچ کی فہرست (Emulator/ٹیسٹ پروجیکٹ میں)
- غیر لاگ اِن صارف `submitSchoolApplication` تب بھی submit نہ کر سکے جب registration بند ہو۔ (Callable عوامی ہے؛ بند حالت میں سرور رد کرے گا۔)
- Registration ON اور Signup visible ہونے پر درست درخواست `pending` بنے۔
- duplicate EMIS code کی نئی pending/approved درخواست رد ہو۔
- غیر Super Admin چاروں privileged callables استعمال نہ کر سکے۔
- Super Admin منظوری دے تو school بنے، application approved ہو، audit log بنے۔
- rejection پر school نہ بنے، application rejected اور audit log بنے۔
- suspend/reactivate صرف school status بدلے اور audit log بنائے۔
- registration controls بدلنے پر audit log بنے؛ OFF کے بعد نئی درخواست سرور پر رد ہو۔
- Firestore Rules کے default-deny رویے اور cross-school isolation کی تصدیق ہو۔

## احتیاط
- `.env`، service account key یا نجی credentials ZIP/GitHub میں شامل نہ کریں۔
- Cloud Functions deployment کے لیے عموماً Firebase Blaze billing درکار ہو سکتی ہے؛ billing فعال کرنے سے پہلے Firebase کے موجودہ منصوبے اور اخراجات دیکھیں۔
- approvalRequired فی الحال settings میں محفوظ ہوتا ہے؛ application approval flow ہر درخواست کو `pending` بناتا ہے اور Super Admin review لازم رکھتا ہے۔
