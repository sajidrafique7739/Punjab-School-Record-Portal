# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 0.5

## اس مرحلے میں شامل
- School Admin صرف اپنے اسکول کے طلبہ دیکھ اور تلاش کر سکتا ہے۔
- نیا داخلہ اور طالب علم کے بنیادی/والدین/کلاس/سیشن کے کوائف۔
- مستقل Student ID خودکار؛ B-Form اختیاری اور صرف duplicate-check کے لیے۔
- موجودہ ریکارڈ میں ترمیم۔
- CSV Export۔
- Recycle Bin، server-side soft delete اور restore۔
- حذف/بحالی پر studentHistory اور auditLogs میں event۔
- callable functions میں فعال School Admin اور schoolId کی تصدیق۔

## اگلا کام
- Excel/CSV import کا preview، column mapping، validation، duplicate report اور confirmed batch import۔
- Student enrollment history، کلاس/سیکشن master، admission history۔
- مکمل emulator tests، functions/rules deployment، پھر Firebase credentials کے ساتھ production build۔

## ضروری ہدایات
اس ZIP کو deploy کرنے سے پہلے `.env` میں اپنے Firebase Web App config درج کریں۔ `firestore/firestore.rules` اور `functions` deploy کرنا ضروری ہے۔ GitHub repository میں service account key یا private credentials ہرگز شامل نہ کریں۔ اس ورژن کی npm build اس runtime میں dependency download timeout کی وجہ سے verify نہیں ہو سکی۔
