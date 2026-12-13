# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 1.8.0

## Android WebView / Capacitor تیاری
- Capacitor 7 کی بنیادی dependencies، Android platform configuration اور npm scripts شامل ہیں۔
- `capacitor.config.ts` میں App ID `pk.edu.punjab.schoolrecords` اور `dist` web directory مقرر ہے۔
- Android wrapper بنانے کے لیے Node.js LTS، Android Studio، Android SDK اور Java 17 درکار ہیں۔

### پہلی مرتبہ Android پروجیکٹ بنانا
1. ZIP extract کریں اور پروجیکٹ فولڈر میں terminal کھولیں۔
2. `.env.example` کی نقل `.env` کے نام سے بنائیں اور Firebase Web App کی اصل معلومات بھریں۔
3. `npm install` چلائیں۔
4. `npm run build` چلائیں۔
5. `npx cap add android` چلائیں (صرف پہلی مرتبہ)۔
6. `npm run cap:sync` چلائیں۔
7. `npm run cap:open` سے Android Studio کھولیں۔
8. Android Studio میں Gradle Sync کے بعد Emulator یا فون پر Run کریں۔ APK کے لیے Build > Build Bundle(s) / APK(s) > Build APK(s) استعمال کریں۔

### ہر نئی ویب تبدیلی کے بعد
`npm run build` پھر `npm run cap:sync` چلائیں۔

## آف لائن اور سیکیورٹی کی حدود
- Capacitor wrapper، Android project کی تیاری فراہم کرتا ہے؛ اس ZIP میں تیار شدہ/دستخط شدہ APK شامل نہیں۔
- Firestore persistent cache اور Service Worker موجود ہیں۔ پہلی مرتبہ لاگ اِن، نئی ڈیوائس پر اجازت، اور Firebase Auth کی تصدیق کے لیے انٹرنیٹ درکار ہے۔
- آف لائن ہونے پر صرف پہلے سے cache شدہ اور مجاز ڈیٹا دستیاب ہو سکتا ہے۔ Super Admin approvals، school suspension، signup settings اور دوسری server-controlled کارروائیاں آف لائن مکمل نہیں ہوں گی۔
- Sync checkpoint اب UID کے ساتھ role، schoolId اور teacherId کے مطابق الگ ہے؛ اس سے رول یا اسکول تبدیل ہونے پر پرانا checkpoint غلطی سے استعمال نہیں ہوگا۔
- حقیقی Android WebView، فائل اپ لوڈ/ڈاؤن لوڈ، Back button، reconnect اور APK signing کے ٹیسٹ Android Studio پر کرنا باقی ہیں۔

## اس ریلیز کی تصدیق
Source/configuration تیار ہے۔ Dependency installation، TypeScript production build، Firebase Emulator، حقیقی Android APK اور live Firebase deployment اس ماحول میں نہیں چلائے گئے؛ انہیں کامیاب تصور نہ کیا جائے۔


## ورژن 1.9.0 کی تبدیلیاں
- Capacitor Android Back Button اور Network Status listener شامل۔
- Sync pending-write watchers میں Teacher اور Super Admin کے مجاز ڈیٹا گروپس شامل۔
- Android setup کے لیے `android:init` اور `android:prepare` scripts شامل۔
- تفصیلی ہدایات `README_URDU_V1.9.md` میں ہیں۔
