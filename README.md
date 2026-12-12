# Engine of Step Up AI (Local Evaluation & Scoring Suite)

المستودع الموحد لمحركات التقييم المحلية بالمنصة (تقييم السير الذاتية، مطابقة الوظائف، الفرز الذكي، نماذج ONNX، واختبارات المتصفح) بأحدث تحديثاتها — **بالإضافة إلى المرجع العلمي الكامل (16 ورقة بحثية) وخط البحث والتطوير (P0–P5) بتنفيذ فعلي مقفول البوابات**.

> **الحالة الحالية:** المحرك **متخصص حصريًا في المجال التقني (Tech-only)** · ‏P0 (التثبيت المرجعي بلا هلوسة) ✅ مقفلة · ‏P1 (البيانات الصعبة) ✅ مقفلة 7/7 · ‏**P2 (الطبقة الدلالية) هي التالية**.

---

## البنية التنظيمية (Repository Structure)

```text
Engine-OF-STEP-UP-AI/
├── system/                          # [0] كود مراحل البحث P0–P5 (Python — التنفيذ الفعلي)
│   ├── scope/                       # قاعدة النطاق التقني TechScope v1 + معايرتها على atlas
│   ├── p0/                          # التثبيت المرجعي: لقطة ESCO + مراسي + عقد بلا هلوسة + بوابة القياس
│   ├── p1/                          # تعدين السالبات الصعبة + التحليل + بوابة G1–G7 + عينة المراجعة
│   ├── extract.py                   # المستخرج الحتمي (عقد مخرجات NER الورقة: قواميس + regex)
│   └── vocab/                       # القاموس المهني (لغات، شهادات، مهارات، مسميات)
│
├── model-engine/                    # [1] نواة نماذج التعلم الآلي (ONNX / Keras)، التدريب، وأنطولوجيا ESCO
│   ├── cv-analyzer-engine-v2/       # XGBoost ONNX (model.json إنتاج v1 + model_v2_p1.json مرشح P1)، ontology.snapshot.json، app.py، train-model.py
│   ├── cv-analyzer-engine/          # نماذج Keras و scikit-learn الأساسية
│   ├── training/                    # سكربتات توليد البيانات وتدريب النماذج
│   └── LOCAL_MODEL_PERFORMANCE_REPORT.md
│
├── scoring-module/                  # [2] وحدة التقييم المستقلة (matchhire-scoring-module - Pure TypeScript)
│   ├── src/                         # محركات ATS، Job Match، Smart Screening، Job Post Quality، و Dataset Calibration
│   ├── examples/                    # أمثلة تشغيل ومعايرة
│   ├── scripts/                     # اختبارات دلالية (test-semantic.ts)
│   └── tests/                       # 8 ملفات اختبارات وحدة (92 اختباراً عبر Vitest)
│
├── platform-runtime/                # [3] طبقات التقييم والتحليل التشغيلية داخل المنصة
│   ├── src/lib/                     # cv-analysis-service.ts، scoring-service.ts، cv-parser/، scoring/، semantic/، patterns/، validation/، rag/
│   └── scripts/                     # سكربتات التحقق والمعايرة وتوليد/دمج الداتا
│
├── data/                            # [4] قواعد البيانات + تقارير البوابات المقيسة
│   ├── reports/                     # تقارير بوابات P0 وP1 (أرقام مقيسة: هلوسة صفر، McNemar، معايرة النطاق)
│   ├── processed/                   # أصول نصية مولّدة (عينة المراجعة — parquet وsnapshots تُبنى بالسكربت ولا تُرفع)
│   ├── datasets/                    # مجموعات التدريب الخام (ResumeAtlas، unified_training_data، MENA، learned-weights)
│   ├── sql/ و vector_db/            # مخططات وبنية المهارات
│
├── training-data-cvs/               # [5] مجموعة السير الذاتية التدريبية والاختبارية المصنفة (2,582 ملف PDF/CV)
│
├── browser-testers/                 # [6] أدوات فحص واختبار الموديل محلياً داخل المتصفح
│
├── papers/                          # [7] المرجع العلمي — كتالوج 16 ورقة بحثية
│   └── README.md                    # الحكم على كل ورقة + ما نأخذه منها + الفجوات البحثية الأربع
│
├── docs/                            # [8] وثائق البحث والتطوير
│   ├── ROADMAP_P0-P5.md             # الخطة النهائية v2.1 — نطاق تقني حصري + P0 وP1 مقفلتان + بوابة P1 مصححة
│   ├── TECH_SCOPE.md                # قرار التخصص التقني: القاعدة والمعايرة والنتائج على المجموعات الثلاث
│   ├── P1_REPORT.md                 # تقرير مرحلة البيانات الصعبة: 4,663 زوجًا، نموذج v2، بوابة G1–G7، النتائج الصادقة
│   ├── DATA_INVENTORY.md            # جرد كل البيانات وأدوارها في التدريب والتقييم
│   └── PAPER_REPRODUCTION_REPORT.md # إعادة بناء نموذج الورقة: 0.557 عندنا مقابل 0.887 المعلنة
│
└── LOCAL_MODEL_PERFORMANCE_REPORT.md
```

> **ملاحظة:** ملفات PDF للأوراق الست عشرة موجودة حالياً في جذر المستودع (بأسمائها الأصلية من قواعد النشر). نقلها إلى `papers/` يتطلب git — الأوامر جاهزة في [`papers/README.md`](papers/README.md).

---

## المكونات الرئيسية

1. **`system/`** — كود مراحل البحث (الجديد):
   - `scope/`: قاعدة **TechScope v1** الشفافة (قاموس تقني/مضاد، بلا تعلم آلي) التي تُدخل كل السير والوظائف التقنية فقط — معايرة على atlas: استدعاء 0.906 وفب 0.095 على غير التقني.
   - `p0/`: التثبيت المرجعي — لقطة ESCO كاملة + بناء المراسي (ESCO ثم seed ثم تراكب عربي ثم منسّقة) + عقد "لا حالة ثالثة" + **بوابة مقيسة: unverified = 0.0، هلوسة = 0، حقن 10 مصطلحات مخترعة بصفر تسرب**.
   - `p1/`: تعدين السالبات الصعبة بأربع قواعد (POS/HN-A/HN-B/HN-C) + التحليل (McNemar + عتبات بانكماش بايزي) + بوابة G1–G7 + باني عينة المراجعة البشرية.
   - `extract.py` + `vocab/`: المستخرج الحتمي الذي يفى بعقد مخرجات NER الورقة على CPU.

2. **`model-engine/`**:
   - نماذج التقييم التجميعية `lightgbm_cv_scorer.onnx` و `xgboost_cv_scorer.onnx` مع عقد الإدخال `onnx_schema.json`.
   - أنطولوجيا المهارات القياسية `ontology.snapshot.json` وبيانات المسارات `tracks_data.json` (49 مسارًا تقنيًا عبر 8 عائلات).
   - **نموذجان الآن:** `model.json` (إنتاج v1 — لم يُمس) و`model_v2_p1.json` (مرشح P1: ‏F1 ‏0.299→0.495، AUC ‏0.640→0.747، McNemar ‏p=0.033 — لا يصعد للإنتاج إلا بعد بوابة P2).
   - خدمة الاستدلال `app.py` وخطوط التدريب (`train-model.py`, `train-lightgbm.py`, `train_cv_model_improved.py`).

3. **`scoring-module/`** (`matchhire-scoring-module`):
   - منطق تقييم نقي (Pure TypeScript) بدون اعتماد على قواعد بيانات أو واجهات خارجية.
   - يدعم أوضاع المعايرة: `strict` و `balanced` و `growth`.
   - لتشغيل الاختبارات:
     ```bash
     cd scoring-module
     npm install
     npm run typecheck
     npm test
     ```

4. **`platform-runtime/`**:
   - يضم منظومة التحليل متعدد الطبقات (`cv-analysis-service.ts`، `scoring-service.ts`، `cv-parser/*`، `scoring/*`، `semantic/*`، `validation/*`، `patterns/*`، `local-embeddings.ts`).
   - يشمل طبقة استخراج المهارات والخبرة والتواريخ، التشابه الدلالي المحلي (`all-MiniLM-L6-v2`)، وحواجز الأمان الإحصائية ومنع المبالغة.

5. **`browser-testers/`**:
   - صفحات HTML مستقلة لتشغيل واختبار تقييم السير الذاتية ونموذج ONNX مباشرة في المتصفح.

6. **`papers/`** — المرجع العلمي:
   - 16 ورقة بحثية قُرئت قراءة نقدية كاملة وتحققنا من أوعية نشرها: 6 موثوقة عالية، 1 موثوقة، 2 متوسطة-عالية، 2 متوسطة، 5 غير موثوقة.
   - منها استخرجنا فيتشرز الطزاجة، كاشف التخصص، القص-ثم-التقييم، والتثبيت المرجعي.
   - أيّ ورقة لم تقدمه: امتناعاً معايراً، ولا طزاجة، ولا تخصصاً توزيعياً فوق ESCO، ولا بروتوكولاً بلا هلوسة — **الفجوات الأربع التي تحتلها بيبرنا**.

7. **`docs/`** — وثائق البحث والتطوير:
   - `ROADMAP_P0-P5.md` (v2.1): خطة 20 أسبوعًا بست مراحل — **نطاق تقني حصري، P0 وP1 مقفلتان ببوابات مقيسة، بوابة P1 مصححة بمبرر موثق، والأهداف المطلقة انتقلت لبوابة خروج P2**.
   - `TECH_SCOPE.md`: قرار التخصص التقني — القاعدة والمعايرة (استدعاء 0.906) والنتائج: atlas ‏13,389→4,532 · NER ‏3,524→871 · البيتشمارك 2,520→2,126.
   - `P1_REPORT.md`: مرحلة البيانات الصعبة كاملة — 4,663 زوجًا معدّنًا بأربع قواعد، نموذج v2 بتحسن دال (p=0.033)، بوابة G1–G7 كلها مقفلة، والنتائج غير المجملة (انحدار POS، صعوبة HN-A) موثقة بأمانة.
   - `DATA_INVENTORY.md`: ماذا ندرّب عليه وماذا لا ندرّب عليه.
   - `PAPER_REPRODUCTION_REPORT.md`: إعادة بناء نموذج الورقة المرجعية بنتيجة صادقة قابلة للتكرار.

---

## نقطة البداية للقارئ السريع

- **مشروع جديد على الكود؟** ابدأ من `model-engine/` ثم `scoring-module/`.
- **مشروع بحثي / بيبر؟** ابدأ من [`docs/ROADMAP_P0-P5.md`](docs/ROADMAP_P0-P5.md) ثم [`docs/P1_REPORT.md`](docs/P1_REPORT.md).
- **عايز تعرف قرار التخصص التقني وأرقامه؟** [`docs/TECH_SCOPE.md`](docs/TECH_SCOPE.md).
- **عايز تعرف حكمنا على كل ورقة؟** [`papers/README.md`](papers/README.md).
- **عايز تعرف الداتا وإزاي هتتستخدم؟** [`docs/DATA_INVENTORY.md`](docs/DATA_INVENTORY.md).
- **عايز تشغّل مراحل البحث؟** `python3 system/scope/calibrate_atlas.py` ← `python3 scripts/build_tech_corpora.py` ← `python3 system/p0/run_gate.py` ← `python3 system/p1/mine_hard_negatives.py` ← `python3 system/p1/gate_p1.py`.
