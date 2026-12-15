# Engine of Step Up AI (Local Evaluation & Scoring Suite)

المستودع الموحد لمحركات التقييم المحلية بالمنصة (تقييم السير الذاتية، مطابقة الوظائف، الفرز الذكي، نماذج ONNX، واختبارات المتصفح) بأحدث تحديثاتها — **بالإضافة إلى المرجع العلمي الكامل (16 ورقة بحثية) وخط البحث والتطوير (P0–P6) بتنفيذ فعلي مقفول البوابات**.

> **الحالة الحالية:** المحرك **متخصص حصريًا في المجال التقني (Tech-only)** · كل المراحل منفذة: P0 ✅ (هلوسة صفر مقيسة، unverified 0.0) · P1 ✅ (7/7، McNemar p=0.033) · P2 ◐ (دلالة محلية e5 + ذهب عربي 210) · P3 ✅ (conformal 0.909 @الاسمي + تكيف انزياح BBSE ECE ‑50%) · P4 ✅ (طزاجة F1 0.696 · تخصص 0.8136 · هلوسة صفر) · **P5 ✅ (conformal فوق v3.2: 0.930 · المجيبون 41.5% بدقة 0.832 · بند 0.60/0.75 على المجيبين P/R 0.763 · عقود إنتاج 21/21 · مسودة البيبر كاملة)** · **P6 ✅ (التوسيع: 49/49 مسارًا رسميًا · v4 على القسم المجمد الأصلي F1 0.696→0.782 وAUC 0.777→0.863 بفجوة أوفرفيت 0.007 · توجيه PTS عبر 49 قاموسًا recall@7=0.9651 · قسم عربي مجمّد 152 زوجًا (v4: AUC 0.803/F1 0.738) · هلوسة صفر في 10 حالات حقن · عقود إنتاج 25/25 · حزمة مراجعة بشرية 200)**

---

## البنية التنظيمية (Repository Structure)

```text
Engine-OF-STEP-UP-AI/
├── system/                          # [0] كود مراحل البحث P0–P6 (Python — التنفيذ الفعلي)
│   ├── scope/                       # قاعدة النطاق التقني TechScope v1 + معايرتها على atlas
│   ├── p0/                          # التثبيت المرجعي: لقطة ESCO + مراسي + عقد بلا هلوسة + بوابة القياس
│   ├── p1/                          # تعدين السالبات الصعبة + التحليل + بوابة G1–G7 + عينة المراجعة
│   ├── extract.py                   # المستخرج الحتمي (عقد مخرجات NER الورقة: قواميس + regex)
│   ├── p6/                          # [P6] التوسيع: مسارات 49 رسمية + تدريب v4 + معايرته + توجيه PTS + العربي المجمّد + حزمة المراجعة
│   └── vocab/                       # القاموس المهني (لغات، شهادات، مهارات، مسميات)
│
├── model-engine/                    # [1] نواة نماذج التعلم الآلي (ONNX / Keras)، التدريب، وأنطولوجيا ESCO
│   ├── cv-analyzer-engine-v2/       # XGBoost (model.json إنتاج v1 · model_v4.json مرشح P6: F1 0.782 على المجمد الأصلي — محلي بالسياسة + معايرته p6-calibration مرفوعة)، ontology.snapshot.json، app.py، train-model.py، serve-p6.ts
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
├── papers/                         # [7] المرجع العلمي — كتالوج 16 ورقة بحثية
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
   - **نموذجان الآن:** `model.json` (إنتاج v1 — لم يُمس) و`model_v2_p1.json` (مرشح P1: F1 0.299→0.495، AUC 0.640→0.747، McNemar p=0.033 — لا يصعد للإنتاج إلا بعد بوابة P2).
   - خدمة الاستدلال `app.py` وخطوط التدريب (`train-model.py`, `train-lightgbm.py`, `train_cv_model_improved.py`).

3. **`scoring-module/` (`matchhire-scoring-module`):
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
   - `ROADMAP_P0-P5.md` (v2.6): خطة 20 أسبوعًا بست مراحل — **كل المراحل P0–P5 منفذة ببوابات مقيسة موثقة**.
   - `P2_REPORT.md` · `P3_REPORT.md` · `P4_REPORT.md` · `P5_REPORT.md`: تقارير المراحل كاملة بالأرقام المقيسة والحدود الصادقة.
   - `P5_PAPER_DRAFT.md`: مسودة البيبر الكاملة (المساهمات الأربع · البروتوكول المجمد · جداول النتائج v1→v3.2 · الاستئصال والامتناع).
   - `TECH_SCOPE.md`: قرار التخصص التقني — القاعدة والمعايرة (استدعاء 0.906) والنتائج: atlas 13,389→4,532 · NER 3,524→871 · البيتشمارك 2,520→2,126.
   - `P1_REPORT.md`: مرحلة البيانات الصعبة كاملة — 4,663 زوجًا معدّنًا بأربع قواعد، نموذج v2 بتحسن دال (p=0.033)، بوابة G1–G7 كلها مقفلة، والنتائج غير المجملة (انحدار POS، صعوبة HN-A) موثقة بأمانة.
   - `DATA_INVENTORY.md`: ماذا ندرّب عليه وماذا لا ندرّب عليه.
   - `PAPER_REPRODUCTION_REPORT.md`: إعادة بناء نموذج الورقة المرجعية بنتيجة صادقة قابلة للتكرار.

---

## نقطة البداية للقارئ السريع

- **مشروع جديد على الكود؟** ابدأ من `model-engine/` ثم `scoring-module/`.
- **مشروع بحثي / بيبر؟** ابدأ من [`docs/ROADMAP_P0-P5.md`](docs/ROADMAP_P0-P5.md) ثم [`docs/P5_REPORT.md`](docs/P5_REPORT.md) و[`docs/P5_PAPER_DRAFT.md`](docs/P5_PAPER_DRAFT.md) و[`docs/P6_REPORT.md`](docs/P6_REPORT.md).
- **عايز تعرف قرار التخصص التقني وأرقامه؟** [`docs/TECH_SCOPE.md`](docs/TECH_SCOPE.md).
- **عايز تعرف حكمنا على كل ورقة؟** [`papers/README.md`](papers/README.md).
- **عايز تعرف الداتا وإزاي هتتستخدم؟** [`docs/DATA_INVENTORY.md`](docs/DATA_INVENTORY.md).
- **عايز تعرف توسيع P6 وأرقامه؟** [`docs/P6_REPORT.md`](docs/P6_REPORT.md).
- **عايز تشغّل مراحل البحث؟** `python3 system/scope/calibrate_atlas.py` ← `python3 scripts/build_tech_corpora.py` ← `python3 system/p0/run_gate.py` ← `python3 system/p1/mine_hard_negatives.py` ← `python3 system/p1/gate_p1.py` ← `python3 system/p4/sfd_gate.py` ← `python3 system/p5/calibrate_v32.py` · وعقود الإنتاج: `cd engine && npx tsx test-p5-inference.ts` (21/21) · **وعقود P6: `npx tsx test-p6-inference.ts` (25/25 — في بيئة المالك؛ النموذج local بالسياسة الموثقة) + `npx tsx test-p6-hallucination.ts` (0 هلوسة في 10 حالات)**.
