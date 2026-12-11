# MatchHire Model Engine (الذكاء الاصطناعي ومحركات التقييم)

مجلد المحرك الذكي الموحد لمنصة MatchHire AI Suite. يضم جميع نماذج التعلم الآلي، خطوط معالجة السير الذاتية (CV Parsing & ATS Scoring)، مجموعات البيانات التدريبية، ونماذج ONNX عالية السرعة.

---

## 📁 الهيكل التنظيمي (Folder Architecture)

```
model-engine/
├── cv-analyzer-engine-v2/     # محرك التحليل المتقدم v2 (ESCO Ontology + ONNX Models)
│   ├── lightgbm_cv_scorer.onnx   # نموذج LightGBM المصدر بصيغة ONNX للاستدلال فائق السرعة
│   ├── xgboost_cv_scorer.onnx    # نموذج XGBoost المصدر بصيغة ONNX
│   ├── synthetic_cv_dataset.csv  # بيانات التدريب الاصطناعية المعايرة
│   ├── train-model.py            # سكربت تدريب النماذج وضبط المعاملات الفائقة
│   ├── app.py                    # خدمة الاستدلال (Inference Microservice API)
│   ├── features.ts               # استخراج الخصائص الرياضية واللغوية (Feature Extraction)
│   └── ontology.snapshot.json    # شجرة المهارات والأدوار القياسية (ESCO Skills Hierarchy)
├── cv-analyzer-engine/        # الإصدار الأساسي لمحرك التحليل والـ Rules
├── train-lightgbm.py          # سكربت تدريب وتصدير LightGBM
├── train_cv_model.py          # خط تدريب النموذج الأساسي
├── train_cv_model_improved.py # خط تدريب النموذج المطور مع التوزيع الإحصائي
└── LOCAL_MODEL_PERFORMANCE_REPORT.md # تقرير الأداء، الدقة، وزمن الاستدلال
```

---

## 🚀 النماذج المدعومة (Active Models)

1. **LightGBM CV Scorer (`lightgbm_cv_scorer.onnx`):**
   - **الهدف:** تقييم جودة وتطابق السيرة الذاتية بدقة عالية.
   - **المدخلات (Features):** 18 ميزة رقمية تشمل: طول النص، كثافة المهارات التقنية، عدد أقسام السيرة، سنوات الخبرة، المسمى الوظيفي، كثافة الكلمات الدلالية، والتحقق من التواريخ.
   - **المخرجات:** درجة ATS النقطية (0 - 100) وتصنيف التنافسية.
   - **زمن الاستجابة:** أقل من 8 مللي ثانية على وحدة المعالجة المركزية (CPU Inference).

2. **XGBoost CV Scorer (`xgboost_cv_scorer.onnx`):**
   - نموذج احتياطي موازي يوفر تقييماً توافقياً للتحقق المزدوج (Cross-Validation).

3. **أنطولوجيا المهارات الأوروبية (ESCO Ontology Engine):**
   - أكثر من 13,800 مهارة ومسمى وظيفي تقني مصنف ومترابط دلالياً.

---

## 🛠️ كيفية إعادة تدريب النماذج (Retraining Pipeline)

```bash
cd model-engine/cv-analyzer-engine-v2
# تفعيل البيئة الافتراضية
.\venv\Scripts\Activate.ps1
# تشغيل التدريب
python train-model.py
```

---

## 🔒 مبادئ العدالة والموضوعية (Fair Evaluation)
- النموذج يعمل بشكل محايد تماماً (Zero-Bias) متجاهلاً الأسماء، الصور، الأعراق، أو توقيت التقديم.
- التقييم النهائي للمتقدمين على الوظائف يتم دفعة واحدة بعد إغلاق باب التقديم لضمان تكافؤ الفرص بنسبة 100%.
