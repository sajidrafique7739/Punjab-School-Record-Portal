# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — Starter v1.3.0

## اس ریلیز میں نیا

### 1) صارفین اور رولز
- Super Admin پورٹل سے نیا Firebase Authentication اکاؤنٹ بنا سکتا ہے۔
- تین رول: `super_admin`، `school_admin`، `teacher`۔
- School Admin اور Teacher اکاؤنٹ صرف فعال اسکول کے ساتھ منسلک ہو سکتے ہیں۔
- Teacher اکاؤنٹ کے لیے اسی اسکول کا موجودہ `teacherId` لازمی ہے۔
- Super Admin صارف کو فعال/غیر فعال کر سکتا ہے؛ اپنا اکاؤنٹ غیر فعال نہیں کر سکتا، اور آخری فعال Super Admin کو بند نہیں کیا جا سکتا۔
- صارف پروفائل کی client-side create/update/delete اجازت بند ہے؛ trusted Cloud Functions ہی اکاؤنٹ provision اور status تبدیل کرتی ہیں۔

### 2) سرگرمی اور آڈٹ لاگز
- Super Admin تازہ ترین 500 آڈٹ اندراجات دیکھ اور تلاش کر سکتا ہے۔
- وقت، کارروائی، متعلقہ ریکارڈ، صارف اور اسکول دکھائے جاتے ہیں۔
- آڈٹ ریکارڈ صرف server-side لکھے جاتے ہیں؛ client-side ترمیم یا حذف بند ہے۔

### 3) سسٹم سیٹنگز اور رجسٹریشن کنٹرول
- Super Admin رجسٹریشن بٹن کی visibility اور نئی درخواستوں کی قبولیت الگ الگ کنٹرول کرتا ہے۔
- عوامی لاگ اِن صفحہ سرور سے visibility حاصل کر کے رجسٹریشن بٹن دکھاتا یا چھپاتا ہے۔
- سرور دونوں flags چیک کرتا ہے؛ صرف بٹن چھپانے سے رجسٹریشن bypass نہیں ہو سکتی۔
- ہر نئی اسکول درخواست کی منظوری Super Admin کے ذریعے لازمی ہے۔

## تعیناتی
1. Root فولڈر میں `npm install` اور `npm run build` چلائیں۔
2. `functions` فولڈر میں `npm install` اور `npm run build` چلائیں۔
3. Firebase Emulator میں پہلے Authentication، Firestore Rules، Functions اور Storage rules ٹیسٹ کریں۔
4. پھر `firebase deploy --only firestore:rules,firestore:indexes,storage,functions` چلائیں۔
5. پہلا Super Admin اکاؤنٹ Firebase Authentication میں بنائیں اور اسی UID کا فعال `users/{uid}` پروفائل محفوظ طریقے سے provision کریں۔ اس کے بعد Super Admin پورٹل سے مزید صارف بنا سکے گا۔
6. نئے صارف کو عارضی پاس ورڈ محفوظ ذریعے سے دیں؛ لاگ اِن صفحے پر password reset بھی دستیاب ہے۔

## حدود / تصدیق
- اس ریلیز میں `npm install` نیٹ ورک ٹائم آؤٹ کی وجہ سے مکمل نہیں ہوا؛ اس لیے `npm run build`، Firebase Emulator اور live deployment کی کامیابی کی تصدیق نہیں کی گئی۔
- TypeScript/TSX syntax transpilation کامیاب ہوئی؛ یہ مکمل type-check یا production build کا متبادل نہیں۔
- ای میل invitation، لازمی first-login password change، صارف کا رول/اسکول تبدیل کرنے کا workflow، مکمل paginated audit browser اور production security tests آئندہ کام ہیں۔
