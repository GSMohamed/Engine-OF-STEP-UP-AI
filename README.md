# Engine of Step Up AI (Local Evaluation & Scoring Suite)

المستودع الموحد لمحركات التقييم المحلية بالمنصة (تقييم السير الذاتية، مطابقة الوظائف، الفرز الذكي، نماذج ONNX، واختبارات المتصفح) بأحدث تحديثاتها.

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
└── LOCAL_MODEL_PERFORMANCE_REPORT.md
```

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
