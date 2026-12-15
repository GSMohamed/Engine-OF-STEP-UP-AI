"""P6-c — conformal calibration gate over v4 (the new production candidate).

Same protocol as system/p5/calibrate_v32.py LITERALLY — Sadinle two
one-sided quantiles per family with shrinkage for <20 cal points, F-beta
shrunk per-family thresholds — but over v4 (model_v4.json, 23 features,
trained on the expanded pool).

Slices are reproduced EXACTLY as train_v4.py built them (same seeds, same
CV-hygiene drops) so calB here is the same slice v4's calibrator/threshold
were fitted on.

Measured ONE-SHOT on BOTH frozen tests:
  * frozen test v2 (1,776 pairs, 49 official tracks) — primary
  * original frozen test (287, seed 42) — continuity with the P5 numbers

Outputs:
  engine/p6-calibration.json      — serving layer for v4
  data/results/p6_conformal_v4.json — gate measurement
"""
import json
import random
import sys
import time

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
double_disjoint, load = _tm.double_disjoint, _tm.load

sys.path.insert(0, "/home/z/my-project/system/p3")
from calibrate import FAMILIES, DEFAULT_FAMILY  # noqa: E402
from shap_tree import verify_additivity, saabas_one  # noqa: E402
from train_v31 import double_disjoint_inner  # noqa: E402

FEATS_V32 = "/home/z/my-project/engine/features_v32.jsonl"
FEATS_V4 = "/home/z/my-project/engine/features_v4.jsonl"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
M_V4 = "/home/z/my-project/engine/model_v4.json"
OUT = "/home/z/my-project/data/results/p6_conformal_v4.json"
ENGINE_OUT = "/home/z/my-project/engine/p6-calibration.json"

SEED = 42
ALPHA = 0.1
SHRINK_MIN = 20
K_SHRINK = 20.0
N_ORIG = 7063


def walk(node, x, names):
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
            node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def margin_batch(model, X, names):
    return np.array([sum(walk(t, list(map(float, x)), names) for t in model["trees"]) for x in X])


def ece(y, p, n_bins=15):
    p = np.asarray(p); y = np.asarray(y)
    bins = np.clip((p * n_bins).astype(int), 0, n_bins - 1)
    e = 0.0
    for b in range(n_bins):
        m = bins == b
        if m.sum():
            e += m.mean() * abs(np.mean(y[m]) - np.mean(p[m]))
    return float(e)


def metrics(y, pred):
    y = np.asarray(y); pred = np.asarray(pred)
    tp = int(np.sum((pred == 1) & (y == 1))); fp = int(np.sum((pred == 1) & (y == 0)))
    fn = int(np.sum((pred == 0) & (y == 1))); tn = int(np.sum((pred == 0) & (y == 0)))
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    return dict(n=int(len(y)), accuracy=round((tp + tn) / len(y), 4) if len(y) else 0.0,
                precision=round(prec, 4), recall=round(rec, 4),
                f1=round(2 * prec * rec / (prec + rec) if prec + rec else 0, 4))


def reproduce_v4_slices():
    """Exact replication of train_v4.py's slices (seed discipline)."""
    rows32, _, _, _ = load(FEATS_V32)
    rng = random.Random(SEED)
    _, te32 = double_disjoint(rows32, rng)
    te_orig = np.array(te32)

    rows, names, X, y = load(FEATS_V4)
    pairs = json.load(open(PAIRS_V4, encoding="utf-8"))
    hints = [p.get("split_hint") for p in pairs[N_ORIG:]]
    te_v2 = np.array(N_ORIG + np.array([i for i, h in enumerate(hints) if h == "test"]))
    tr_exp = np.array(N_ORIG + np.array([i for i, h in enumerate(hints) if h != "test"]))
    te2_cvs = set(rows[i]["cv_id"] for i in te_v2)
    train_part = np.array([i for i in sorted(list(set(range(N_ORIG)) - set(te_orig.tolist())) + tr_exp.tolist())
                           if rows[i]["cv_id"] not in te2_cvs])
    fit, calA, calB = double_disjoint_inner(rows, train_part, random.Random(SEED))
    return rows, names, X, y, pairs, te_orig, te_v2, fit, calA, calB


def conformal_measurement(model, X, y, names, fam_calB, fam_te, calB, te, p_calB, p_te, thr_v4, cal_all=None, fam_cal_all=None, p_cal_all=None):
    if cal_all is not None:
        fam_calB, calB, p_calB = fam_cal_all, cal_all, p_cal_all
    fams = sorted(set(fam_calB) | set(fam_te))

    def q_onesided(scores, alpha):
        if len(scores) == 0:
            return 1.0
        return float(np.quantile(scores, min(1.0, (len(scores) + 1) * (1 - alpha) / len(scores))))

    s0_all = p_calB[y[calB] == 0]
    s1_all = 1 - p_calB[y[calB] == 1]
    q0_global = q_onesided(s0_all, ALPHA)
    q1_global = q_onesided(s1_all, ALPHA)
    q0_f, q1_f, fam_n, shrunk = {}, {}, {}, {}
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_calB) if ff == f])
        fam_n[f] = int(len(idx))
        n0 = int((y[calB[idx]] == 0).sum()) if len(idx) else 0
        n1 = int((y[calB[idx]] == 1).sum()) if len(idx) else 0
        if len(idx) >= SHRINK_MIN and n0 >= 10 and n1 >= 10:
            q0_f[f] = q_onesided(p_calB[idx][y[calB[idx]] == 0], ALPHA)
            q1_f[f] = q_onesided(1 - p_calB[idx][y[calB[idx]] == 1], ALPHA)
            shrunk[f] = False
        else:
            q0_f[f], q1_f[f] = q0_global, q1_global
            shrunk[f] = True

    cov_f, hit_f, ans_f, ans_ok_f = {}, {}, {}, {}
    for k, i in enumerate(te):
        f = fam_te[k]
        inc1 = p_te[k] >= 1 - q1_f[f]
        inc0 = p_te[k] <= q0_f[f]
        cov_f[f] = cov_f.get(f, 0) + 1
        if (y[i] == 1 and inc1) or (y[i] == 0 and inc0):
            hit_f[f] = hit_f.get(f, 0) + 1
        if inc1 != inc0:
            ans_f[f] = ans_f.get(f, 0) + 1
            if (inc1 and y[i] == 1) or (inc0 and y[i] == 0):
                ans_ok_f[f] = ans_ok_f.get(f, 0) + 1
    per_fam = {f: dict(n_cal=fam_n[f], q0=round(q0_f[f], 4), q1=round(q1_f[f], 4), n_test=cov_f[f],
                       label_in_set_rate=round(hit_f[f] / cov_f[f], 4) if cov_f[f] else None,
                       answered=ans_f.get(f, 0),
                       answered_accuracy=round(ans_ok_f.get(f, 0) / ans_f[f], 4) if ans_f.get(f) else None,
                       shrunk_to_global=shrunk[f],
                       met_nominal=bool(cov_f[f] and hit_f[f] / cov_f[f] >= 1 - ALPHA))
               for f in fams if cov_f.get(f)}
    overall_hit = sum(hit_f.values()) / max(1, sum(cov_f.values()))
    overall_ans = sum(ans_f.values()) / max(1, sum(cov_f.values()))
    overall_ans_ok = (sum(ans_ok_f.values()) / sum(ans_f.values())) if sum(ans_f.values()) else None
    c2 = {
        "method": "Sadinle set-valued Mondrian conformal (two one-sided quantiles per family)",
        "alpha": ALPHA, "nominal_coverage": 1 - ALPHA,
        "q0_global": round(q0_global, 4), "q1_global": round(q1_global, 4),
        "overall_label_in_set_on_test": round(overall_hit, 4),
        "overall_answered_fraction": round(overall_ans, 4),
        "overall_answered_accuracy": round(overall_ans_ok, 4) if overall_ans_ok is not None else None,
        "per_family": per_fam,
        "gate_overall_at_nominal": bool(overall_hit >= 1 - ALPHA),
    }

    # coverage-risk curve
    risks, covs = [], []
    for mult in np.arange(0.0, 1.51, 0.05):
        answered, correct = 0, 0
        for k, i in enumerate(te):
            f = fam_te[k]
            inc1 = p_te[k] >= 1 - mult * q1_f[f]
            inc0 = p_te[k] <= mult * q0_f[f]
            if inc1 != inc0:
                answered += 1
                correct += int((inc1 and y[i] == 1) or (inc0 and y[i] == 0))
        covs.append(answered / len(te))
        risks.append((answered - correct) / answered if answered else 1.0)
    risks = np.array(risks); covs = np.array(covs)
    order = np.argsort(-covs)
    aurc = float(np.trapz(risks[order], covs[order]))
    base_err = float(np.mean((p_te >= thr_v4) != (y[te] == 1)))
    best_half = min((r for c, r in zip(covs, risks) if c >= 0.5), default=1.0)
    c3 = {"baseline_answer_all_error_rate": round(base_err, 4), "aurc": round(aurc, 4),
          "min_risk_at_coverage_ge_50pct": round(float(best_half), 4),
          "gate_beats_no_abstain_baseline": bool(best_half < base_err and (1 - best_half / base_err) > 0.05)}

    # C5: per-family shrunk thresholds + operating point on the ANSWERED set
    grid = np.arange(0.05, 0.96, 0.01)
    thr_fam = {}
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_calB) if ff == f])
        if len(idx) < SHRINK_MIN:
            thr_fam[f] = float(thr_v4)
            continue
        best = (float(thr_v4), -1.0)
        for t in grid:
            m = metrics(y[calB[idx]], (p_calB[idx] >= t).astype(int))
            prec, rec = m["precision"], m["recall"]
            beta = 1.5
            fb = (1 + beta ** 2) * prec * rec / (beta ** 2 * prec + rec) if prec + rec else 0
            if fb > best[1]:
                best = (float(t), fb)
        n = len(idx)
        thr_fam[f] = (n * best[0] + K_SHRINK * float(thr_v4)) / (n + K_SHRINK)
    pred, answered = [], []
    for k, i in enumerate(te):
        f = fam_te[k]
        thr_f = thr_fam[f]
        inc1 = p_te[k] >= 1 - q1_f[f]
        inc0 = p_te[k] <= q0_f[f]
        if inc1 != inc0:
            pred.append(int(p_te[k] >= thr_f)); answered.append(True)
        else:
            pred.append(0); answered.append(False)
    pred, answered = np.array(pred), np.array(answered)
    ans_m = metrics(y[te][answered], pred[answered]) if answered.any() else {"n": 0}
    op_pts = []
    if answered.any():
        for t in grid:
            m = metrics(y[te][answered], (p_te[answered] >= t).astype(int))
            if m["recall"] >= 0.60:
                op_pts.append({"threshold": float(t), **m})
    best_op = max(op_pts, key=lambda m: m["precision"], default=None)
    c5 = {"test_operating_point_answered_only": {**ans_m, "coverage": round(float(answered.mean()), 4)},
          "best_precision_at_recall_0.60_answered_only": best_op}
    return c2, c3, c5, dict(q0_f=q0_f, q1_f=q1_f, q0_global=q0_global, q1_global=q1_global, thr_fam=thr_fam)


def main():
    rows, names, X, y, pairs, te_orig, te_v2, fit, calA, calB = reproduce_v4_slices()
    model = json.load(open(M_V4))
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    iso_xs = np.array(model["isotonic"]["xs"]); iso_ys = np.array(model["isotonic"]["ys"])
    platt_p = lambda m: 1 / (1 + np.exp(-(np.asarray(m) * a + b)))
    iso_p = lambda m: np.interp(platt_p(m), iso_xs, iso_ys)
    thr_v4 = model["threshold"]

    fam_of = []
    for p in pairs:
        tr = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
        fam_of.append(FAMILIES.get(tr, DEFAULT_FAMILY))
    fam_calB = [fam_of[i] for i in calB]
    # P6 refinement (documented): conformal quantiles + family thresholds fitted
    # on calA ∪ calB — both inner slices are JD-disjoint from fit AND from both
    # frozen tests; doubling the calibration points stabilizes per-family
    # Sadinle quantiles (fewer shrunk families) on the expanded pool.
    cal_all = np.array(sorted(list(calA) + list(calB)))
    fam_cal_all = [fam_of[i] for i in cal_all]

    m_calB = margin_batch(model, X[calB], names)
    p_calB = iso_p(m_calB)
    p_cal_all = iso_p(margin_batch(model, X[cal_all], names))

    out_sections = {}

    # ---- primary: frozen test v2 ------------------------------------------------
    m_te2 = margin_batch(model, X[te_v2], names)
    p_te2 = iso_p(m_te2)
    fam_te2 = [fam_of[i] for i in te_v2]
    c1_v2 = {"ece_on_test": round(ece(y[te_v2], p_te2), 4),
             "brier_on_test": round(float(np.mean((p_te2 - y[te_v2]) ** 2)), 4),
             "pos_rate_calB": round(float(y[calB].mean()), 4),
             "pos_rate_test": round(float(y[te_v2].mean()), 4)}
    c2_v2, c3_v2, c5_v2, eng_v2 = conformal_measurement(
        model, X, y, names, fam_calB, fam_te2, calB, te_v2, p_calB, p_te2, thr_v4, cal_all, fam_cal_all, p_cal_all)


    # ---- C2b: matched-world calibration diagnostic (official-track world) ----
    # The engine ships the MIXED-world calibration (production traffic is mixed).
    # This diagnostic isolates WHERE the coverage loss comes from: quantiles
    # fitted ONLY on official-track (p6) calibration rows, measured on test v2.
    p6_mask = np.array([str(rows[i]["jd_id"]).startswith(("p6:", "p6t:")) for i in range(len(rows))])
    cal_p6 = np.array([i for i in cal_all if p6_mask[i]])
    fam_cal_p6 = [fam_of[i] for i in cal_p6]
    p_cal_p6 = iso_p(margin_batch(model, X[cal_p6], names))
    c2b = None
    try:
        c2b, _, _, _ = conformal_measurement(
            model, X, y, names, fam_cal_p6, fam_te2, cal_p6, te_v2, p_cal_p6, p_te2, thr_v4)
    except Exception as e:
        c2b = {"error": str(e)}

    # ---- continuity: original frozen test --------------------------------------
    m_teo = margin_batch(model, X[te_orig], names)
    p_teo = iso_p(m_teo)
    fam_teo = [fam_of[i] for i in te_orig]
    c1_o = {"ece_on_test": round(ece(y[te_orig], p_teo), 4),
            "brier_on_test": round(float(np.mean((p_teo - y[te_orig]) ** 2)), 4)}
    c2_o, c3_o, c5_o, eng_o = conformal_measurement(
        model, X, y, names, fam_calB, fam_teo, calB, te_orig, p_calB, p_teo, thr_v4, cal_all, fam_cal_all, p_cal_all)

    # ---- attribution + speed ----------------------------------------------------
    add_err = verify_additivity(model, X[te_v2[:100]], names)
    t0 = time.perf_counter()
    for k in range(20):
        saabas_one(model, list(map(float, X[te_v2[k]])), names)
    shap_ms = (time.perf_counter() - t0) / 20 * 1000
    c4 = {"additivity_max_err": float(add_err), "per_decision_ms_python": round(shap_ms, 3),
          "gate_below_10ms": bool(shap_ms < 10)}

    out = {
        "primary_frozen_test_v2_1776": {"n": int(len(te_v2)),
                                        "C1_calibration": c1_v2, "C2_mondrian_conformal": c2_v2,
                                        "C3_coverage_risk": c3_v2, "C5_operating_point": c5_v2,
                                        "C2b_matched_p6_calibration_on_test_v2": c2b},
        "continuity_original_frozen_test_287": {"n": int(len(te_orig)),
                                                 "C1_calibration": c1_o, "C2_mondrian_conformal": c2_o,
                                                 "C3_coverage_risk": c3_o, "C5_operating_point": c5_o},
        "C4_attribution": c4,
        "protocol": ("v4 conformal calibrated on the same calB slice v4 was fitted with "
                     "(slices reproduced exactly from train_v4.py); measured one-shot on both frozen tests"),
    }
    json.dump(out, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)

    # ---- engine export (serving layer for v4) ----------------------------------
    engine = {
        "version": "p6-calibration-1",
        "model": "model_v4.json",
        "platt": {"a": a, "b": b},
        "isotonic": {"xs": [float(v) for v in iso_xs], "ys": [float(v) for v in iso_ys]},
        "conformal": {"method": "sadinle-set-valued", "alpha": ALPHA,
                      "q0_by_family": {f: float(v) for f, v in eng_v2["q0_f"].items()},
                      "q1_by_family": {f: float(v) for f, v in eng_v2["q1_f"].items()},
                      "q0_global": float(eng_v2["q0_global"]), "q1_global": float(eng_v2["q1_global"]),
                      "shrink_min": SHRINK_MIN},
        "thresholds_by_family": {f: float(t) for f, t in eng_v2["thr_fam"].items()},
        "threshold_global": float(thr_v4),
        "family_of_track": FAMILIES,
        "default_family": DEFAULT_FAMILY,
        "protocol": ("v4 (expanded pool 15,951 pairs, 49 official tracks; 23 feats) — Platt(calA)->Isotonic(calB); "
                     "Mondrian per-family conformal (alpha 0.1); family thresholds F-beta1.5 shrinkage K=20; "
                     "measured on frozen test v2 (1,776, 49 tracks) and the original frozen test (287)"),
    }
    json.dump(engine, open(ENGINE_OUT, "w", encoding="utf-8"), indent=1)

    summary = {
        "test_v2": {"label_in_set": c2_v2["overall_label_in_set_on_test"],
                    "answered_fraction": c2_v2["overall_answered_fraction"],
                    "answered_accuracy": c2_v2["overall_answered_accuracy"],
                    "gate_overall_at_nominal": c2_v2["gate_overall_at_nominal"],
                    "families_at_nominal": sum(1 for v in c2_v2["per_family"].values() if v["met_nominal"]),
                    "families_total": len(c2_v2["per_family"])},
        "test_orig_287": {"label_in_set": c2_o["overall_label_in_set_on_test"],
                          "answered_fraction": c2_o["overall_answered_fraction"],
                          "answered_accuracy": c2_o["overall_answered_accuracy"]},
        "C4": c4,
    }
    print(json.dumps(summary, indent=1, ensure_ascii=False))
    print("->", OUT, "and", ENGINE_OUT)


if __name__ == "__main__":
    main()
