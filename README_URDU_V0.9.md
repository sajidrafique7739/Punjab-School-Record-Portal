# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — Starter v0.9

## v0.9 میں شامل
- Firebase Firestore کی persistent local cache فعال: پہلے سے پڑھے گئے مجاز ڈیٹا کی آف لائن دستیابی اور Firestore SDK کے ذریعے آف لائن writes کی مقامی queue/reconnect پر sync کی بنیاد۔ یہ cache ہر براؤزر/ڈیوائس میں الگ رہتی ہے۔
- PWA manifest اور Service Worker: پورٹل کا app shell اور دیکھی گئی static assets cache ہوتی ہیں تاکہ ویب ایپ دوبارہ آف لائن کھل سکے۔
- آن لائن/آف لائن نیٹ ورک حالت کا واضح اشارہ۔ یہ نیٹ ورک کی حالت ہے، مکمل Firebase sync کی تصدیق نہیں۔
- استاد اپنے trusted `teacherId` سے اپنا سروس ریکارڈ صرف دیکھ سکتا ہے۔
- استاد اپنے ریکارڈ میں غلطی کی اصلاح کے لیے server-validated correction request بھیج سکتا ہے۔
- School Admin استاد کا ریکارڈ محفوظ callable function کے ذریعے ترمیم کر سکتا ہے؛ CNIC duplicate check، teacher service history اور audit log لکھے جاتے ہیں۔
- Firestore rules میں استاد کی براہِ راست update بند؛ حساس ترمیم Admin SDK callable سے ہوتی ہے۔

## ضروری سیٹ اپ
- `npm install` کے بعد `npm run build` چلائیں۔
- Cloud Functions کے لیے `cd functions && npm install && npm run build` چلائیں اور پھر Functions deploy کریں۔
- `firestore/firestore.rules` deploy کرنا لازم ہے۔
- ہر استاد کے `users/{uid}` پروفائل میں درست `schoolId` اور `teacherId` موجود ہو، اور `teachers/{teacherId}` دستاویز اسی ID سے موجود ہو۔
- PWA Service Worker صرف HTTPS hosting یا localhost پر کام کرتا ہے۔ Android WebView کی service worker، file upload، download اور back navigation کی علیحدہ device testing باقی ہے۔

## باقی کام / واضح حدود
- چار رنگوں والا مکمل sync controller (سنہری مکمل sync، سرخ offline/error، نیلا pending upload، سبز نئی Firebase updates)، manual sync بٹن، per-user cache isolation/clear، conflict UI اور sync progress ابھی مکمل نہیں۔ Firestore SDK کی persistent cache اس کی بنیاد ہے، پورا مطلوبہ sync UX نہیں۔
- استادوں کی soft-delete/restore، مکمل سروس ہسٹری کے event forms (posting/transfer/promotion/leave)، correction requests کی Admin review UI باقی ہے۔
- طلبہ/اساتذہ Excel import میں resumable server jobs، rollback، field mapping wizard اور downloadable error workbook باقی ہیں۔
- باقی enrollment، results، attendance، funds، documents، transfers، markaz، notifications اور dashboard کی حقیقی Firestore implementation باقی ہے۔
- Firebase deployment، Rules Emulator، حقیقی اکاؤنٹس اور Android APK کی end-to-end testing نہیں کی گئی۔

## چلانے کا طریقہ
1. Node.js 22
2. `npm install`
3. `.env.example` سے `.env` بنا کر Firebase config درج کریں۔
4. `npm run build`
5. `npm run dev`
