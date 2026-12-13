# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 0.6

## اس مرحلے میں شامل
- ورژن 0.5 کے تمام سابقہ فیچرز برقرار۔
- ای میل اور پاس ورڈ کے ذریعے Firebase Authentication لاگ اِن۔
- لاگ اِن کے بعد `users/{Auth UID}` سے قابلِ اعتماد پروفائل، فعال حالت اور رول کی تصدیق۔
- اسکول ایڈمن کے لیے `schoolId` اور ٹیچر کے لیے `schoolId` + `teacherId` کی لازمی جانچ۔
- پاس ورڈ بھولنے پر Firebase کا محفوظ Password Reset Email۔
- عام لاگ اِن غلطیوں کے لیے واضح اردو پیغامات، بشمول غلط اسناد، عارضی پابندی اور نیٹ ورک مسئلہ۔

## لاگ اِن کی موجودہ حیثیت
لاگ اِن UI اور Firebase Auth sign-in کوڈ موجود ہیں۔ حقیقی لاگ اِن چلانے کے لیے `.env` میں Firebase Web App کی درست معلومات، Firebase Console میں Email/Password provider کی فعّال ترتیب، اور `users` collection میں Auth UID کے عین مطابق فعال صارف پروفائل درکار ہے۔ اس ZIP میں کوئی حقیقی اکاؤنٹ یا پاس ورڈ شامل نہیں۔

## ابھی شامل نہیں
- عوامی School Registration فارم اور اس کی سرور سائیڈ درخواست جمع کرانے کی کارروائی۔
- Admin کی طرف سے account provisioning / invitation flow۔
- مکمل PWA offline shell، local pending queue اور sync status UI۔
- Android WebView APK۔

## لازمی اگلے ٹیسٹ
1. Firebase Email/Password provider فعال کریں۔
2. تینوں رولز کے test users بنائیں اور `users/{uid}` پروفائلز درست درج کریں۔
3. درست/غلط پاس ورڈ، غیر فعال پروفائل، غائب پروفائل اور password reset ای میل ٹیسٹ کریں۔
4. Firestore Rules اور Cloud Functions کو Emulator میں ٹیسٹ کیے بغیر production deploy نہ کریں۔

## Build / Deployment
`.env.example` کی بنیاد پر مقامی `.env` بنائیں۔ secrets یا service-account key کو ZIP/GitHub میں شامل نہ کریں۔ یہ development milestone ہے؛ Firebase project کے ساتھ production deployment یا end-to-end test ہونے کا دعویٰ نہیں۔


## ورژن 0.7 — اسکول رجسٹریشن درخواست
- لاگ اِن صفحے سے نیا اسکول رجسٹریشن فارم کھلتا ہے۔
- فارم میں اسکول نام، EMIS، ضلع، تحصیل، درخواست گزار، ای میل اور فون شامل ہیں۔
- فارم پہلے سرور سے عوامی رجسٹریشن کی دستیابی معلوم کرتا ہے۔
- درخواست `submitSchoolApplication` Cloud Function کے ذریعے جمع ہوتی ہے؛ Firestore میں کلائنٹ کو براہِ راست write اجازت نہیں۔
- سرور رجسٹریشن بند ہونے، بٹن چھپے ہونے اور EMIS کی duplicate درخواست/اسکول کو مسترد کرتا ہے۔
- درخواست جمع ہونے سے اکاؤنٹ خودکار طور پر نہیں بنتا؛ Super Admin منظوری اگلا الگ مرحلہ ہے۔
