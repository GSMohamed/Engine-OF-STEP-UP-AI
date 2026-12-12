<div dir="rtl">

# مجلد الأوراق البحثية — Research Papers

هذا المجلد هو **المرجع العلمي** لمشروع محرك مطابقة السيرة الذاتية بالوظيفة (CV–JD Matching Engine).

يضم كتالوج **16 ورقة بحثية** قُرئت قراءة نقدية كاملة (نصًّا ورمزًا)، وتحققنا من أوعية نشرها عبر
البحث الخارجي المباشر (موقع الناشر، Scopus، Web of Science، معامل التأثير JCR، مؤشر SJR،
سجل الاستشهادات)، ثم حُدد لكل ورقة **ما يؤخذ وما يُرفض**.

- الخطة الكاملة المستندة إلى هذا التحليل: [`docs/ROADMAP_P0-P5.md`](../docs/ROADMAP_P0-P5.md)
- نتيجة إعادة بناء الورقة المرجعية (asi-09-00154): [`docs/PAPER_REPRODUCTION_REPORT.md`](../docs/PAPER_REPRODUCTION_REPORT.md)
- جرد بيانات التدريب والتقييم: [`docs/DATA_INVENTORY.md`](../docs/DATA_INVENTORY.md)

---

## حالة ملفات PDF

ملفات PDF موجودة حاليًا **في جذر المستودع** (واحد لكل ورقة، بالأسماء المذكورة في العمود الثاني
بالأسفل). نقلها إلى هذا المجلد يتطلب git لأن أدوات API لا تنقل ملفات ثنائية كبيرة:

```bash
git clone https://github.com/GSMohamed/Engine-OF-STEP-UP-AI.git
cd Engine-OF-STEP-UP-AI
git mv *.pdf papers/
git commit -m "chore: move research papers into papers/"
git push origin main
```

---

## الكتالوج الكامل — 16 ورقة

| # | الملف (جذر المستودع) | الورقة والوعاء | الحكم بعد التحقق | ما نأخذه منها |
|---|---|---|---|---|
| 1 | `1-s2.0-S0306457325003346-main.pdf` | **FKGRec** — Information Processing and Management (إلسفير، 2026) | موثوقة عالية | عوامل النسيان الثلاثة ← فيتشرز طزاجة المهارة (P4)؛ صدق الإبلاغ نمطًا نتبعه |
| 2 | `s41598-025-17918-x.pdf` | **KG-DRL** — Scientific Reports (سبرنجر نيتشر، 2025) | موثوقة عالية | انتشار الحالة ← كاشف التخصص؛ قص-ثم-اختيار ← مرور الترشيح؛ الاضمحلال الأسي؛ بروتوكول تقييم واقعي ← معيار P5 |
| 3 | `electronics-14-04385.pdf` | **LPReKL** — Electronics (إم دي بي آي، 2025) | موثوقة متوسطة-عالية | التوليد-ثم-الاسترجاع ← التثبيت المرجعي (منع الهلوسة)؛ سابقة نشرية بتشغيل 32B محليًا بلا API |
| 4 | `BDCC-09-00124-v2.pdf` | **CDARS** — Big Data and Cognitive Computing (إم دي بي آي، 2025) | موثوقة متوسطة | التحديث التزايدي + الشرح الزمني + خرائط العبور بين التخصصات (أفكارًا معمارية لا أرقامًا) |
| 5 | `A-novel-approach-for-job-matching-and-skill-recommendation-u_2025_Big-Data-R.pdf` | **نظام O\*NET** — Big Data Research (إلسفير، 2025) | موثوقة عالية | النمط الفائز: أونتولوجي مهني + ترميز دلالي؛ التقييم البشري متعدد المقيّمين |
| 6 | `Are cutting-edge technologies transforming classical approaches in automated hiring systems  A systematic literature review.pdf` | **المراجعة المنهجية** — Systems and Soft Computing (إلسفير، 2025) | موثوقة عالية | فجوة بروتوكولات التقييم في المجال؛ LLM أقل من 20% من الإنتاج الفعلي |
| 7 | `Explainable artificial intelligence in the talent recruitment process-a literature review.pdf` | **مراجعة XAI** — Cogent Business & Management (تايلور وفرانسيس، 2025) | موثوقة عالية | SHAP لكل قرار وكشف فيتشرز الانحياز (P3) |
| 8 | `3828183.3828498.pdf` | **نظام مطابقة بمسار احتياطي** (Chen & Sun) — ACM EDCS (2026) | موثوقة متوسطة-عالية | التدهور الرشيق عند فشل الطبقة الأساسية؛ الإبلاغ بفترات ثقة |
| 9 | `An AI-based framework for continuous alignment between higher education and industry skill needs.pdf` | **CurriculumCatalyst** — Discover Education (سبرنجر، 2026) | موثوقة | قياس فجوة التغطية كنسبة معلنة |
| 10 | `Design and Validation of Personalized Career Path Planning Algorithm Based on Deep Reinforcement Learning (DRL).pdf` | **مسارات مهنية بالتعلم المعزز** — Procedia Computer Science (إلسفير، 2025) | موثوقة متوسطة | مرشح لعمل مستقبلي بعد إثبات النواة — لا RL في النواة الحالية |
| 11 | `Unmasking Users in IoC LLMs Text Profiling and Privacy Implications.pdf` | **كشف الهوية** — International Journal of Information Security (سبرنجر، 2026) | موثوقة عالية | حجة الخصوصية بالتصميم: السيرة أخص نصوص المستخدم — لا API خارجي |
| 12 | `doc.pdf` | ورقة IJRASET (2026) | **غير موثوقة** | لا شيء — نموذج تحذيري لأوعية التحكيم السريع |
| 13 | `doc (1).pdf` | AI-Powered Resume Skill Matching Using AWS and Generative AI — IJRASET (2026) | **غير موثوقة** | فكرة الارتباط بخبراء بشر (نطبقها موثقة في P5) |
| 14 | `doc (2).pdf` | AI Skill Path Using Generative AI and ATS Analytics — IJRASET (2026) | **غير موثوقة** | لا شيء |
| 15 | `2208182190.pdf` | Smart Resume Screening with BERT-Based ML — IJERD (2026) | **غير موثوقة** (قوائم افتراضية) | خط أساس للمقارنة العادلة في P5 فقط |
| 16 | `IJNRD2605014.pdf` | Intelligent Skill and Job Recommendation with Predictive Career Analytics — IJNRD (2026) | **غير موثوقة** | أفكار منتج بلا دليل علمي |

---

## ملخص التوزيع

| الحكم | العدد | الاستخدام |
|---|---|---|
| موثوقة عالية | 6 | نأخذ الأنماط البنيوية ونخضعها لقياسنا |
| موثوقة | 1 | نمط قياس قابل للاستعارة |
| موثوقة متوسطة-عالية | 2 | نأخذ الأفكار ونعيد إثباتها عندنا |
| موثوقة متوسطة | 2 | أفكار معمارية بلا أرقامها |
| غير موثوقة | 5 | لا شيء علميًا — واحدة فقط كخط أساس عادل |

## الفجوات البحثية التي لم تقدمها أي ورقة من الست عشرة

1. **امتناع انتقائي معايَر** بضمانات مطابقية لكل مسار وظيفي.
2. **فيتشرز واعية بطزاجة المهارة** (منحنيات نسيان للسير الذاتية).
3. **تحديد التخصص كتوزيع احتمالي** بانتشار مرجّح على ESCO/ISCO.
4. **بروتوكول استخراج مثبَّت مرجعيًا** يمنع الهلوسة بنيويًا.

هذه الفجوات الأربع هي مساهمات البيبر المستهدفة — التفاصيل والتخطيط الزمني في
[`docs/ROADMAP_P0-P5.md`](../docs/ROADMAP_P0-P5.md).

</div>
