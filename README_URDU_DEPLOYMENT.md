# GitHub اور Firebase پر ویب پورٹل لائیو کرنے کی ہدایات

اس ورژن میں دو خودکار GitHub Actions workflows شامل ہیں:
- `Deploy web portal to GitHub Pages`
- `Deploy web portal to Firebase Hosting`

دونوں workflows صرف `main` برانچ پر push یا دستی `workflow_dispatch` سے چلتے ہیں۔ Firebase workflow صرف Hosting deploy کرتا ہے؛ Firestore Rules، Indexes، Storage Rules یا Cloud Functions خودکار طور پر deploy نہیں کرتا۔ انہیں الگ سے review اور test کرنے کے بعد deploy کیا جائے گا۔

## GitHub Repository Secrets

Repository → Settings → Secrets and variables → Actions → New repository secret میں یہ secrets بنائیں:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `FIREBASE_PROJECT_ID` — Firebase Project ID (deployment target)
- `FIREBASE_SERVICE_ACCOUNT` — Firebase کے اسی Project کے Service Account کی مکمل JSON key؛ اسے چیٹ، README یا کسی public file میں ہرگز نہ ڈالیں۔

`VITE_FIREBASE_*` ویلیوز Firebase Console → Project settings → General → Your apps → Web app سے حاصل کریں۔

`FIREBASE_SERVICE_ACCOUNT` کے لیے Firebase Project کے محدود اختیارات والے CI deploy service account کی JSON key استعمال کریں۔ اس key کو محفوظ رکھیں اور عوامی جگہ پر شیئر نہ کریں۔

## GitHub Pages

Repository → Settings → Pages → Build and deployment میں `GitHub Actions` منتخب کریں۔ کامیاب workflow کے بعد ویب ایڈریس عموماً یہ ہوگا:

`https://<github-username>.github.io/Punjab-School-Record-Portal/`

## Firebase Hosting

Firebase Hosting اسی `FIREBASE_PROJECT_ID` میں live channel پر deploy ہوگا۔ کامیاب workflow کے بعد عام URL یہ ہوگا:

`https://<firebase-project-id>.web.app/`

## Firebase Authentication Authorized Domains

Firebase Console → Authentication → Settings → Authorized domains میں یہ دونوں domains شامل کریں:
- `<firebase-project-id>.web.app`
- `<github-username>.github.io`

اگر `firebaseapp.com` domain بھی استعمال ہو تو اسے بھی شامل کریں۔

## اہم حفاظتی نوٹ

- یہ workflows صرف frontend Hosting deploy کرتے ہیں۔
- Firestore Rules، Storage Rules، Indexes اور Cloud Functions کو الگ مرحلے میں review اور deploy کریں۔
- پہلے live test کے بغیر حقیقی طلبہ/اساتذہ کا حساس ڈیٹا نہ ڈالیں۔
- Firebase web config browser میں نظر آتی ہے؛ اصل حفاظت Security Rules اور backend authorization سے ہوتی ہے۔
- اگر GitHub Pages repository کا نام تبدیل ہو تو workflow میں `VITE_BASE_PATH` بھی تبدیل کرنا ہوگا۔
