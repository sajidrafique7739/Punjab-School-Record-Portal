# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 1.9.0

## Android WebView انضمام
- Capacitor App اور Network پلگ اِن کے ذریعے Android Back Button اور Network Status کی نگرانی شامل۔
- Back Button پہلے کھلے ہوئے مینو کو بند کرتا ہے؛ پھر ڈیش بورڈ پر واپس آتا ہے؛ ڈیش بورڈ پر دوبارہ Back دبانے سے ایپ بند ہوتی ہے۔
- Android Network Status کی تبدیلی پورٹل کے Online/Offline واقعات اور SyncControl تک پہنچائی جاتی ہے۔
- Sync pending-write نگرانی میں Teacher کے اپنے پروفائل، سروس ہسٹری، اصلاحی درخواستیں اور Notifications شامل ہیں۔ Super Admin کے مجاز مرکزی، اسکول اور تبادلہ ریکارڈ بھی نگرانی میں شامل ہیں۔

## Android بنانے کا طریقہ
1. Node.js LTS، Java 17، Android Studio اور Android SDK انسٹال کریں۔
2. `.env.example` کو `.env` بنا کر Firebase Web App کی اصل معلومات درج کریں۔
3. `npm install` چلائیں۔
4. پہلی مرتبہ `npm run android:init` چلائیں۔
5. `npm run android:prepare` چلائیں؛ یہ ویب ایپ build کرکے Capacitor Android میں sync کرے گا۔
6. `npm run cap:open` سے Android Studio کھولیں، Gradle Sync کریں اور ڈیوائس/ایمولیٹر پر ٹیسٹ کریں۔

## اہم حدود
- اس سورس پیکج میں signed APK شامل نہیں؛ Android Studio سے الگ build اور signing ضروری ہے۔
- فائل download/upload اور background sync کی حقیقی Android WebView جانچ ابھی باقی ہے۔
- آف لائن موڈ میں نئی authentication یا privileged server-side کارروائیاں دستیاب نہیں ہوں گی۔
- Firebase Rules ہر صارف کی اصل اجازت نافذ کرتے ہیں؛ Sync کی client-side فہرست سیکیورٹی کا متبادل نہیں۔

## جانچ
اس ورژن میں source/configuration تبدیلیاں شامل ہیں۔ اگر dependencies یا Android SDK دستیاب نہ ہوں تو production build، Gradle build، Firebase Emulator اور live sync کو کامیاب نہ سمجھیں۔

## ورژن 1.10.0 — محفوظ Restore
- Cloud Function کے ذریعے create-only Restore شامل؛ School Admin کے لیے ہر ریکارڈ کا schoolId سرور پر validate ہوتا ہے۔
- 100 ریکارڈ فی chunk، موجودہ IDs skip، Audit Log، اور transfer collections خارج۔
- Notification read update پر سخت timestamp validation۔
- Teacher correction requests کو Sync check میں شامل کیا گیا۔
