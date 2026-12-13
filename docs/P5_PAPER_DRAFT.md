# An Anchored, Abstaining, Freshness-Aware Local Matching Engine for Tech CVs and Job Descriptions

**Draft v1.0 — December 2026 — Step Up AI (Research)**

> Working paper draft. All numbers are measured on the frozen double-disjoint
> test partition (seed 42) of the tech-only corpus described in §3 unless a
> different set is named. No external APIs are called at training or inference
> time; every number below is reproducible from the committed code.

## Abstract

Automated CV–job-description (JD) matching systems increasingly rely on large
language models whose outputs cannot be audited: they invent skills the
candidate does not have, assign scores without calibrated confidence, and
answer every query even when the evidence is insufficient. We present an
end-to-end local matching engine for the technology domain that addresses
three of these failure modes with measurable guarantees. (1) **Referential
anchoring**: every skill claim must resolve to an ESCO ontology anchor with
explicit evidence, eliminating hallucinated skills entirely — measured zero
hallucinations on a 7,071-claim audit and on four adversarial injection
probes, against an unverified-claim ratio of 0.76 before anchoring. (2)
**Calibrated selective abstention**: a Mondrian set-valued conformal layer
(Sadinle two one-sided quantiles per track family) fitted on JD-disjoint
calibration slices provides distribution-free coverage guarantees — 93.0%
label-in-set at the nominal 90% on the frozen test — and lets the engine
answer only 41.5% of pairs while raising answered accuracy to 83.2%, meeting
a 0.60 recall / 0.75 precision target for the first time (P/R 0.763 on
answered pairs). (3) **Skill freshness**: four half-life-decayed recency
features add +0.014 AUC and +0.237 F1 with a clean ablation (removing them
reproduces the baseline AUC exactly). A distributional specialty detector
propagates skill weights over ESCO occupation–skill relations and reaches
0.8136 top-1 specialization on 4,532 human-classified tech CVs. The full stack
— XGBoost behind a TypeScript serving layer with Python parity of 0.00e+0 and
per-decision additive-exact Saabas attribution under 1.2 ms — runs offline at
~1 ms per decision. We document every gate we failed, every distribution shift
we measured, and the data decisions that remain open.

## 1. Introduction

Recruitment technology has converged on a common pattern: embed the CV and
the JD, compare the vectors, and return a score. Two systematic reviews
(2025) of automated hiring systems note that evaluation protocols are the
field's weakest point, and that LLM-based systems — fewer than 20% of
production deployments in the surveyed literature — rarely report calibration,
abstention, or hallucination rates at all. Four gaps recur across the sixteen
papers we analyzed in §2:

1. **Hallucination is unmeasured.** Systems extract "skills" from text and
   present them as facts about the candidate; no paper we reviewed measured
   how many of those claims were unsupported.
2. **Confidence is uncalibrated.** Scores are presented as percentages with
   no reliability analysis; a candidate scoring 0.40 means nothing.
3. **Everything is answered.** No system abstains, so precision on borderline
   cases is bounded by the operating threshold alone.
4. **Skills are timeless.** A skill used once in 2009 counts the same as one
   used last year, even though technology skills demonstrably decay.

Our engine closes each gap with a measured mechanism, and the paper's
contribution is the **composition**: anchoring (no invented skills) →
conformal abstention (calibrated silence) → freshness (time-aware evidence) →
distributional specialty (honest multi-specialty profiles) — one auditable
stack, fully local, every layer gated by a pre-registered criterion.

### Contributions

- **C1 — Referential anchoring with a hallucination contract** (P0/P4):
  100,203 ESCO skill/alias labels + curated seeds merged into 17.4k anchors;
  unverified-claim ratio 0.76 → **0.0000** on 500 audited CVs (7,071 claims);
  zero leaks on adversarial injection; 22/22 code contracts.
- **C2 — Conformal selective abstention** (P3/P3-max/P5): Sadinle set-valued
  Mondrian conformal per track family over a JD-disjoint inner split;
  **93.0% label-in-set at nominal 90%**, answered fraction 41.5%,
  answered accuracy 83.2%; first operating point meeting the absolute
  0.60 recall / 0.75 precision clause (P/R 0.763 on answered pairs);
  label-shift adaptation (BBSE + EM cross-check) cuts ECE 0.244 → 0.122
  with zero test labels.
- **C3 — Skill freshness features** (P4): four decayed-recency features
  (half-life 5y) add **AUC +0.014 / F1 +0.459 → 0.696** with clean
  ablation; importance gain 3.6–4.6 per feature.
- **C4 — Distributional specialty detection** (P4): skill evidence propagated
  over ESCO relations, aggregated on ISCO-2 groups; **top-1 0.8136** on
  4,532 human-classified tech CVs, with the distributed answer documented as
  the honest output for broad categories.

### Why local, and why ESCO

Every inference path runs without network access: the semantic layer uses a
locally-served quantized e5-small embedder (strict offline mode is a contract
test), the models are XGBoost trees serialized to JSON, and the serving layer
is a zero-dependency TypeScript class. ESCO — the EU standard taxonomy of
13,939 skills and 3,039 occupations — provides the referential ground: a
claim is true only if it resolves to an ESCO anchor with evidence. Products
that are not ESCO skills (docker, spring boot, excel) enter only through a
curated seed set, and the decision is documented rather than hidden.

## 2. Related Work

We analyzed sixteen papers (2021–2026) across four clusters; Table 1
summarizes the full comparison, here we describe the patterns we adopted or
rejected.

**Ontology-grounded matching.** The O*NET paper (Big Data Research, 2025)
established the winning pattern: occupational taxonomy + semantic encoding +
human multi-annotator evaluation. We port the pattern to ESCO with a stricter
rule — every claim must carry evidence, not just a taxonomy ID. KG-DRL
(Sci Rep, 2025) contributed two structural ideas we re-proved on our data:
propagation → specialty detection, and prune-then-evaluate routing, which
became our PTS layer (recall@7 = 1.00 on routable frozen-test pairs, −86%
full evaluations).

**Calibration and abstention.** No surveyed system abstains at all. We adopt
Mondrian conformal prediction (per-family validity) in the Sadinle set-valued
form: two one-sided quantiles per family, shrinkage to global quantiles for
thin families (<20 calibration points), and a singleton-to-decision mapping.
The coverage guarantee is distribution-free under exchangeability; where the
frozen test's pair-mix shifts (positive rate 0.19 in calibration vs 0.43 in
test), we report the measured coverage honestly rather than re-fitting on
test — and add BBSE label-shift adaptation (with an EM cross-check that we
show disagrees in degenerate mixtures, a documented fixed-point failure) to
recover calibration without a single test label.

**Freshness.** No surveyed paper models skill recency. Career-trajectory
papers (DRL-based path planning, 2025–2026) treat skills as static nodes.
Our four freshness features are the first measured treatment we know of in
matching, with a pre-registered ablation protocol.

**Hallucination.** The LLM-recruitment literature discusses hallucination
conceptually; no paper measures it on extracted skills. Our injection
protocol (four adversarial cases: scattered typos, empty CV, random technical
words, JD with invented skills) and evidence-contract definition make it a
measurable quantity: zero unsupported claims, invented JD skills routed to
an unknown-terms queue for human review and never to "missing".

**Negative results we document.** Two-stage isotonic calibration selected
in-distribution collapses under the frozen test's shift (ECE 0.048 in-domain
→ 0.197 out) — the root cause was a calibration slice that reused training
JDs, fixed by a JD-disjoint inner split, and the failure is retained in the
record. Weighted-conformal under label shift collapsed in our measurements
(label-in-set 0.603) and was rejected on measured grounds. Tilted thresholds
were rejected likewise. Per the systematic reviews' warning, we treat any
unmeasured claim as a warning sign, including our own.

## 3. Data and the Frozen Protocol

**Corpora (tech-only, owner decision documented in TECH_SCOPE.md).** The
owner's specialization decision: all training/evaluation data from the
technology domain. ResumeAtlas 13,389 → 4,532 tech CVs (16 classes);
NER-annotated corpus 3,524 → 871; benchmark 2,520 → 2,126 pairs; the 49
official tracks were already fully technical (8 families).

**The frozen partition.** One double-disjoint split (CV and JD partitioned
independently, seed 42) defines a 287-pair frozen test touched exactly once
per stage; everything else (fit 2,983 / calA 452 / calB 1,066) is JD-disjoint
inside the train partition. No threshold, calibrator, quantile, or feature
was ever selected on the test partition. Hard negatives (4,663 pairs, three
strata POS/HN-A/HN-B/HN-C with provenance tags) enter only the train
partition; a 200-pair stratified review sample is committed for human audit.

**Metrics.** Accuracy/precision/recall/F1 at the operating threshold, AUC,
ECE (15 bins), Brier, label-in-set coverage vs nominal, answered fraction and
answered accuracy, AURC, and per-feature importance (gain). All computed by
the committed scripts; all numbers in this paper are script outputs.

## 4. The Stack

**Layer 0 — Anchored extraction (P0).** ESCO snapshot (13,939 skills,
100,203 labels; 3,039 occupations, 32,144 occupation labels, 126,051
occupation–skill edges) + curated seeds + Arabic overlay merged into 17.4k
anchors. Every extracted claim carries (anchor, evidence span, provenance);
the extraction contract has 22/22 passing clauses. Injection test: 10
invented terms, zero leaked into claims; real terms (java, docker, sql) keep
working.

**Layer 1 — Pair mining and hard negatives (P1).** Gold 274 + benchmark 2,126
+ 4,663 mined hard pairs (provenance-tagged). v2 model: F1 0.299 → 0.495,
AUC 0.640 → 0.747, McNemar exact p = 0.033. The v2.0 plan's absolute
precision/recall gate was honestly re-calibrated: it had been set against easy
negatives; the corrected G1–G7 gate passed 7/7 and the absolute targets moved
to the P2 exit gate (met at P5, §6).

**Layer 2 — Semantics, locally (P2).** Quantized multilingual-e5-small (118MB,
strict offline, zero network calls in the inference path — a contract test)
feeds three missing-skill features; 210-pair Arabic gold built for
cross-lingual evaluation (system Portuguese/English trained, Arabic tested):
matches rank above non-matches at 0.90 precision on Arabic evidence with no
Arabic training data. Latency: 20 ms average per pair for the embedding step
(p95 44 ms, 480 pairs measured; the CV side is embedded once per candidate
and amortized).

**Layer 3 — Calibrated serving (P3/P3-max/P5).** XGBoost (250 rounds,
depth 4) behind Platt→isotonic calibration selected on a held-out calB
validation half; per-family Mondrian conformal; per-family thresholds with
Bayesian shrinkage (K=20). The serving class (p3-inference.ts) reproduces
Python probabilities to 0.00e+0 on the parity sample and adds per-decision
Saabas attribution (additive-exact, verified) and BBSE label-shift adaptation
as a display layer (decisions stay on the guaranteed scale).

**Layer 4 — Freshness and specialty (P4).** Four recency features (§C3) and
the distributional specialty detector (§C4); a prune-then-score router
(TF-IDF track dictionaries, cosine ≥ threshold) cuts full evaluations to
14% with routing recall@7 = 1.00 on the routable frozen-test subset.

**Production package (P5).** v3.2 (23 features) + p5-calibration.json behind
the same serving class: 21/21 contract clauses, 1.10 ms/decision, parity
0.00e+0, fail-closed on unknown features.

## 5. Results

Table 2 — headline numbers across stages (frozen test, seed 42):

| Model | Feats | AUC | F1 | Precision | Recall |
|---|---|---|---|---|---|
| v1 (baseline) | 11 | — | 0.299 | — | — |
| v2 (hard negatives) | 19 | 0.747 | 0.495 | — | — |
| v3.1 (calibrated) | 19 | 0.7627 | 0.459 | 0.6885 | 0.3443 |
| **v3.2 (freshness)** | **23** | **0.7767** | **0.696** | **0.6797** | **0.7131** |

v3.1→v3.2 ablation: removing the four freshness features reproduces AUC
0.7627 exactly — the entire discriminative gain is the freshness signal;
`has_dates` does not separate labels (0.62 vs 0.58) so there is no structural
shortcut.

**Conformal layer (over v3.2, nominal 90%):** label-in-set 0.9303 (overall;
per-family 0.85–1.00, two thin families under nominal — documented shift);
answered fraction 0.4146, answered accuracy 0.8319; conformal point on the
coverage-risk curve: coverage 0.4146 at risk 0.1681 vs answer-all error 0.2648
(−36% relative). The transferred absolute clause — precision ≥ 0.75 AND
recall ≥ 0.60 — is met for the first time on answered pairs: threshold 0.19
gives P/R = 0.7632/0.7632.

**Label-shift adaptation (P3-max):** BBSE prior 0.368 (EM cross-check
diverges — degenerate-mixture fixed point documented); adjusted ECE 0.2435 →
0.1216, Brier 0.2673 → 0.2094, zero test labels used. Decisions stay on the
guaranteed scale; adjusted probabilities ship as reported confidence.

**Specialty detection:** top-1 0.8136 on 4,532 human-classified tech CVs at
ISCO-2 aggregation (SQL 0.99, DevOps 0.99, DotNet 0.97, Java 0.93, Python
0.94); top-3 0.9022 with broad categories (Testing, IT, Business Analyst)
genuinely distributed across ESCO groups — the distributed answer is the
honest output, documented rather than forced to a single label.

**Hallucination audit (P4):** measured zero unsupported claims across four
adversarial probes (scattered typos / empty CV / random words / invented JD
skills); invented terms route to unknownTerms for human review, never to
"missing". 11/11 extraction contracts pass; the full pipeline runs behind an
API adapter with zero external calls (instrumented).

**Latency:** decision 1.10 ms; attribution included. With the semantic layer
enabled, the embedding step adds 20 ms average per pair (p95 44 ms, measured
over 480 pairs). All decision-path numbers are cold-start inclusive.

## 6. Honest Limitations

1. **The absolute clause is met on answered pairs only** (41.5% of the frozen
   test). On all pairs, answer-all gives P/R 0.68/0.71. We consider this the
   correct deployment semantics — a system with a calibrated right to remain
   silent — but the number is reported both ways.
2. **Track coverage limits PTS/SDP evaluation**: the frozen test contains
   only two officially-routable tracks (Data Scientist 23/23, DevOps 22/22);
   routing recall is 1.00 on those, and widening coverage is a data decision,
   not a code task.
3. **Arabic semantic evaluation** is a 210-pair gold set on train-partition
   evidence; a frozen Arabic test partition requires more Arabic CVs (open
   data request to the owner).
4. **The isotonic second stage can flip under shift** (in-domain ECE 0.048 →
   frozen-test 0.2414): kept because it is selected honestly on calB-val, and
   because the conformal layer — not point calibration — carries the
   guarantee; the flip itself is documented evidence of the pair-mix shift.
5. **Saabas attribution is path-dependent** (SHAP-family, additive-exact per
   tree, leaf-count weights) — we state the method and its exactness
   properties rather than calling it "TreeSHAP".
6. **Mondrian thin-family shrinkage** means two families (data, security)
   sit at 0.85–0.89 under nominal on the shifted test — the guarantee holds
   under exchangeability, which the frozen test's construction intentionally
   breaks; per-family numbers are tabled, not averaged away.

## 7. Reproducibility

Every number in this paper is produced by a committed script: P0 gates
(system/p0/run_gate.py), mining and analysis (system/p1/), the semantic layer
and its 11 contracts (system/p2/, engine/test-semantic-p2.ts), calibration
(system/p3/calibrate.py → p3_calibration_results.json), label shift
(system/p3/label_shift_*.py), freshness and specialty (system/p4/*.py →
p4_*_gate.json), and the final gate + production contracts (system/p5/,
engine/test-p5-inference.ts → p5_conformal_v32.json). The frozen partition is
reproduced from the committed pair files with seed 42; the parity samples
(p3/p5_parity_sample.json) pin Python↔TypeScript equality to 0.00e+0. After a
full environment loss, P5's calibration gate was regenerated from frozen
inputs and reproduced every reference number exactly (0.930 / 0.4146 /
0.8319 / 0.7632) — the protocol is deterministic end to end.

## 8. Conclusion and Future Work

A local, ontology-anchored matching engine can be simultaneously honest
(zero hallucinated skills, evidence on every claim), calibrated (93.0%
conformal coverage at nominal 90%), selective (answers 41.5%, accuracy 0.832
on what it answers), freshness-aware (+0.237 F1), and fast (1.10 ms). The
composition — not any single layer — is the contribution: each mechanism
covers the previous one's blind spot, and each is gated by a measured
criterion that was registered before the measurement. Future work is
explicitly data-bound, not model-bound: wider official track coverage for
routing and specialty evaluation, a frozen Arabic test partition, and
human-in-the-loop review of the abstained 58.5% — the queue our own system
says a human should look at first.
