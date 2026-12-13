# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — Starter v0.8

## v0.8 میں شامل
- طلبہ کے لیے Excel `.xlsx/.xls` ٹیمپلیٹ، ایکسپورٹ اور امپورٹ۔
- اساتذہ و عملہ کا ابتدائی فعال مینجمنٹ صفحہ: اسکول کے اساتذہ لوڈ، تلاش، نیا ریکارڈ اور Excel امپورٹ/ایکسپورٹ۔
- امپورٹ سے پہلے کالم نام/کلید کے مطابق میپنگ، پیش نظارہ، لازمی فیلڈ کی جانچ، B-Form/CNIC ڈپلیکیٹ جانچ، غلط قطاروں کی رپورٹ اور واضح تصدیق۔
- Firestore میں 400 ریکارڈ کے بیچز؛ ہر ریکارڈ میں موجودہ لاگ اِن اسکول کی `schoolId` سرور رولز کے تحت پابند رہتی ہے۔
- CNIC اور B-Form کو شناختی document ID نہیں بنایا جاتا۔ طلبہ کی Student ID Firestore خود بناتا ہے۔

## اہم حدود / اگلا لازمی کام
- موجودہ Excel امپورٹ کلائنٹ سے Firestore میں batch writes کرتا ہے؛ Firestore Rules کی پابندی لازم ہے، لیکن مکمل resumable server-side import job، undo/rollback، تفصیلی downloadable error workbook اور conflict reconciliation ابھی مکمل نہیں۔
- استادوں کے لیے اس ورژن میں فہرست، نیا اندراج اور Excel bulk import/export ہے؛ مکمل edit/soft-delete/restore، service history، teacher self-service اور correction request اگلے مرحلے میں درکار ہیں۔
- Super Admin کے لیے اسکول منتخب کر کے ڈیٹا دیکھنے/منتظم بنانے کا محفوظ workflow ابھی نہیں۔
- آف لائن PWA/IndexedDB queue، خودکار reconnect sync، چار رنگوں والا sync status اور Android WebView APK ابھی نافذ/ٹیسٹ نہیں۔
- Firebase deploy، Authentication provisioning، Firestore Rules Emulator tests اور حقیقی اکاؤنٹ end-to-end tests اس پیکج میں نہیں کیے گئے۔

## چلانے کا طریقہ
1. Node.js 22 انسٹال کریں۔
2. `npm install`
3. `.env.example` کو `.env` بنائیں اور Firebase Web App config درج کریں۔
4. `npm run build`
5. `npm run dev`

`xlsx` لائبریری براؤزر میں Excel فائل پڑھنے/لکھنے کے لیے استعمال ہوتی ہے۔ حساس CNIC/B-Form ڈیٹا کو عوامی شیئر نہ کریں۔
