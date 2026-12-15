<div dir="rtl">

# ملحق البيبر — نتائج التوسيع P6 (لدمجها في P5_PAPER_DRAFT قبل التقديم)

> الغرض: تحديث مسودة الورقة بأرقام P6 المقيسة كقسم نتائج إضافي («Robustness & Scale-up Experiment»).
> كل رقم هنا مقيس على قسم مجمّد، والبروتوكول نفسه المجمد حرفيًا (نفس الفيتشرز الـ23، نفس بارامترات XGBoost، نفس سلسلة المعايرة).

---

## 1) Expansion experiment (يقابل جدول Results الرئيسي)

| Evaluation (frozen) | Model | AUC | F1 | P | R |
|---|---|---|---|---|---|
| Original frozen test (287, seed 42 — external benchmark pairs) | v3.2 | 0.777 | 0.696 | 0.680 | 0.713 |
| | **v4** | **0.863** | **0.782** | 0.722 | 0.853 |
| Official-track frozen test v2 (1,776 pairs, 49 tracks, hard-negative gauntlet: 74% confusable negatives) | v3.2 | 0.613 | 0.276 | 0.560 | 0.183 |
| | **v4** | **0.704** | **0.455** | 0.431 | 0.482 |
| Arabic frozen section (152 pairs, CV-disjoint) | v3.2 | 0.765 | 0.692 | 0.545 | 0.947 |
| | **v4** | **0.803** | **0.738** | 0.622 | 0.908 |

**Overfitting discipline:** fit AUC 0.870 vs original-test 0.863 → gap **0.007**; ablation without freshness features 0.704→0.698 on v2 (and the P4-documented gain on the original test) — no leakage channel.

**Training pool:** 15,951 pairs (7,063 original minus its frozen 287 + 8,888 official-track pairs over ALL 49 tracks; test-v2 CVs purged from every training slice).

## 2) Routing (prune-then-score) at full breadth

| Metric | P4 (2 steerable tracks) | **P6 (49 tracks)** |
|---|---|---|
| POS routing recall@7 on the frozen test | 1.000 (45 pairs) | **0.9651** (459 POS pairs, gate ≥0.90) |
| Track profiles learned | — | **49/49** (20 from real atlas CVs + 29 from roadmap-composed CVs, routing-only, documented separation) |
| Full evaluations retained | 14% | 14% (7 of 49) |

## 3) Conformal abstention under distribution/document novelty (new honest finding)

| Measurement | Frozen test v2 | Original frozen 287 |
|---|---|---|
| label-in-set @ nominal 90% | 0.843 (11/16 families at nominal) | 0.833 |
| answered fraction / accuracy | 54.8% @ **0.714** | 81.2% @ 0.794 |

Diagnostic `C2b`: quantiles fitted on official-track-only calibration rows do NOT restore coverage (0.757) → the residual under-coverage is **JD-document novelty** (unseen variant texts), a genuinely new robustness measurement for the paper: conformal guarantees weaken gracefully (0.84–0.83 vs 0.90) under document novelty while the answered-set operating point stays precise.

## 4) Hallucination robustness (expanded injection suite)

0 hallucinated claims across **10 adversarial cases** (EN + AR): typos, empty, word-soup, fake JD skills, Arabic typos, Arabic word-soup, prompt-injection, invented Arabic requirements, repetition padding, markup noise — every covered claim is literally present in the source text (anchoring verified programmatically). Engine hardened: unknown EXTRA feature keys now also fail closed.

## 5) Production parity

Python/TS probability parity max|diff| = 1.08e-14 on 20 real frozen-test-v2 rows spanning 15 tracks / 7 conformal families; **25/25 production contracts** (`test-p6-inference.ts`).

</div>
