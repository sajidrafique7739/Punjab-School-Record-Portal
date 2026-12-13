# پنجاب اسکول ریکارڈ مینجمنٹ پورٹل — ورژن 1.12.0

اس ورژن میں ویب پورٹل کو GitHub Pages اور Firebase Hosting دونوں پر خودکار طور پر شائع کرنے کے لیے GitHub Actions شامل کیے گئے ہیں۔

- GitHub Pages کے لیے الگ workflow۔
- Firebase Hosting کے لیے الگ workflow۔
- Firebase Hosting میں SPA fallback اور Service Worker کے لیے no-cache header۔
- Vite build میں `VITE_BASE_PATH` کی سپورٹ۔
- Deployment secrets اور Firebase Authorized Domains کی اردو ہدایات: `README_URDU_DEPLOYMENT.md`۔

**اہم:** workflows تبھی کامیاب ہوں گے جب GitHub Repository میں مطلوبہ Secrets شامل ہوں اور Pages کی Source کو GitHub Actions پر سیٹ کیا جائے۔ اس ZIP سے خود بخود GitHub push یا Firebase deployment نہیں ہوتی۔ Firebase workflow صرف Hosting deploy کرتا ہے؛ Rules، Indexes، Storage اور Functions ابھی الگ سے deploy/test کرنے ہیں۔

اس ورژن کی مکمل production build اس وقت تک تصدیق شدہ نہیں جب تک dependencies install کرکے `npm run build` کامیابی سے نہ چلایا جائے۔
