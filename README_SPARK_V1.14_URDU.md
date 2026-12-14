# Punjab School Record Management Portal — Spark Compatibility Patch v1.14

## اس پیچ میں تبدیلیاں
- عوامی لاگ اِن صفحے اور School Registration component سے `getPublicRegistrationSettings` Cloud Function کی کال ختم کی گئی۔
- Firebase Spark پر Registration محفوظ طور پر بند رکھی گئی ہے؛ درخواست جمع کروانے کا راستہ اس وقت تک فعال نہیں ہوگا جب تک قابلِ اعتماد server-side submission دستیاب نہ ہو۔
- Super Admin کے اسکول، درخواستوں اور Registration Settings کے reads الگ الگ چلتے ہیں؛ ایک collection کی permission error باقی dashboard data کو چھپائے گی نہیں۔
- Registration controls، application approval/rejection اور school suspend/reactivate کے بٹن read-only/disabled ہیں، کیونکہ ان کے لیے trusted server-side authorization اور audit logging ضروری ہے۔
- موجودہ Firestore rules اور Cloud Functions source کو حذف یا کمزور نہیں کیا گیا۔
- تمام 16 منظور شدہ ماڈیولز برقرار ہیں۔

## اہم حد
یہ مکمل پورٹل کی تکمیل نہیں ہے۔ کئی دوسرے ماڈیولز اب بھی Cloud Functions استعمال کرتے ہیں، جو Spark plan پر deploy نہیں ہو سکتے۔ ان ماڈیولز کو بغیر سکیورٹی کم کیے الگ الگ Spark-compatible بنانے اور جانچنے کی ضرورت ہے۔

## Build/Deploy
- اس ماحول میں dependencies نصب نہ ہونے کی وجہ سے `npm run build` کی کامیابی verify نہیں ہو سکی۔
- ZIP extract کرنے کے بعد Windows CMD میں `npm install` اور پھر `npm run build` چلائیں۔
- Build کامیاب ہونے کے بعد صرف Hosting deploy کریں: `firebase deploy --only hosting`
- `firebase deploy --only functions` یا `firebase deploy` نہ چلائیں۔
