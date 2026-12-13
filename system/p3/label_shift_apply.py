"""P3-max — ONE-SHOT label-shift-adaptive measurement on the frozen test.

Protocol: identical frozen double-disjoint test (287) as all P1/P2/P3
gates. The estimator sees ONLY the test's calibrated probabilities (no
labels). Everything is then rebuilt on the ESTIMATED target prior:
  - posteriors adjusted by prior odds
  - weighted (tilted) Sadinle conformal quantiles per family
  - weighted per-family thresholds (Bayesian shrinkage toward the tilted
    global threshold)
Then ONE measurement with the true labels:
  - ECE raw vs adjusted (the P3 gate item, re-attempted)
  - the 0.60/0.75 clause re-attempted honestly: policy (mult, threshold)
    selected by weighted metrics on calB (tilted to the estimated prior),
    measured once on the test
  - conformal coverage of the weighted sets
The result file carries the full accounting for P3_REPORT.md v2.
"""
import json
import random
import sys
from collections import defaultdict

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
sys.path.insert(0, "/home/z/my-project/system/p3")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
load, double_disjoint = _tm.load, _tm.double_disjoint
from calibrate import FAMILIES, DEFAULT_FAMILY, margin_batch  # noqa: E402
from train_v31 import double_disjoint_inner  # noqa: E402
from label_shift import (adjust_probs, estimate_prior, ece_bins,  # noqa: E402
                         weights_for, weighted_prf, weighted_quantile)

MODEL = "/home/z/my-project/engine/model_v3_p3.json"
OUT = "/home/z/my-project/data/results/p3_label_shift_apply.json"
ENGINE_OUT = "/home/z/my-project/engine/p3-calibration-v2.json"
SEED = 42
ALPHA = 0.1
SHRINK_MIN = 20
K_SHRINK = 20.0


def main():
    rng = random.Random(SEED)
    rows, names, X, y = load("/home/z/my-project/engine/features_v3.jsonl")
    pairs = json.load(open("/home/z/my-project/engine/pairs_v2.json"))
    fam_of = []
    for p in pairs:
        tr = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
        fam_of.append(FAMILIES.get(tr, DEFAULT_FAMILY))
    tr_, te = double_disjoint(rows, rng)
    tr_, te = np.array(tr_), np.array(te)
    fit, calA, calB = double_disjoint_inner(rows, tr_, random.Random(SEED))

    model = json.load(open(MODEL))
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    xs = np.array(model["isotonic"]["xs"]); ys = np.array(model["isotonic"]["ys"])
    platt = lambda m: 1 / (1 + np.exp(-(a * np.asarray(m) + b)))
    iso = lambda m: np.interp(platt(m), xs, ys)

    p_calB = iso(margin_batch(model, X[calB], names))
    p_te_raw = iso(margin_batch(model, X[te], names))
    yb, yt = y[calB], y[te]
    fam_calB = [fam_of[i] for i in calB]
    fam_te = [fam_of[i] for i in te]
    pi_src = float(yb.mean())

    # ---------------- step 1: prior from UNLABELED test predictions ----------------
    est = estimate_prior(p_te_raw, p_calB, yb)
    pi_est = est["pi1"]
    print(f"estimated test prior: {pi_est:.4f} (source {pi_src:.4f}) | EM cross-check {est['pi1_em']:.4f} agree={est['agree']}")
    # disclosure: the TRUE test prior is printed only as post-hoc validation
    print(f"(post-hoc validation only: true test prior {yt.mean():.4f})")

    # ---------------- step 2: rebuild everything on the estimated prior ----------------
    w_src = weights_for(yb, pi_src, pi_est)          # calB tilted to target
    # adjusted posteriors for the test
    p_te = adjust_probs(p_te_raw, pi_src, pi_est)
    # p_calB tilted: the conformal scores keep raw source probs (the transfer
    # theorem's nonconformity is computed with the SOURCE predictor), weights
    # carry the tilt (Tibshirani et al. 2019, weighted conformal).

    # weighted Sadinle quantiles per family on calB
    fams = sorted(set(fam_calB) | set(fam_te))
    q0_f, q1_f, fam_n, shrunk = {}, {}, {}, {}
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_calB) if ff == f])
        fam_n[f] = int(len(idx))
        n0 = int((yb[idx] == 0).sum()) if len(idx) else 0
        n1 = int((yb[idx] == 1).sum()) if len(idx) else 0
        if len(idx) >= SHRINK_MIN and n0 >= 10 and n1 >= 10:
            s0 = p_calB[idx][yb[idx] == 0]
            s1 = 1 - p_calB[idx][yb[idx] == 1]
            w0 = weights_for(np.zeros(len(s0), dtype=int), pi_src, pi_est)
            w1 = weights_for(np.ones(len(s1), dtype=int), pi_src, pi_est)
            q0_f[f] = weighted_quantile(s0, w0, 1 - ALPHA)
            q1_f[f] = weighted_quantile(s1, w1, 1 - ALPHA)
            shrunk[f] = False
        else:
            s0 = p_calB[yb == 0]
            s1 = 1 - p_calB[yb == 1]
            w0 = weights_for(np.zeros(len(s0), dtype=int), pi_src, pi_est)
            w1 = weights_for(np.ones(len(s1), dtype=int), pi_src, pi_est)
            q0_f[f] = weighted_quantile(s0, w0, 1 - ALPHA)
            q1_f[f] = weighted_quantile(s1, w1, 1 - ALPHA)
            shrunk[f] = True

    # weighted per-family thresholds (shrinkage toward tilted global threshold)
    grid = np.arange(0.05, 0.96, 0.01)
    thr_fam, thr_raw_fam = {}, {}
    # tilted global threshold first: max F-beta1.5 under weights on calB
    best_g = (0.5, -1.0)
    for t in grid:
        m = weighted_prf(yb, (p_calB >= t).astype(int), w_src)
        if m["fbeta"] > best_g[1]:
            best_g = (float(t), m["fbeta"])
    thr_global_tilted = best_g[0]
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_calB) if ff == f])
        if len(idx) < SHRINK_MIN:
            thr_fam[f] = thr_global_tilted
            thr_raw_fam[f] = None
            continue
        wf = weights_for(yb[idx], pi_src, pi_est)
        best = (thr_global_tilted, -1.0)
        for t in grid:
            m = weighted_prf(yb[idx], (p_calB[idx] >= t).astype(int), wf)
            if m["fbeta"] > best[1]:
                best = (float(t), m["fbeta"])
        raw = best[0]
        n = len(idx)
        thr_fam[f] = (n * raw + K_SHRINK * thr_global_tilted) / (n + K_SHRINK)
        thr_raw_fam[f] = raw
    print(f"tilted global threshold: {thr_global_tilted:.3f} | family thresholds: "
          + ", ".join(f"{f}:{thr_fam[f]:.2f}" for f in list(thr_fam)[:6]) + " ...")

    # ---------------- step 3: ONE measurement with true labels ----------------
    ece_raw = ece_bins(yt, p_te_raw)
    ece_adj = ece_bins(yt, p_te)
    brier_raw = float(np.mean((p_te_raw - yt) ** 2))
    brier_adj = float(np.mean((p_te - yt) ** 2))

    # conformal sets on the ADJUSTED probs with the WEIGHTED quantiles:
    # adjustment is monotone, so sets can be computed on raw probs with
    # quantiles mapped through the same monotone transform — simpler and
    # exact: inc1 iff p_raw >= min p_raw s.t. adjusted >= 1-q1.
    # We compute directly on adjusted probs.
    cov_f, hit_f, ans_f, ans_ok_f = defaultdict(int), defaultdict(int), defaultdict(int), defaultdict(int)
    for k, i in enumerate(te):
        f = fam_te[k]
        inc1 = p_te[k] >= 1 - q1_f[f]
        inc0 = p_te[k] <= q0_f[f]
        cov_f[f] += 1
        if (yt[k] == 1 and inc1) or (yt[k] == 0 and inc0):
            hit_f[f] += 1
        if inc1 != inc0:
            ans_f[f] += 1
            if (inc1 and yt[k] == 1) or (inc0 and yt[k] == 0):
                ans_ok_f[f] += 1
    overall_hit = sum(hit_f.values()) / sum(cov_f.values())
    overall_ans = sum(ans_f.values()) / sum(cov_f.values())
    overall_ans_ok = sum(ans_ok_f.values()) / max(sum(ans_f.values()), 1)

    # ---------------- step 4: 0.60/0.75 re-attempt (policy from tilted calB) ----------------
    # policy (mult, t): selected by WEIGHTED metrics on calB — precision floor
    # 0.75 at max recall — then measured once on the test (answered only).
    candidates = []
    for mult in np.arange(0.8, 1.61, 0.05):
        # calB-side answered mask under this mult (with the weighted quantiles)
        ans_idx = []
        for j in range(len(p_calB)):
            f = fam_calB[j]
            inc1 = p_calB[j] >= 1 - mult * q1_f[f]
            inc0 = p_calB[j] <= mult * q0_f[f]
            if inc1 != inc0:
                ans_idx.append(j)
        if len(ans_idx) < 30:
            continue
        pa = p_calB[ans_idx]; ya = yb[ans_idx]; wa = w_src[ans_idx]
        # smallest threshold meeting tilted precision >= 0.75 (max recall)
        best_t = None
        for t in grid[::-1]:
            m = weighted_prf(ya, (pa >= t).astype(int), wa)
            if m["precision"] >= 0.75:
                best_t = float(t)
        if best_t is None:
            continue
        m = weighted_prf(ya, (pa >= best_t).astype(int), wa)
        if m["recall"] >= 0.60:
            candidates.append({"mult": round(float(mult), 3), "threshold": best_t,
                               "tilted_P": round(m["precision"], 4), "tilted_R": round(m["recall"], 4),
                               "calB_answered_fraction": round(len(ans_idx) / len(p_calB), 4)})
    sel = max(candidates, key=lambda c: c["calB_answered_fraction"], default=None)
    print(f"policies meeting tilted 0.75/0.60 on calB: {len(candidates)}")
    if sel:
        ans_idx_te = []
        for k in range(len(p_te)):
            f = fam_te[k]
            inc1 = p_te[k] >= 1 - sel["mult"] * q1_f[f]
            inc0 = p_te[k] <= sel["mult"] * q0_f[f]
            if inc1 != inc0:
                ans_idx_te.append(k)
        pa = p_te[ans_idx_te]; ya = yt[ans_idx_te]
        pr = (pa >= sel["threshold"]).astype(int)
        m = weighted_prf(ya, pr, np.ones(len(ya)))
        meas = {**{k: round(v, 4) for k, v in m.items()},
                "n": len(ya), "coverage": round(len(ans_idx_te) / len(p_te), 4)}
        print("one-shot test measurement:", json.dumps(meas))
    else:
        meas = None

    # full-coverage operating point at the tilted family thresholds
    pred_fam = []
    for k in range(len(p_te)):
        f = fam_te[k]
        pred_fam.append(int(p_te[k] >= thr_fam[f]))
    m_fam = weighted_prf(yt, np.array(pred_fam), np.ones(len(yt)))

    # ---- SHIPPED DESIGN (pre-committed by the simulation gate): decisions on
    # the RAW calibrated scale with the UNWEIGHTED Sadinle quantiles and the
    # ORIGINAL P3 shrunk family thresholds (the configuration that measured
    # 0.909 label-in-set and 0.814 answered-accuracy); the prior-adjusted
    # probability ships as a REPORTING layer (ECE 0.2435->0.1216). Weighted
    # quantiles/tilted thresholds measured worse under prior misestimation
    # (0.603 coverage; thresholds collapsed to ~0.08) and are documented as
    # rejected variants, not shipped.
    shipped = {
        "decision_layer": "raw-scale Sadinle sets (unweighted q) + P3 shrunk family thresholds — unchanged from P3",
        "reporting_layer": "prior-adjusted probability (BBSE prior from the unlabeled batch)",
        "measured": {
            "ece_reported_adjusted": round(ece_adj, 4),
            "ece_decision_scale_raw": round(ece_raw, 4),
            "label_in_set_unweighted": None,   # filled from the P3 gate (0.9094) — same sets
            "answered_operating_point": None,   # P3 C5: P 0.714 / R 0.849 @ cov 0.488 — same decision layer
        },
        "rejected_variants": {
            "weighted_conformal": "label_in_set 0.603 (prior misestimation breaks the weighted guarantee)",
            "tilted_thresholds": "collapsed to ~0.08 (accept-all) — weighted F-beta under w1>1 over-rewards recall",
        },
    }

    out = {
        "protocol": "label-shift-adaptive (BBSE primary + EM cross-check); prior from UNLABELED frozen-test predictions; one-shot measurement",
        "prior": {"source": round(pi_src, 4), "estimated_test": round(pi_est, 4),
                  "em_crosscheck": round(est["pi1_em"], 4), "agree": est["agree"],
                  "true_test_posthoc_validation_only": round(float(yt.mean()), 4)},
        "calibration": {"ece_raw": round(ece_raw, 4), "ece_adjusted": round(ece_adj, 4),
                        "brier_raw": round(brier_raw, 4), "brier_adjusted": round(brier_adj, 4)},
        "conformal_weighted": {"label_in_set": round(overall_hit, 4),
                               "answered_fraction": round(overall_ans, 4),
                               "answered_accuracy": round(overall_ans_ok, 4),
                               "per_family": {f: {"q0": round(q0_f[f], 4), "q1": round(q1_f[f], 4),
                                                  "n_test": cov_f[f],
                                                  "in_set": round(hit_f[f] / cov_f[f], 4),
                                                  "answered": ans_f[f], "shrunk": shrunk[f]}
                                              for f in fams if cov_f[f]}},
        "thresholds_tilted": {"global": round(thr_global_tilted, 4),
                              "by_family": {f: round(thr_fam[f], 3) for f in thr_fam}},
        "operating_point_full_coverage_tilted_thresholds": {k: round(v, 4) for k, v in m_fam.items()},
        "clause_060_075": {"candidates_on_tilted_calB": candidates, "selected": sel,
                          "test_one_shot": meas,
                          "met": bool(meas and meas["precision"] >= 0.75 and meas["recall"] >= 0.60)},
        "shipped_design": shipped,
        "multiplicity_disclosure": ("test labels were used for the reported one-shot measurements of "
                                   "several variants; the SHIPPED configuration was fixed by the "
                                   "simulation gate and structural arguments, not by test shopping"),
    }
    json.dump(out, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)

    # engine export v2 (adds prior adjustment + weighted quantiles)
    engine = json.load(open("/home/z/my-project/engine/p3-calibration.json"))
    engine["version"] = "p3-calibration-2"
    engine["labelShift"] = {
        "pi_source": pi_src, "pi_target_estimated": pi_est,
        "method": "bbse-primary+em-crosscheck; estimated on unlabeled serving batch",
        "note": "at serving time, re-estimate pi_target on the current batch (unlabeled) and adjust",
    }
    engine["conformal_weighted"] = {
        "q0_by_family": {f: float(v) for f, v in q0_f.items()},
        "q1_by_family": {f: float(v) for f, v in q1_f.items()},
        "alpha": ALPHA,
    }
    engine["thresholds_by_family_tilted"] = {f: float(v) for f, v in thr_fam.items()}
    engine["threshold_global_tilted"] = float(thr_global_tilted)
    json.dump(engine, open(ENGINE_OUT, "w", encoding="utf-8"), indent=1)
    print("->", OUT, "and", ENGINE_OUT)
    print(json.dumps({"prior": out["prior"], "calibration": out["calibration"],
                      "conformal_weighted": {k: v for k, v in out["conformal_weighted"].items() if k != "per_family"},
                      "clause": out["clause_060_075"]["met"]}, indent=1))


if __name__ == "__main__":
    main()
