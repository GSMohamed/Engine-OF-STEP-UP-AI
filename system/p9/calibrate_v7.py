"""P7-c step 3 — conformal calibration over v5 with the DOCUMENT-NOVELTY
calibration slice (the fix for the P6-diagnosed undercoverage).

Protocol: literally calibrate_v4.py's Sadinle machinery (two one-sided
per-family quantiles with shrinkage, F-beta1.5 shrunk per-family thresholds)
over model_v5 (27 features), with ONE design change decided BEFORE any test
measurement:

  the calibration set = calA ∪ calB ∪ NOVELTY
  (novelty = 2,120 paraphrased-JD calibration-only rows; see
   build_cal_novelty.py — same labels, same CVs, genuinely new document texts
   never seen in fit and distinct from the frozen tests)

Measured ONE-SHOT on both frozen tests; the BASE (calA ∪ calB only) variant
is reported as an attribution diagnostic, NOT the shipped layer.

Outputs:
  engine/p7-calibration.json      — serving layer for v5
  data/results/p7_conformal_v5.json — gate measurement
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
load, double_disjoint = _tm.load, _tm.double_disjoint

sys.path.insert(0, "/home/z/my-project/system/p3")
from calibrate import FAMILIES, DEFAULT_FAMILY  # noqa: E402
from train_v31 import double_disjoint_inner  # noqa: E402

FEATS_V32 = "/home/z/my-project/engine/features_v32.jsonl"
FEATS_V5 = "/home/z/my-project/engine/features_v5.jsonl"
FEATS_NOV = "/home/z/my-project/engine/features_novelty.jsonl"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
PAIRS_NOV = "/home/z/my-project/engine/pairs_cal_novelty.json"
FEATS_REAL = "/home/z/my-project/engine/features_real_v5.jsonl"
M_V5 = "/home/z/my-project/engine/model_v7.json"
OUT = "/home/z/my-project/data/results/p9_conformal_v7.json"
ENGINE_OUT = "/home/z/my-project/engine/p9-calibration.json"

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



def conformal_measurement_real_first(y, fam_cal, cal_idx, p_cal, fam_te, te, p_te, thr,
                                     real_scores=None):
    """Same as conformal_measurement, but per-family quantiles prefer the
    REAL-DATA calibration rows of that family when they qualify (>=SHRINK_MIN
    rows and >=10 of each label); otherwise the mixed union is used. This is
    the pre-registered P9 design: production traffic is real-world, so the
    exchangeability assumption is closest within real-cal rows."""
    fams = sorted(set(fam_cal) | set(fam_te))

    def q_onesided(scores, alpha):
        if len(scores) == 0:
            return 1.0
        return float(np.quantile(scores, min(1.0, (len(scores) + 1) * (1 - alpha) / len(scores))))

    y_cal = y[cal_idx]
    s0_all = p_cal[y_cal == 0]
    s1_all = 1 - p_cal[y_cal == 1]
    q0_global = q_onesided(s0_all, ALPHA)
    q1_global = q_onesided(s1_all, ALPHA)
    q0_f, q1_f, fam_n, shrunk = {}, {}, {}, {}
    for f in fams:
        rs = (real_scores or {}).get(f)          # {'p': list, 'y': list} real-cal only
        if rs is not None:
            rs_p = np.asarray(rs['p'], dtype=float)
            rs_y = np.asarray(rs['y'], dtype=float)
        use_real = rs is not None and len(rs_p) >= SHRINK_MIN \
                  and int((rs_y == 0).sum()) >= 10 and int((rs_y == 1).sum()) >= 10
        idx = np.array([i for i, ff in enumerate(fam_cal) if ff == f])
        fam_n[f] = int(len(idx))
        if use_real:
            q0_f[f] = q_onesided(rs_p[rs_y == 0], ALPHA)
            q1_f[f] = q_onesided(1 - rs_p[rs_y == 1], ALPHA)
            shrunk[f] = False
        elif len(idx) >= SHRINK_MIN and int((y_cal[idx] == 0).sum()) >= 10 and int((y_cal[idx] == 1).sum()) >= 10:
            q0_f[f] = q_onesided(p_cal[idx][y_cal[idx] == 0], ALPHA)
            q1_f[f] = q_onesided(1 - p_cal[idx][y_cal[idx] == 1], ALPHA)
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
    base_err = float(np.mean((p_te >= thr) != (y[te] == 1)))
    best_half = min((r for c, r in zip(covs, risks) if c >= 0.5), default=1.0)
    c3 = {"baseline_answer_all_error_rate": round(base_err, 4), "aurc": round(aurc, 4),
          "min_risk_at_coverage_ge_50pct": round(float(best_half), 4),
          "gate_beats_no_abstain_baseline": bool(best_half < base_err and (1 - best_half / base_err) > 0.05)}

    # per-family shrunk thresholds + operating point on the ANSWERED set.
    # P8 fix (measured on live cross-track cases): a family whose calibration
    # slice has <10 POSITIVES used to get an F-beta threshold from the grid
    # floor (0.05-0.09) — a degenerate 'pass everything' gate. Now a local
    # threshold is only fitted when the family has >= SHRINK_MIN rows AND
    # >=10 positives AND >=10 negatives; otherwise it shrinks to global.
    # Additionally every fitted threshold is floored at 0.5*global so an
    # all-positive family can never drop the decision bar to the floor.
    grid = np.arange(0.05, 0.96, 0.01)
    THR_FLOOR = 0.5 * float(thr)
    thr_fam = {}
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_cal) if ff == f])
        n1_f = int((y_cal[idx] == 1).sum()) if len(idx) else 0
        n0_f = int((y_cal[idx] == 0).sum()) if len(idx) else 0
        if len(idx) < SHRINK_MIN or n1_f < 10 or n0_f < 10:
            thr_fam[f] = float(thr)
            continue
        best = (float(thr), -1.0)
        for t in grid:
            m = metrics(y_cal[idx], (p_cal[idx] >= t).astype(int))
            prec, rec = m["precision"], m["recall"]
            beta = 1.5
            fb = (1 + beta ** 2) * prec * rec / (beta ** 2 * prec + rec) if prec + rec else 0
            if fb > best[1]:
                best = (float(t), fb)
        n = len(idx)
        thr_fam[f] = max((n * best[0] + K_SHRINK * float(thr)) / (n + K_SHRINK), THR_FLOOR)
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



def conformal_measurement(y, fam_cal, cal_idx, p_cal, fam_te, te, p_te, thr):
    fams = sorted(set(fam_cal) | set(fam_te))

    def q_onesided(scores, alpha):
        if len(scores) == 0:
            return 1.0
        return float(np.quantile(scores, min(1.0, (len(scores) + 1) * (1 - alpha) / len(scores))))

    y_cal = y[cal_idx]
    s0_all = p_cal[y_cal == 0]
    s1_all = 1 - p_cal[y_cal == 1]
    q0_global = q_onesided(s0_all, ALPHA)
    q1_global = q_onesided(s1_all, ALPHA)
    q0_f, q1_f, fam_n, shrunk = {}, {}, {}, {}
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_cal) if ff == f])
        fam_n[f] = int(len(idx))
        n0 = int((y_cal[idx] == 0).sum()) if len(idx) else 0
        n1 = int((y_cal[idx] == 1).sum()) if len(idx) else 0
        if len(idx) >= SHRINK_MIN and n0 >= 10 and n1 >= 10:
            q0_f[f] = q_onesided(p_cal[idx][y_cal[idx] == 0], ALPHA)
            q1_f[f] = q_onesided(1 - p_cal[idx][y_cal[idx] == 1], ALPHA)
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
    base_err = float(np.mean((p_te >= thr) != (y[te] == 1)))
    best_half = min((r for c, r in zip(covs, risks) if c >= 0.5), default=1.0)
    c3 = {"baseline_answer_all_error_rate": round(base_err, 4), "aurc": round(aurc, 4),
          "min_risk_at_coverage_ge_50pct": round(float(best_half), 4),
          "gate_beats_no_abstain_baseline": bool(best_half < base_err and (1 - best_half / base_err) > 0.05)}

    # per-family shrunk thresholds + operating point on the ANSWERED set.
    # P8 fix (measured on live cross-track cases): a family whose calibration
    # slice has <10 POSITIVES used to get an F-beta threshold from the grid
    # floor (0.05-0.09) — a degenerate 'pass everything' gate. Now a local
    # threshold is only fitted when the family has >= SHRINK_MIN rows AND
    # >=10 positives AND >=10 negatives; otherwise it shrinks to global.
    # Additionally every fitted threshold is floored at 0.5*global so an
    # all-positive family can never drop the decision bar to the floor.
    grid = np.arange(0.05, 0.96, 0.01)
    THR_FLOOR = 0.5 * float(thr)
    thr_fam = {}
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_cal) if ff == f])
        n1_f = int((y_cal[idx] == 1).sum()) if len(idx) else 0
        n0_f = int((y_cal[idx] == 0).sum()) if len(idx) else 0
        if len(idx) < SHRINK_MIN or n1_f < 10 or n0_f < 10:
            thr_fam[f] = float(thr)
            continue
        best = (float(thr), -1.0)
        for t in grid:
            m = metrics(y_cal[idx], (p_cal[idx] >= t).astype(int))
            prec, rec = m["precision"], m["recall"]
            beta = 1.5
            fb = (1 + beta ** 2) * prec * rec / (beta ** 2 * prec + rec) if prec + rec else 0
            if fb > best[1]:
                best = (float(t), fb)
        n = len(idx)
        thr_fam[f] = max((n * best[0] + K_SHRINK * float(thr)) / (n + K_SHRINK), THR_FLOOR)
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
    # ---- slices (exact train_v5.py reproduction) ---------------------------
    rows32, _, _, _ = load(FEATS_V32)
    rng = random.Random(SEED)
    _, te32 = double_disjoint(rows32, rng)
    te_orig = np.array(te32)
    rows, names, X, y = load(FEATS_V5)
    pairs = json.load(open(PAIRS_V4))
    hints = [p.get("split_hint") for p in pairs[N_ORIG:]]
    te_v2 = np.array(N_ORIG + np.array([i for i, h in enumerate(hints) if h == "test"]))
    tr_exp = np.array(N_ORIG + np.array([i for i, h in enumerate(hints) if h != "test"]))
    te2_cvs = set(rows[i]["cv_id"] for i in te_v2)
    train_part = np.array([i for i in sorted(list(set(range(N_ORIG)) - set(te_orig.tolist())) + tr_exp.tolist())
                           if rows[i]["cv_id"] not in te2_cvs])
    fit, calA, calB = double_disjoint_inner(rows, train_part, random.Random(SEED))

    model = json.load(open(M_V5))
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    iso_xs = np.array(model["isotonic"]["xs"]); iso_ys = np.array(model["isotonic"]["ys"])
    platt_p = lambda m: 1 / (1 + np.exp(-(np.asarray(m) * a + b)))
    iso_p = lambda m: np.interp(platt_p(m), iso_xs, iso_ys)
    thr_v5 = model["threshold"]

    fam_of = []
    for p in pairs:
        tr = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
        fam_of.append(FAMILIES.get(tr, DEFAULT_FAMILY))

    # ---- the NOVELTY calibration rows -------------------------------------
    nov_pairs = json.load(open(PAIRS_NOV))
    nov_rows = [json.loads(l) for l in open(FEATS_NOV, encoding="utf-8") if l.strip()]
    Xn = np.array([[r["features"][n] for n in names] for r in nov_rows])
    yn = np.array([r["label"] for r in nov_rows], dtype=float)
    fam_nov = [FAMILIES.get(p.get("jd_track") or (p["jd"] or {}).get("track") or "", DEFAULT_FAMILY)
               for p in nov_pairs]
    p_nov = iso_p(margin_batch(model, Xn, names))
    print(f"novelty calibration rows: {len(nov_rows)}  pos-rate={yn.mean():.3f}")

    # ---- the REAL-DATA calibration rows (P9: human-annotated rjf) ----------
    real_rows = [json.loads(l) for l in open(FEATS_REAL, encoding="utf-8") if l.strip()]
    Xr = np.array([[r["features"][n] for n in names] for r in real_rows])
    yr = np.array([r["label"] for r in real_rows], dtype=float)
    real_cal_idx = [i for i, r in enumerate(real_rows) if r["slice"] in ("calA", "calB")]
    real_test_idx = [i for i, r in enumerate(real_rows) if r["slice"] == "real_test"]
    base_r = len(rows) + len(nov_rows)
    p_real_cal = iso_p(margin_batch(model, Xr[real_cal_idx], names))
    p_real_test = iso_p(margin_batch(model, Xr[real_test_idx], names))
    fam_real = []
    for r in real_rows:
        tr = (r.get("jd_track") or "")
        fam_real.append(FAMILIES.get(tr, DEFAULT_FAMILY))
    # family for real rows: use the track stored in pairs_real_train via jd self-route
    import json as _json
    real_pairs = _json.load(open("/home/z/my-project/engine/pairs_real_train.json"))["rows"]
    prof_tracks = set(FAMILIES.keys())
    fam_real = []
    for rp in real_pairs:
        tr = rp["jd"].get("title", "") or ""
        fam_real.append(FAMILIES.get(tr, DEFAULT_FAMILY))
    print(f"real calibration rows: {len(real_cal_idx)}  frozen real-test rows: {len(real_test_idx)}")

    real_scores_by_fam = {}
    for k, i in enumerate(real_cal_idx):
        f = fam_real[i]
        real_scores_by_fam.setdefault(f, {'p': [], 'y': []})
        real_scores_by_fam[f]['p'].append(float(p_real_cal[k]))
        real_scores_by_fam[f]['y'].append(float(yr[i]))

    cal_all = np.array(sorted(list(calA) + list(calB)))
    cal_ext = np.array(sorted(list(cal_all) + [len(rows) + k for k in range(len(nov_rows))]
                              + [base_r + k for k in real_cal_idx]))

    # combined feature matrix: pool rows + novelty rows appended
    X_full = np.vstack([X, Xn, Xr])
    y_full = np.concatenate([y, yn, yr])
    fam_full = fam_of + fam_nov + fam_real
    rows_full = rows + nov_rows + real_rows
    p_cal_ext = np.concatenate([iso_p(margin_batch(model, X[cal_all], names)), p_nov, p_real_cal])
    fam_cal_ext = [fam_full[i] for i in cal_ext]
    fam_cal_all = [fam_full[i] for i in cal_all]
    p_cal_all = iso_p(margin_batch(model, X[cal_all], names))

    # ---- primary: frozen test v2 with the SHIPPED (extended) calibration ----
    p_te2 = iso_p(margin_batch(model, X[te_v2], names))
    fam_te2 = [fam_of[i] for i in te_v2]
    c1_v2 = {"ece_on_test": round(ece(y[te_v2], p_te2), 4),
             "brier_on_test": round(float(np.mean((p_te2 - y[te_v2]) ** 2)), 4),
             "pos_rate_cal": round(float(y_full[cal_ext].mean()), 4),
             "pos_rate_test": round(float(y[te_v2].mean()), 4)}
    c2_v2, c3_v2, c5_v2, eng_v2 = conformal_measurement_real_first(
        y_full, fam_cal_ext, cal_ext, p_cal_ext, fam_te2, te_v2, p_te2, thr_v5,
        real_scores=real_scores_by_fam)
    # attribution diagnostic: BASE (no novelty) calibration on the same test
    p_calB = iso_p(margin_batch(model, X[np.array(sorted(list(calA) + list(calB)))], names))
    c2b_v2, _, _, _ = conformal_measurement(
        y_full, fam_cal_all, cal_all, p_cal_all, fam_te2, te_v2, p_te2, thr_v5)

    # ---- continuity: original frozen test ----------------------------------
    p_teo = iso_p(margin_batch(model, X[te_orig], names))
    fam_teo = [fam_of[i] for i in te_orig]
    c1_o = {"ece_on_test": round(ece(y[te_orig], p_teo), 4),
            "brier_on_test": round(float(np.mean((p_teo - y[te_orig]) ** 2)), 4)}
    c2_o, c3_o, c5_o, eng_o = conformal_measurement_real_first(
        y_full, fam_cal_ext, cal_ext, p_cal_ext, fam_teo, te_orig, p_teo, thr_v5,
        real_scores=real_scores_by_fam)
    c2b_o, _, _, _ = conformal_measurement(
        y_full, fam_cal_all, cal_all, p_cal_all, fam_teo, te_orig, p_teo, thr_v5)

    # ---- P9: the REAL-DATA frozen test (human labels, never calibrated on) --
    te_real = np.array([base_r + k for k in real_test_idx])
    fam_ter = [fam_full[i] for i in te_real]
    c1_r = {"ece_on_test": round(ece(y_full[te_real], p_real_test), 4),
            "brier_on_test": round(float(np.mean((p_real_test - y_full[te_real]) ** 2)), 4)}
    c2_r, c3_r, c5_r, eng_r = conformal_measurement_real_first(
        y_full, fam_cal_ext, cal_ext, p_cal_ext, fam_ter, te_real, p_real_test, thr_v5,
        real_scores=real_scores_by_fam)
    c2b_r, _, _, _ = conformal_measurement(
        y_full, fam_cal_all, cal_all, p_cal_all, fam_ter, te_real, p_real_test, thr_v5)

    out = {
        "primary_frozen_test_v2_1776": {"n": int(len(te_v2)),
                                         "C1_calibration": c1_v2,
                                         "C2_mondrian_conformal_novelty_cal": c2_v2,
                                         "C2b_diagnostic_base_cal_no_novelty": c2b_v2,
                                         "C3_coverage_risk": c3_v2, "C5_operating_point": c5_v2},
        "real_rjf_frozen_test_1096": {"n": int(len(te_real)),
                                       "C1_calibration": c1_r,
                                       "C2_mondrian_conformal_novelty_cal": c2_r,
                                       "C2b_diagnostic_base_cal_no_novelty": c2b_r,
                                       "C3_coverage_risk": c3_r, "C5_operating_point": c5_r},
        "continuity_original_frozen_test_287": {"n": int(len(te_orig)),
                                                 "C1_calibration": c1_o,
                                                 "C2_mondrian_conformal_novelty_cal": c2_o,
                                                 "C2b_diagnostic_base_cal_no_novelty": c2b_o,
                                                 "C3_coverage_risk": c3_o, "C5_operating_point": c5_o},
        "protocol": ("v5 conformal; calibration = calA ∪ calB ∪ 2,120 paraphrased-JD novelty rows "
                     "(build_cal_novelty.py — decided before any test measurement); Sadinle per-family; "
                     "measured one-shot on both frozen tests; base-cal diagnostic reported for attribution"),
    }
    json.dump(out, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)

    engine = {
        "version": "p7-calibration-1",
        "model": "model_v7.json",
        "platt": {"a": a, "b": b},
        "isotonic": {"xs": [float(v) for v in iso_xs], "ys": [float(v) for v in iso_ys]},
        "conformal": {"method": "sadinle-set-valued", "alpha": ALPHA,
                      "q0_by_family": {f: float(v) for f, v in eng_v2["q0_f"].items()},
                      "q1_by_family": {f: float(v) for f, v in eng_v2["q1_f"].items()},
                      "q0_global": float(eng_v2["q0_global"]), "q1_global": float(eng_v2["q1_global"]),
                      "shrink_min": SHRINK_MIN,
                      "calibration_novelty": "calA ∪ calB ∪ 2,120 paraphrased-JD rows"},
        "thresholds_by_family": {f: float(t) for f, t in eng_v2["thr_fam"].items()},
        "threshold_global": float(thr_v5),
        "family_of_track": FAMILIES,
        "default_family": DEFAULT_FAMILY,
        "protocol": ("v5 (27 feats: 23 frozen + 4 routing) — novelty-extended Mondrian conformal "
                     "(alpha 0.1); thresholds F-beta1.5 shrinkage K=20; measured on frozen test v2 "
                     "(1,776) and the original frozen test (287)"),
    }
    json.dump(engine, open(ENGINE_OUT, "w", encoding="utf-8"), indent=1)

    summary = {
        "test_v2": {"label_in_set_novelty": c2_v2["overall_label_in_set_on_test"],
                    "label_in_set_base": c2b_v2["overall_label_in_set_on_test"],
                    "answered": c2_v2["overall_answered_fraction"],
                    "answered_acc": c2_v2["overall_answered_accuracy"],
                    "gate_at_nominal": c2_v2["gate_overall_at_nominal"],
                    "families_at_nominal": sum(1 for v in c2_v2["per_family"].values() if v["met_nominal"]),
                    "families_total": len(c2_v2["per_family"])},
        "real_rjf_test_1096": {"label_in_set_novelty": c2_r["overall_label_in_set_on_test"],
                                "label_in_set_base": c2b_r["overall_label_in_set_on_test"],
                                "answered": c2_r["overall_answered_fraction"],
                                "answered_acc": c2_r["overall_answered_accuracy"]},
        "test_orig_287": {"label_in_set_novelty": c2_o["overall_label_in_set_on_test"],
                          "label_in_set_base": c2b_o["overall_label_in_set_on_test"],
                          "answered": c2_o["overall_answered_fraction"],
                          "answered_acc": c2_o["overall_answered_accuracy"]},
    }
    print(json.dumps(summary, indent=1, ensure_ascii=False))
    print("->", OUT, "and", ENGINE_OUT)


if __name__ == "__main__":
    main()
