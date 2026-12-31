# Muqabla — مُقابلة

مرجع مقابلات .NET (C# / SQL Server / EF Core / عملي) — تطبيق أندرويد وتطبيق ويندوز من نفس السورس.

## البنية
- `content/*.json` — مصدر المحتوى الوحيد (شجرة الأقسام + الـconcepts + الأسئلة بلغتين).
- `tools/gen.py` — يتحقق من المخطط ويولّد `app/js/content.js` (بيتغذي منه التطبيقين).
- `app/` — التطبيق الواحد (HTML/CSS/JS بدون أي framework): شاشات، بحث، كروت، مقابلة تجريبية، إضافة أسئلة، توليد من نص، إعدادات.
- `android/` — غلاف WebView بسيط (MainActivity + Manifest) وبناء APK بـaapt2/d8/apksigner بدون Gradle.
- `windows/` — غلاف Electron (main.js + package.json) لتغليف نفس `app/` كـexe.

## بناء الـAPK
```
cd android
ANDROID_HOME=/path/to/sdk ./build-apk.sh     # يقرا باسورد التوقيع من KS_PASS أو من /workspace/.keys/pass.txt
```
- مفتاح التوقيع الدائم بيتحفظ **بره الريبو** (`/workspace/.keys/release.jks`) ومستثنى من الجيت، فكل بناء بيطلع بنفس التوقيع والتحديثات بتركّب فوق بعضها.
- minSdk 24، targetSdk 34، APK واحد (مش split).
- بعد أي بناء: `apksigner verify --print-certs build/muqabla.apk` للتأكد من البصمة.

## تشغيل
```
python3 tools/gen.py          # يبني app/js/content.js من content/*.json
```
افتح `app/index.html` في أي متصفح، أو غلّفه كما في `android/` و`windows/`.

## المحتوى
4 أقسام / 131 مفهوم / 784 سؤال: C# (198)، SQL Server (262)، EF Core (270)، والعملي WorkFlow.RelationshipsPractice (54).
كل مفهوم فيه 6 أسئلة: 2 مبتدئ و2 متوسط و2 متقدم، بأنواع فهم/تطبيق/trade-offs، وكل مفهوم عليه سؤال تعريف واحد بس.

كل سؤال: نص السؤال بالإنجليزي + إجابة نموذجية إنجليزية + «المُقابل بيدور على إيه» مخصص للسؤال + بلوك «شرح» عربي مستقل + كود/SQL لو ينطبق + تقدير وقت + درجة تكرار.
الواجهة إنجليزية افتراضيًا (وفيها مبدّل لغة في الإعدادات)، والأسماء والأسئلة والإجابات كلها إنجليزي، والعربي في بلوك الشرح بس.

الأسئلة اللي المستخدم بيضيفها أو يولّدها بتتخزن على الجهاز وعلمها `source: "user"`، وبتتصدّر مع النسخة الاحتياطية.
