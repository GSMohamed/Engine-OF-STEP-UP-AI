<div dir="rtl">

# دليل الإدماج — Agent Handoff Guide
## ربط محرك المطابقة الإنتاجي (P5) بالموقع بدلًا من النسخة القديمة

> **لمن هذا الملف؟** لأي وكيل/مطور (human أو AI agent) هيستلم هذا المستودع ويكلّفه بوصل محرك المطابقة الجديد بالموقع مكان نظام التقييم القديم. كل الأرقام هنا **مقيسة فعلًا** من الجلسات السابقة ومن اختبار النشر (deployment smoke test) بتاريخ 16 ديسمبر 2026.
>
> **القاعدة الذهبية قبل أي شيء:** المحرك **يمتنع (abstain)** بشكل معايَر — الامتناع ليس خطأ، هو التصميم نفسه. أي زوج بقرار `abstain` يُوجَّه للمراجعة البشرية ولا يُفرض عليه label أبدًا.

---

## 1) ما هو الـ Production Stack بالضبط؟

الحزمة النهائية المطلقة للإنتاج (كلها بنتائج مقيسة على القسم المجمّد seed 42):

| المكوّن | الملف | الحالة على الريبو |
|---|---|---|
| النموذج **v3.2** (23 فيتشر — يشمل فيتشرز الطزاجة الأربعة) | `model-engine/cv-analyzer-engine-v2/model_v3_p4_sfd.json` | **غير مرفوع** (سياسة `.gitignore`) — انظر §2 |
| معايرة conformal (Sadinle + عتبات العائلات المنكمشة) | `model-engine/cv-analyzer-engine-v2/p5-calibration.json` | ✅ مرفوع |
| طبقة الـ Serving (TypeScript صفر اعتماديات) | `model-engine/cv-analyzer-engine-v2/p3-inference.ts` | ✅ مرفوع |
| خادم HTTP للإنتاج | `model-engine/cv-analyzer-engine-v2/serve-p5.ts` | ✅ مرفوع (هذا الدليل يشرحه) |
| عينة تعادل بايثون/TS (20 صفًا حقيقيًا من القسم المجمّد) | `model-engine/cv-analyzer-engine-v2/p5_parity_sample.json` | ✅ مرفوع |
| عقود الإنتاج (21 عقدًا) | `model-engine/cv-analyzer-engine-v2/test-p5-inference.ts` | ✅ مرفوع |

**الأرقام المرجعية (كلها مقيسة):** تعادل بايثون/TS = 0.00e+0 · conformal label-in-set = 0.930 عند الاسمي 90% · المجيبون 41.5% بدقة 0.832 · بند 0.60/0.75 على المجيبين P/R = 0.763 · سرعة القرار = 1.10ms (بمحرك القرار) و 0.71ms وسطيًا عبر HTTP كامل (قياس النشر) · عقود 21/21.

---

## 2) النموذج غير المرفوع — كيف تحصل عليه؟

`model_v3_p4_sfd.json` (505KB) مستثنى من الرفوع بسياسة المستودع (النماذج لا تُرفع، فقط السكربتات والتقارير). أمامك مساران:

1. **الأسرع (الموصى به):** اطلبه من مالك المشروع مباشرة — ملف JSON واحد 505KB. انسخه إلى `model-engine/cv-analyzer-engine-v2/`.
2. **إعادة التوليد:** شغّل سلسلة التوليد من مصدرها المجمد (كل خطوة حتمية بنفس seed):
   ```bash
   # سلسلة الفيتشرز ثم تدريب v3.2 — تحتاج أصول بيانات محلية (data/raw/)
   python3 system/p4/sfd_gate.py     # يدرّب model_v3_p4_sfd.json فوق features_v32.jsonl
   ```
   الأصول الثقيلة (`features_v32.jsonl`, `pairs_v2.json`) أيضًا محلية غير مرفوعة — لذلك المسار 2 يحتاج بيئة المالك الكاملة. **لو عندك الجلسة الأصلية للمالك استخدم المسار 1 وتوفر يوم عمل.**

---

## 3) التشغيل والـ API

### 3.1 تشغيل الخادم

```bash
cd model-engine/cv-analyzer-engine-v2
npx tsx serve-p5.ts          # يعمل على http://127.0.0.1:8787
# متغيرات البيئة: PORT=8787, HOST=127.0.0.1
```

متطلبات: Node.js ≥ 18 + `npx tsx`. **لا GPU، لا قاعدة بيانات، لا أي استدعاء شبكي** (النص مكتوب عقدًا: offline 100%).

### 3.2 نقاط النهاية (Endpoints)

#### `GET /health` — الجاهزية
```json
{"ok":true,"engine":"P5Engine (P3Engine class)","model":"model_v3_p4_sfd.json",
 "calibration":"p5-calibration.json","features":23,"families":12,
 "uptimeS":11.4,"decisionsServed":0,"offline":true}
```

#### `POST /decide` — قرار واحد
الطلب: `{"features": {..23 فيتشر..}, "track": "Backend Developer", "mult": 1.0}`

| الحقل | لازم؟ | ملاحظات |
|---|---|---|
| `features` | ✅ | كائن بأسماء الفيتشرز الـ23 **بالضبط** (انظر §4). أي اسم مجهول → **422 fail-closed** (لا تخمين أبدًا) |
| `track` | اختياري | **اسم المسار الرسمي** من `tracks_data.json` (49 مسارًا مثل `"Backend Developer"`, `"AI / Generative AI Engineer"`). يحدد عائلة الـ conformal (16 عائلة). لو غايب/غير معروف → عائلة `default` (قرار أضيق وأكثر امتناعًا — آمن لكن أقل حساسية) |
| `mult` | اختياري | قرص الانتقائية عند التشغيل. 1.0 = ضمان الـ90% المقيس. أعلى = امتناع أكثر ودقة أعلى |

الاستجابة (مقيسة فعلًا من النشر):
```json
{
  "probability": 0.20093457400798798,   // احتمال معايَر بمرحلتين (Platt ثم isotonic)
  "family": "backend",                  // عائلة conformal المستخدمة
  "set": ["match", "no_match"],         // مجموعة conformal (singleton = جواب)
  "decision": "abstain",                // match | no_match | abstain
  "thresholdUsed": 0.238,               // عتبة العائلة المنكمشة بايزيًا
  "band": {"q0": 0.3125, "q1": 0.799, "mult": 1},
  "attribution": [                       // Saabas لكل قرار — جبريًا (sum = margin − baseValue)
    {"feature": "years_req", "value": 0.7071},
    {"feature": "pref_cov", "value": -0.4981}
  ],
  "margin": 0.83, "baseValue": 0.02, "latencyMs": 1
}
```

#### `POST /batch` — دفعة (+ تكييف انزياح اختياري)
```json
{"rows": [{"features": {...}, "track": "Backend Developer"}, ...],
 "priorInfo": {"piSource": 0.43, "ySource": [0,1,...], "pSource": [0.12,0.9,...]}}
```
يرجع `{"n": 20, "decisions": [...], "latencyMs": 14}`. لو أرسلت `priorInfo` يحسب **BBSE** لتكييف انزياح الليبل على دفعتك ويرجع `shift: {piEstimated, adjusted[]}` — **القرارات تظل على المقياس المضمون**، والاحتمالات المعدلة تُعرض كـ confidence (خفض ECE من 0.2435 إلى 0.1216 مقيسًا بصفر ليبلز اختبار).

---

## 4) الفيتشرز الـ23 (المخطط الكامل — الأسماء لا تتغير)

```
req_cov  req_direct_cov  req_count  req_missing_count     ← تغطية متطلبات JD
pref_cov  pref_count                                  ← التفضيلات
sem_missing_mean  sem_missing_max  sem_frac_above       ← الطبقة الدلالية (e5 محلي)
title_sim  seniority_gap                              ← العنوان والأقدمية
years_cv  years_req  years_gap  years_known            ← الخبرة
cv_skill_count  cv_tech_ratio  unverified_ratio        ← كثافة سيرة المهارات
listed_count                                          ← الشهادات
fresh_cov  stale_cov  fresh_missing  has_dates         ← فيتشرز الطزاجة (P4) ★
```
★ الأربعة الأخيرة هي إضافة P4 (اضمحلال نصف عمر 5 سنوات) وهي مصدر قفزة F1 من 0.459 إلى 0.696 (استئصال نظيف: إزالتها تعيد AUC 0.7627 بالضبط).

---

## 5) دلالات القرار في الموقع (سلوك الواجهة المطلوب)

| القرار | معناه المقيس | ما يفعله الموقع |
|---|---|---|
| `match` | singleton conformal + p ≥ عتبة العائلة | اعرض كمرشح — مع الـ attribution كتفسير |
| `no_match` | singleton + p < العتبة | استبعد (مع تفسير) |
| `abstain` | مجموعة غير مفردة (مؤشرات متضاربة/ضعيفة) | **مراجعة بشرية** — هذا الـ 58.5% من التوزيع الفعلي، والمحرك مصمم ليتنحى عنها بضمير معايَر |

**إياك** أن تحوّل `abstain` إلى `no_match` "للتبسيط" — دي بالظبط الحالة اللي بنى النظام كله عشان يطلب فيها إنسانًا، وهي ميزة البيع رقم 1 (الامتناع الانتقائي بضمان 93%).

---

## 6) خطة الاستبدال في الموقع (Rollout)

1. **المرحلة 0 — التحقق قبل أي تعديل:**
   ```bash
   cd model-engine/cv-analyzer-engine-v2
   npx tsx test-p5-inference.ts          # لازم: 21 passed, 0 failed
   npx tsx serve-p5.ts &                 # خادم
   # ثم curl يدوي: /health ثم /decide بعينة parity
   ```
2. **المرحلة 1 — Shadow mode:** شغّل الخادم جنب النظام القديم، أرسل نفس الطلبات للاثنين، سجّل الاختلافات بضع أيام (يوجد `shadow-mode.ts` في نفس المجلد كنمط جاهز).
3. **المرحلة 2 — التبديل الحقيقي:** حوّل استدعاءات التقييم في الـ backend (مسارات `platform-runtime/src/lib/scoring-service.ts` و`cv-analysis-service.ts` القديمة) إلى `POST /decide` على هذا الخادم، واحتفظ بالـ endpoint القديم كـ fallback خلف feature flag.
4. **المرحلة 3 — المراقبة:** راقب نسبة `abstain` (المتوقعة ~41-59% على توزيع مختلط) ونسبة 422 (تغيير مخطط فيتشرز = أول علامة إنذار).

**ملاحظة معمارية:** الخادم عقدة واحدة (single process) بلا حالة (stateless) — الـ scale الأفقي = نسخ + load balancer. زمن القرار بالملّي ثانية فحتى عشرات الطلبات/ثانية على نسخة واحدة مريحة؛ أنشئ نسخة لكل core عند الحاجة.

---

## 7) المشاكل الشائعة وحلولها

| العرَض | السبب | الحل |
|---|---|---|
| 422 `model expects features not provided` | فيتشر ناقص/اسم غلط | راجع §4 — الأسماء حرفيًا؛ **لا تستخدم قيمًا افتراضية** (النظام fail-closed بالتصميم) |
| `family: "default"` في كل القرارات | track غايب أو اسم غير رسمي | استخدم أسماء المسارات الرسمية من `tracks_data.json` (38 مسارًا له عائلة معينة) |
| الخادم لا يبدأ: cannot find model | `model_v3_p4_sfd.json` غير موجود | انظر §2 — انسخه من المالك أو أعد توليده |
| نسبة امتناع مرتفعة أكثر من اللازم | توزيع أزواج بعيد عن التدريب أو mult عالي | ابدأ mult=1.0؛ للامتناع الأقل قلله (0.9) — لكن قياس الضمان عند 1.0 |
| لا يعمل `npx tsx` | إصدار Node قديم | Node ≥ 18 (اختبر على v24) |

---

## 8) الأمان والخصوصية (للعرض على العملاء)

- **لا يخرج أي بايت من بيانات السير الذاتية من السيرفر** — لا API خارجي في مسار الاستدلال إطلاقًا (عقد مختبر: صفر استدعاءات شبكة).
- هلوسة صفرية في الاستخراج: كل مهارة لازم تتحلل لمرساة ESCO بدليل نصي (unverified_ratio = 0.0 مقيسًا) — المصطلحات المجهولة تذهب لطابور مراجعة بشرية ولا تُدفن في "missing".
- النموذج والمعايرة ملفات JSON محلية — يمكن تدقيقهما سطرًا سطرًا.

**أرقام جاهزة للعرض:** zero hallucination · 93% conformal coverage · answered accuracy 83.2% · 1.1ms/decision · 21/21 production contracts · Python/TS parity 0.00e+0.

</div>
