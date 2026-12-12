# Engine of Step Up AI (Local Evaluation & Scoring Suite)

المستودع الموحد لمحركات التقييم المحلية بالمنصة (تقييم السير الذاتية، مطابقة الوظائف، الفرز الذكي، نماذج ONNX، واختبارات المتصفح) بأحدث تحديثاتها — **بالإضافة إلى المرجع العلمي الكامل (16 ورقة بحثية) ووثائق البحث والتطوير (P0–P5)**.

---

## البنية التنظيمية (Repository Structure)

```text
Engine-OF-STEP-UP-AI/
├── model-engine/                    # [1] نواة نماذج التعلم الآلي (ONNX / Keras)، التدريب، وأنطولوجيا ESCO
│   ├── cv-analyzer-engine-v2/       # LightGBM + XGBoost ONNX (61-feature schema)، ontology.snapshot.json، app.py، train-model.py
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
│   └── scripts/                     # سكربتات التحقق والمعايرة وتوليد/دمج الداتا (debug-score، merge-training-datasets، train-ml-predictor...)
│
├── data/                            # [4] قواعد البيانات التدريبية وقاعدة المهارات (ResumeAtlas، unified_training_data، MENA، learned-weights، skills.json)
│
├── training-data-cvs/               # [5] مجموعة السير الذاتية التدريبية والاختبارية المصنفة (2,582 ملف PDF/CV + batch_test_requirements.json)
│
├── browser-testers/                 # [6] أدوات فحص واختبار الموديل محلياً داخل المتصفح
│   ├── standalone_model_tester.html
│   ├── embedded_model.onnx
│   ├── cv_score_desktop.html
│   └── cv_score_mobile.html
│
├── papers/                          # [7] المرجع العلمي — كتالوج 16 ورقة بحثية (PDF في جذر المستودع مؤقتاً)
│   └── README.md                    # الحكم على كل ورقة + ما نأخذه منها + الفجوات البحثية الأربع
│
├── docs/                            # [8] وثائق البحث والتطوير
│   ├── ROADMAP_P0-P5.md             # الخطة النهائية v2.0 — 20 أسبوعاً / 6 مراحل / 4 مساهمات بحثية
│   ├── DATA_INVENTORY.md            # جرد كل البيانات وأدوارها في التدريب والتقييم
│   └── PAPER_REPRODUCTION_REPORT.md # إعادة بناء نموذج الورقة: 0.557 عندنا مقابل 0.887 المعلنة
│
└── LOCAL_MODEL_PERFORMANCE_REPORT.md
```

> **ملاحظة:** ملفات PDF للأوراق الست عشرة موجودة حالياً في جذر المستودع (بأسمائها الأصلية من
> قواعد النشر). نقلها إلى `papers/` يتطلب git — الأوامر جاهزة في
> [`papers/README.md`](papers/README.md).

---

## المكونات الرئيسية

1. **`model-engine/`**:
   - نماذج التقييم التجميعية `lightgbm_cv_scorer.onnx` و `xgboost_cv_scorer.onnx` مع عقد الإدخال `onnx_schema.json`.
   - أنطولوجيا المهارات القياسية `ontology.snapshot.json` وبيانات المسارات `tracks_data.json`.
   - خدمة الاستدلال `app.py` وخطوط التدريب (`train-model.py`, `train-lightgbm.py`, `train_cv_model_improved.py`).

2. **`scoring-module/`** (`matchhire-scoring-module`):
   - منطق تقييم نقي (Pure TypeScript) بدون اعتماد على قواعد بيانات أو واجهات خارجية.
   - يدعم أوضاع المعايرة: `strict` و `balanced` و `growth`.
   - لتشغيل الاختبارات:
     ```bash
     cd scoring-module
     npm install
     npm run typecheck
     npm test
     ```

3. **`platform-runtime/`**:
   - يضم منظومة التحليل متعددة الطبقات (`cv-analysis-service.ts`، `scoring-service.ts`، `cv-parser/*`، `scoring/*`، `semantic/*`، `validation/*`، `patterns/*`، `local-embeddings.ts`).
   - يشمل طبقة استخراج المهارات والخبرة والتواريخ، التشابه الدلالي المحلي (`all-MiniLM-L6-v2`)، وحواجز الأمان الإحصائية ومنع المبالغة.

4. **`browser-testers/`**:
   - صفحات HTML مستقلة لتشغيل واختبار تقييم السير الذاتية ونموذج ONNX مباشرة في المتصفح (`standalone_model_tester.html`، `cv_score_desktop.html`، `cv_score_mobile.html`).

5. **`papers/`** — المرجع العلمي:
   - 16 ورقة بحثية قُرئت قراءة نقدية كاملة وتحققنا من أوعية نشرها: 6 موثوقة عالية، 1 موثوقة، 2 متوسطة-عالية، 2 متوسطة، 5 غير موثوقة.
   - منها استخرجنا فيتشرز الطزاجة، كاشف التخصص، القص-ثم-التقييم، والتثبيت المرجعي.
   - أيّ ورقة لم تقدمه: امتناعاً معايراً، ولا طزاجة، ولا تخصصاً توزيعياً فوق ESCO، ولا بروتوكولاً بلا هلوسة — **الفجوات الأربع التي تحتلها بيبرنا**.

6. **`docs/`** — وثائق البحث والتطوير:
   - `ROADMAP_P0-P5.md`: خطة 20 أسبوعاً بست مراحل (أونتولوجي ESCO ← بيانات صعبة ← طبقة دلالية محلية ← امتناع معاير ← حزمة الابتكار ← التجربة النهائية والبيبر) ببوابات قبول مقفلة لكل مرحلة.
   - `DATA_INVENTORY.md`: ماذا ندرّب عليه وماذا لا ندرّب عليه — كل مجموعة بيانات بدورها وببوابتها.
   - `PAPER_REPRODUCTION_REPORT.md`: إعادة بناء نموذج الورقة المرجعية بنتيجة صادقة قابلة للتكرار.

---

## نقطة البداية للقارئ السريع

- **مشروع جديد على الكود؟** ابدأ من `model-engine/` ثم `scoring-module/`.
- **مشروع بحثي / بيبر؟** ابدأ من [`docs/ROADMAP_P0-P5.md`](docs/ROADMAP_P0-P5.md).
- **عايز تعرف الداتا وإزاي هتتستخدم؟** [`docs/DATA_INVENTORY.md`](docs/DATA_INVENTORY.md).
- **عايز تعرف حكمنا على كل ورقة؟** [`papers/README.md`](papers/README.md).
