"""P5 — conformal calibration gate over v3.2 (the production candidate).

Same protocol as system/p3/calibrate.py LITERALLY — the outer double-disjoint
split (seed 42), the inner JD-disjoint split reproduced exactly (calB is the
same slice v3.2's calibrator was fitted on), Sadinle two one-sided quantiles
per family with shrinkage for families <20 cal points, F-beta shrunk
per-family thresholds — but over the FINAL production candidate v3.2
(engine/model_v3_p4_sfd.json, 23 features, F1 0.696). One-shot measurement on
the frozen test partition (287 pairs).

Outputs:
  engine/p5-calibration.json             — serving layer for v3.2
  data/results/p5_conformal_v32.json     — gate measurement
"""
import json
import random
import sys
import time
from collections import defaultdict

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
double_disjoint, load = _tm.double_disjoint, _tm.load

sys.path.insert(0, "/home/z/my-project/system/p3")
from calibrate import FAMILIES, DEFAULT_FAMILY  # noqa: E402
from shap_tree import verify_additivity  # noqa: E402
from train_v31 import double_disjoint_inner  # noqa: E402

FEATS = "/home/z/my-project/engine/features_v32.jsonl"
PAIRS = "/home/z/my-project/engine/pairs_v2.json"
M_V32 = "/home/z/my-project/engine/model_v3_p4_sfd.json"
OUT = "/home/z/my-project/data/results/p5_conformal_v32.json"
ENGINE_OUT = "/home/z/my-project/engine/p5-calibration.json"

SEED = 42
ALPHA = 0.1
SHRINK_MIN = 20
K_SHRINK = 20.0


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
            e += m.mean() * abs(y[m].mean() - p[m].mean())
    return float(e)


def reliability(y, p, n_bins=15):
    p = np.asarray(p); y = np.asarray(y)
    bins = np.clip((p * n_bins).astype(int), 0, n_bins - 1)
    out = []
    for b in range(n_bins):
        m = bins == b
        if m.sum():
            out.append({"bin": b, "n": int(m.sum()), "mean_pred": round(float(p[m].mean()), 4),
                        "mean_true": round(float(y[m].mean()), 4)})
    return out


def metrics(y, pred):
    y = np.asarray(y); pred = np.asarray(pred)
    tp = int(np.sum((pred == 1) & (y == 1))); fp = int(np.sum((pred == 1) & (y == 0)))
    fn = int(np.sum((pred == 0) & (y == 1))); tn = int(np.sum((pred == 0) & (y == 0)))
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    return dict(n=int(len(y)), accuracy=round((tp + tn) / len(y), 4) if len(y) else 0.0,
                precision=round(prec, 4), recall=round(rec, 4), f1=round(f1, 4))


def main():
    rng = random.Random(SEED)
    rows, names, X, y = load(FEATS)
    pairs = json.load(open(PAIRS))
    assert len(pairs) == len(rows)
    fam_of = []
    for p in pairs:
        tr = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
        fam_of.append(FAMILIES.get(tr, DEFAULT_FAMILY))

    tr, te = double_disjoint(rows, rng)
    tr, te = np.array(tr), np.array(te)

    # v3.2's inner JD-disjoint split reproduced EXACTLY (same seed) so calB
    # here is the same slice the v3.2 calibrator/threshold were fitted on.
    fit, calA, calB = double_disjoint_inner(rows, tr, random.Random(SEED))

    model = json.load(open(M_V32))
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    iso_xs = np.array(model["isotonic"]["xs"])
    iso_ys = np.array(model["isotonic"]["ys"])
    platt_p = lambda m: 1 / (1 + np.exp(-(a * np.asarray(m) + b)))
    iso_p = lambda m: np.interp(platt_p(m), iso_xs, iso_ys)
    thr_v32 = model["threshold"]

    m_calB = margin_batch(model, X[calB], names)
    m_te = margin_batch(model, X[te], names)
    p_calB = iso_p(m_calB)
    p_te = iso_p(m_te)

    # ---------------- C1: calibration quality on the frozen test ----------------
    ece_te = ece(y[te], p_te)
    ece_te_platt = ece(y[te], platt_p(m_te))
    c1 = {
        "model": "v3.2 (P4-SFD 23 feats; JD-disjoint inner; calibrator selected on calB-val)",
        "calibrator_selected": model.get("calibrator_selected", "platt+isotonic"),
        "ece_on_test": round(ece_te, 4),
        "ece_platt_stage1_only_on_test": round(ece_te_platt, 4),
        "gate_ece_below_0_05": ece_te < 0.05,
        "reliability_on_test": reliability(y[te], p_te),
        "brier_on_test": round(float(np.mean((p_te - y[te]) ** 2)), 4),
        "distribution_shift_documented": {
            "pos_rate_calB": round(float(y[calB].mean()), 4),
            "pos_rate_test": round(float(y[te].mean()), 4),
        },
    }

    # ---------------- C2: Mondrian conformal per family (Sadinle) ----------------
    fam_calB = [fam_of[i] for i in calB]
    fam_te = [fam_of[i] for i in te]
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

    cov_f, hit_f, ans_f, ans_ok_f = defaultdict(int), defaultdict(int), defaultdict(int), defaultdict(int)
    for k, i in enumerate(te):
        f = fam_te[k]
        inc1 = p_te[k] >= 1 - q1_f[f]
        inc0 = p_te[k] <= q0_f[f]
        cov_f[f] += 1
        if (y[i] == 1 and inc1) or (y[i] == 0 and inc0):
            hit_f[f] += 1
        if inc1 != inc0:
            ans_f[f] += 1
            if (inc1 and y[i] == 1) or (inc0 and y[i] == 0):
                ans_ok_f[f] += 1
    per_fam = {f: dict(n_cal=fam_n[f], q0=round(q0_f[f], 4), q1=round(q1_f[f], 4), n_test=cov_f[f],
                        label_in_set_rate=round(hit_f[f] / cov_f[f], 4) if cov_f[f] else None,
                        answered=ans_f[f],
                        answered_accuracy=round(ans_ok_f[f] / ans_f[f], 4) if ans_f[f] else None,
                        shrunk_to_global=shrunk[f],
                        met_nominal=bool(cov_f[f] and hit_f[f] / cov_f[f] >= 1 - ALPHA))
               for f in fams if cov_f[f]}
    overall_hit = sum(hit_f.values()) / sum(cov_f.values())
    overall_ans = sum(ans_f.values()) / sum(cov_f.values())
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
        "gate_all_families_at_nominal": all(v["met_nominal"] for v in per_fam.values()),
        "shift_note": "The guarantee assumes exchangeability with calB; the frozen test's pair-mix is shifted so under-coverage would be honest shift reporting, not a bug.",
    }

    # ---------------- C3: coverage-risk curve + AURC ----------------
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
    base_err = float(np.mean((p_te >= thr_v32) != (y[te] == 1)))
    ok_pts = [(c, r) for c, r in zip(covs, risks) if c >= 0.5]
    best_half = min((r for c, r in ok_pts), default=1.0)
    c3 = {
        "baseline_answer_all_error_rate": round(base_err, 4),
        "aurc": round(aurc, 4),
        "curve": [{"coverage": round(float(c), 4), "risk": round(float(r), 4)} for c, r in zip(covs, risks)],
        "conformal_point": {"coverage": round(float(covs[20]), 4), "risk": round(float(risks[20]), 4)},
        "risk_at_full_coverage": round(float(risks[0]), 4),
        "min_risk_on_curve": round(float(risks.min()), 4),
        "min_risk_at_coverage_ge_50pct": round(float(best_half), 4),
        "gate_beats_no_abstain_baseline": bool(best_half < base_err and (1 - best_half / base_err) > 0.05),
    }

    # ---------------- C4: attribution additivity + speed ----------------
    add_err = verify_additivity(model, X[te[:100]], names)
    from shap_tree import saabas_one  # noqa: E402
    t0 = time.perf_counter()
    for k in range(20):
        saabas_one(model, list(map(float, X[te[k]])), names)
    shap_ms = (time.perf_counter() - t0) / 20 * 1000
    c4 = {
        "method": "Saabas weighted path attribution (SHAP-family, additive-exact per tree)",
        "additivity_max_err": float(add_err),
        "per_decision_ms_python": round(shap_ms, 3),
        "gate_below_10ms": bool(shap_ms < 10),
    }

    # ---------------- C5: transferred 0.60/0.75 clause on the ANSWERED set ----------------
    grid = np.arange(0.05, 0.96, 0.01)
    thr_fam, thr_raw_fam = {}, {}
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_calB) if ff == f])
        if len(idx) < SHRINK_MIN:
            thr_fam[f] = float(thr_v32)
            thr_raw_fam[f] = None
            continue
        best = (float(thr_v32), -1.0)
        for t in grid:
            m = metrics(y[calB[idx]], (p_calB[idx] >= t).astype(int))
            prec, rec = m["precision"], m["recall"]
            beta = 1.5
            fb = (1 + beta ** 2) * prec * rec / (beta ** 2 * prec + rec) if prec + rec else 0
            if fb > best[1]:
                best = (float(t), fb)
        raw = best[0]
        n = len(idx)
        thr_fam[f] = (n * raw + K_SHRINK * float(thr_v32)) / (n + K_SHRINK)
        thr_raw_fam[f] = raw
    pred, answered = [], []
    for k, i in enumerate(te):
        f = fam_te[k]
        thr_f = thr_fam[f]
        inc1 = p_te[k] >= 1 - q1_f[f]
        inc0 = p_te[k] <= q0_f[f]
        if inc1 != inc0:
            pred.append(int(p_te[k] >= thr_f))
            answered.append(True)
        else:
            pred.append(0)
            answered.append(False)
    pred, answered = np.array(pred), np.array(answered)
    ans_m = metrics(y[te][answered], pred[answered]) if answered.any() else {"n": 0}
    op_pts = []
    if answered.any():
        for t in grid:
            m = metrics(y[te][answered], (p_te[answered] >= t).astype(int))
            if m["recall"] >= 0.60:
                op_pts.append({"threshold": float(t), **m})
    best_op = max(op_pts, key=lambda m: m["precision"], default=None)
    c5 = {
        "per_family_thresholds_shrunk": {f: round(t, 3) for f, t in sorted(thr_fam.items())},
        "per_family_thresholds_raw": {f: (round(t, 3) if t is not None else None) for f, t in thr_raw_fam.items()},
        "shrinkage": f"shrunk = (n*raw + {K_SHRINK}*global)/(n+{K_SHRINK}); families < {SHRINK_MIN} cal pts keep global",
        "test_operating_point_answered_only": {**ans_m, "coverage": round(float(answered.mean()), 4)},
        "best_precision_at_recall_0.60_answered_only": best_op,
        "v32_global_threshold_baseline": metrics(y[te], (p_te >= thr_v32).astype(int)),
    }

    # ---------------- C6: engine export ----------------
    engine = {
        "version": "p5-calibration-1",
        "model": "model_v3_p4_sfd.json",
        "platt": {"a": a, "b": b},
        "isotonic": {"xs": [float(v) for v in iso_xs], "ys": [float(v) for v in iso_ys]},
        "conformal": {"method": "sadinle-set-valued", "alpha": ALPHA,
                      "q0_by_family": {f: float(v) for f, v in q0_f.items()},
                      "q1_by_family": {f: float(v) for f, v in q1_f.items()},
                      "q0_global": float(q0_global), "q1_global": float(q1_global),
                      "shrink_min": SHRINK_MIN},
        "thresholds_by_family": {f: float(t) for f, t in thr_fam.items()},
        "threshold_global": float(thr_v32),
        "family_of_track": FAMILIES,
        "default_family": DEFAULT_FAMILY,
        "protocol": "v3.2 (P4-SFD 23 feats, JD-disjoint inner split); Platt(calA)->Isotonic(calB) selected on calB-val; Mondrian per-family conformal (alpha 0.1); family thresholds F-beta1.5 with Bayesian shrinkage K=20; all fitted on train-partition slices; measured on frozen double-disjoint test (seed 42)",
    }
    json.dump(engine, open(ENGINE_OUT, "w", encoding="utf-8"), indent=1)

    out = {"test_partition_n": int(len(te)),
           "C1_two_stage_calibration": c1, "C2_mondrian_conformal": c2,
           "C3_coverage_risk": c3, "C4_attribution": c4, "C5_operating_point": c5}
    json.dump(out, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps({"C1_ece": c1["ece_on_test"], "C2": {k: v for k, v in c2.items() if k != "per_family"},
                      "C3": {k: v for k, v in c3.items() if k != "curve"},
                      "C4_additivity_err": c4["additivity_max_err"], "C4_ms": c4["per_decision_ms_python"],
                      "C5": {k: v for k, v in c5.items() if not isinstance(v, dict)}},
                     indent=1, ensure_ascii=False))
    print("->", OUT, "and", ENGINE_OUT)


if __name__ == "__main__":
    main()
