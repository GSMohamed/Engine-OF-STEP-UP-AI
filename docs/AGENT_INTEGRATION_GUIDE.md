<div dir="rtl">

# دليل الإدماج — Agent Handoff Guide (P9)
## ربط محرك المطابقة الإنتاجي (v7) بالموقع بدل النسخة القديمة

> **لمن هذا الملف؟** لأي وكيل/مطور (human أو AI agent) هيستلم هذا المستودع ويكلّفه بوصل محرك المطابقة الجديد بالموقع مكان نظام التقييم القديم. كل الأرقام هنا **مقيسة فعلًا** — المراجعة البشرية الكاملة في [`P8_HUMAN_REVIEW.md`](P8_HUMAN_REVIEW.md) والتقرير الفني في [`P8_REPORT.md`](P8_REPORT.md).
>
> **القاعدة الذهبية قبل أي شيء:** المحرك **يمتنع (abstain)** بشكل معايَر — الامتناع ليس خطأ، هو التصميم نفسه. أي زوج بقرار `abstain` يُوجَّه للمراجعة البشرية ولا يُفرض عليه label أبدًا. والآن أيضًا: قرار `match` مع `evidenceGate.flag=true` = قبول آلي **+ شارة «يُنصح بمراجعة»** يجب أن يعرضها الموقع.

---

## 1) ما هو الـ Production Stack بالضبط؟

الحزمة النهائية المطلقة للإنتاج (**P9**، محلية 100% بلا أي مفتاح خارجي):

| المكوّن | الملف | الحالة على الريبو |
|---|---|---|
| النموذج **v7** (27 فيتشر، مدرَّب على بيانات حقيقية موسومة بشريًا أيضًا) | `model-engine/cv-analyzer-engine-v2/model_v7.json` | ✅ مرفوع |
| معايرة conformal فوق v7 (Sadinle + novelty + كميات عائلات real-first من البيانات الحقيقية) | `model-engine/cv-analyzer-engine-v2/p9-calibration.json` | ✅ مرفوع |
| قواميس التوجيه (49 مسارًا) | `model-engine/cv-analyzer-engine-v2/p7-route-profiles.json` | ✅ مرفوع |
| OCR محلي (عربي+إنجليزي) | `model-engine/cv-analyzer-engine-v2/tessdata-local/` (ara+eng) | ✅ مرفوع |
| خادم HTTP الإنتاجي | `model-engine/cv-analyzer-engine-v2/serve-p7.ts` | ✅ مرفوع (defaults على v6+p8cal) |
| طبقة الابتلاع (أقسام EN/AR + OCR + DOCX) | `model-engine/cv-analyzer-engine-v2/ingest.ts` | ✅ مرفوع |
| محرك القرار (conformal + Saabas + بوابة الأدلة) | `model-engine/cv-analyzer-engine-v2/p3-inference.ts` | ✅ مرفوع |
| عينة تعادل بايثون/TS (20 صفًا حقيقيًا) | `model-engine/cv-analyzer-engine-v2/p9_parity_sample.json` | ✅ مرفوع |
| عقود الإنتاج (37) | `model-engine/cv-analyzer-engine-v2/test-p9-inference.ts` | ✅ مرفوع |
| عقود الابتلاع (44) | `model-engine/cv-analyzer-engine-v2/test-ingest.ts` | ✅ مرفوع |

**الأرقام المرجعية (كلها مقيسة):** F1 اختبار v2 = **0.8662** · F1 القسم الأصلي = 0.8379 · **الاختبار الحقيقي المجمّد (1,096 زوجًا حقيقيًا بشري التوسيم): F1 0.605 / AUC 0.790** (كان 0.476/0.642 قبل P9) · conformal label-in-set = **0.959 (v2) · 0.909 (الأصلي) · 0.909 (الحقيقي)** كلها فوق الاسمي 90% · تعادل py/ts = 0.00e+0 · الضغط: 50 تقييمًا p95=62ms · هلوسة 0/22.

## 2) التشغيل في 3 خطوات

```bash
cd model-engine/cv-analyzer-engine-v2
npm install                                  # مرة واحدة
npx tsx test-p9-inference.ts                  # يجب أن يطبع: 37 passed, 0 failed
npx tsx serve-p7.ts                           # defaults: model_v7.json + p9-calibration.json
# PORT (default 8787), HOST (default 127.0.0.1)
# لا حاجة لأي P7_MODEL/P7_CAL — الحزمة النهائية (v7) هي الافتراضية
```

متطلبات النظام للـOCR: `tesseract 5.x` + `pdftoppm` (poppler-utils) — **كلاهما حزم لينكس قياسية مجانية، لا مفاتيح، لا خدمات سحابية**. الـe5 محلي تحت `models/Xenova/multilingual-e5-small` (سكربت التحميل: `scripts/download_e5_model.sh` — مرة واحدة).

## 3) الـEndpoints (وماذا يعرض كل منها للموقع)

| Endpoint | المدخل | المخرج |
|---|---|---|
| `GET /health` | — | الجاهزية + إصدارات الأصول + offline:true |
| `POST /evaluate` | `{cvText, jdText, jdTitle?}` | **نداء واحد للموقع**: cvSections (أقسام السيرة) + jd (title/track/requirements/niceToHave) + features (27) + route + **decision** |
| `POST /ingest` | `{fileB64, fileName, jdText?, jdTitle?}` | ملف خام (PDF/DOCX/PNG/JPG/TXT) → OCR تلقائي عند الحاجة → أقسام → فيتشرز → قرار |
| `POST /decide` | `{features(27), track?, mult?}` | قرار من فيتشرز جاهزة (للتكاملات منخفضة المستوى) |
| `POST /route` | `{cvText, jdText, jdTitle?}` | فيتشرز التوجيه الـ4 + مسار الـJD |
| `POST /batch` | `{rows[], priorInfo?}` | دفعة قرارات + تكيف BBSE لانزياح التسمية |

### مثال: التقييم الكامل لمرشح (ما يستدعيه الموقع فعليًا)

```bash
curl -s -X POST http://127.0.0.1:8787/evaluate \
  -H "Content-Type: application/json" \
  -d '{"cvText": "<نص السيرة>", "jdText": "Job Title: Backend Developer\nRequirements:\n- 5+ years Java\n- Docker", "jdTitle": "Backend Developer"}'
```

المخرج (مقتطف):
```json
{
  "cvSections": [{"kind": "skills", "header": "TECHNICAL SKILLS", "text": "..."}],
  "jd": {"track": "Backend Developer", "requirements": "- 5+ years Java\n- Docker"},
  "features": {"req_cov": 0.88, "route_norm": 0.86, "fresh_cov": 0.5, "...": 0},
  "decision": {
    "probability": 0.864, "family": "backend",
    "decision": "match", "set": ["match"],
    "thresholdUsed": 0.39, "band": {"q0": 0.385, "q1": 0.875, "mult": 1},
    "attribution": [{"feature": "req_cov", "value": 0.66}],
    "evidenceGate": null
  }
}
```

## 4) دلالات القرار في واجهة الموقع (مهم — لا تُبسّطها)

| القرار | ما تعرضه الموقع | أي قائمة |
|---|---|---|
| `match` بلا `evidenceGate` | «قبول — تطابق معايَر 90%» | قائمة القبول الآلي |
| `match` **مع** `evidenceGate.flag=true` | «قبول — **يُنصح بمراجعة بشرية سريعة**» + أسباب البوابة (مثل years_gap) | قائمة القبول + قائمة المراجعة الأولية |
| `abstain` | «مراجعة بشرية» (الاحتمال بين حزمتي conformal) | قائمة المراجعة |
| `no_match` | «غير مطابق» | قائمة الرفض (أو إخفاء بحذر) |

**لا تفرض label على abstain أبدًا** — البوابة التوزيعية هي ضمان الجودة. الحالات الأربعة للأسباب في evidenceGate: `req_cov<0.35` · `no-direct-requirement-hit` · `years_gap<-1` · `thin-coverage-and-fully-unverified` · `routing-only-match` — اعرضها للمراجع كنص.

## 5) الابتلاع من الموقع (upload إلى قرار)

1. الواجهة تقرأ الملف المرفوع كـbase64 وتستدعي `/ingest` مع `{fileB64, fileName, jdText}`.
2. الـPDF ذو النص المضغوط يُقرأ مباشرة؛ الممسوح/الصور تمر بـOCR (ara+eng) تلقائيًا — `ocrUsed:true` في المخرج (اعرض «تمت قراءة الملف بمسح ضوئي» للمستخدم).
3. `sections` في المخرج = أقسام السيرة المكتشفة (contact/skills/experience/education/…) — استخدمها لعرض «ما فهمناه من سيرتك» مع إمكانية تصحيح المستخدم.
4. ملف تالف/فارغ → خطأ 422 بنيوي (`ingest-failed`) — اعرض رسالة «تعذر قراءة الملف» ولا تخمن.

## 6) عقود ما قبل الإطلاق (shipped مع الكود — لا تتخطَّ)

```bash
npx tsx test-p9-inference.ts      # 37/37: parity, additivity, fail-closed, BBSE, evidence gate, metrics
npx tsx test-ingest.ts            # 44/44: أقسام EN/AR, PDF/DOCX/OCR, JD, fail-closed
npx tsx test-p7-hallucination.ts  # 0/22 حقن هلوسة
```

## 7) ترقية من النسخة القديمة (serve-p5/v3.2)

| القديم (v3.2) | الجديد (P9/v7) |
|---|---|
| 23 فيتشر | 27 فيتشر (+4 توجيه) |
| القرار من score فقط | القرار + **بوابة أدلة استشارية** |
| بلا ابتلاع (نص فقط) | **PDF/DOCX/صور + OCR عربي** |
| تقسيم عتبات 21 عقدًا | 34 عقدًا (parity + routing + evidence) |
| F1 (أصلي) 0.696 | **0.8379** · (حقيقي: 0.476→**0.605**) |
| المجيبون 41.5% بدقة 0.832 | v2: المجيبون **90%** بدقة **0.954** · الحقيقي: المجيبون 46.9% بدقة 0.805 (امتناع صادق) |

**خطوات الترقية:** (1) أوقف serve-p5 · (2) شغّل serve-p7 (نفس الجهاز، نفس node) · (3) وجّه كول الواجهة من `/decide`-only إلى `/evaluate` (أو `/ingest` للملفات) · (4) اعرض حالات abstain/evidenceGate كما في §4.

## 8) حدود صادقة يجب أن يعرفها فريق الموقع

1. **JD بمسمى خارج الـ49 مسارًا**: يُوجَّه ذاتيًا (`route_jdconf` منخفضة) — القرار يبقى سليمًا لكن اعرض المسمى المكتشف للمراجعة.
2. **CV فائق الرشاقة (سطران بعد OCR)**: أدلة شحيحة → p منخفض — الحل واجهة: اطلب CV أكمل، لا تتلاعب بالقرار.
3. **عنوان JD يخالف متنه**: النظام يمتنع للحالات الحدودية بدل التخمين — هذا مقصود (المراجعة البشرية أرخص من توظيف خاطئ).

</div>
