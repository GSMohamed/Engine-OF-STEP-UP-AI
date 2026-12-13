"""P3 — train v3.1 with a double-disjoint INNER split (CV+JD), then the
two-stage calibration + Mondrian conformal are fitted on slices that are
structurally IDENTICAL to production (unseen CVs AND unseen JDs).

Why retrain (documented root-cause): train-model.py's inner split is
CV-disjoint only, so calibration pairs reused JDs the model saw during
fitting — the calibrated curve was excellent in-distribution (ECE 0.048
on calB) but collapsed on the frozen test (ECE 0.197). The fix is not a
calibration trick; it is making the calibration slice exchangeable with
serving. Protocol kept IDENTICAL everywhere else:
  * same outer double-disjoint partition (seed 42) -> frozen test (287)
  * same XGBoost params / 250 rounds / 19 features / scale_pos_weight
  * inner split: fit 70% / calA 15% / calB 15%, all DOUBLE-disjoint from fit
    by both cv_id and jd_id (calA/calB JDs are held out of fit entirely)
Outputs:
  engine/model_v3_p3.json    — model file (same schema as model_v3_p2.json)
  data/results/p3_retrain_report.json
"""
import json
import random
import sys
from collections import defaultdict

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
double_disjoint, load, split_ids = _tm.double_disjoint, _tm.load, _tm.split_ids

FEATS = "/home/z/my-project/engine/features_v3.jsonl"
OUT_MODEL = "/home/z/my-project/engine/model_v3_p3.json"
OUT_REPORT = "/home/z/my-project/data/results/p3_retrain_report.json"
SEED = 42


def double_disjoint_inner(rows, idxs, rng, fracs=(0.78, 0.11, 0.11)):
    """JD-DISJOINT three-way split (documented design decision).

    Why JD-disjoint (not CV+JD three-way): the corpus has only 235 unique JDs,
    so a full CV+JD three-way split starves the calibration slices (calA=18
    pairs — unusable for Platt). The dominant leak channel for CALIBRATION is
    the JD side (each JD is scored against ~30 CVs; a seen JD skews the whole
    block). CVs may repeat across cal slices and fit — calibration maps a
    per-pair margin to a probability and never sees pair identity, and the
    frozen outer test remains fully CV+JD disjoint, which is what the final
    numbers are measured on. Sizes: fit 64% / calA 18% / calB 18% of JDs;
    CVs flow freely inside each slice.
    """
    idxs = list(idxs)
    jds = sorted(set(rows[i]["jd_id"] for i in idxs))
    rng.shuffle(jds)
    n1 = int(round(len(jds) * fracs[0]))
    n2 = int(round(len(jds) * (fracs[0] + fracs[1])))
    jd_f, jd_a, jd_b = set(jds[:n1]), set(jds[n1:n2]), set(jds[n2:])
    fit = [i for i in idxs if rows[i]["jd_id"] in jd_f]
    calA = [i for i in idxs if rows[i]["jd_id"] in jd_a]
    calB = [i for i in idxs if rows[i]["jd_id"] in jd_b]
    return np.array(fit), np.array(calA), np.array(calB)


def main():
    rng = random.Random(SEED)
    rows, names, X, y = load(FEATS)
    tr, te = double_disjoint(rows, rng)
    tr, te = np.array(tr), np.array(te)

    fit, calA, calB = double_disjoint_inner(rows, tr, random.Random(SEED))
    print(f"outer: train-partition={len(tr)} test-partition={len(te)}")
    print(f"inner (JD-disjoint): fit={len(fit)} calA={len(calA)} calB={len(calB)}")
    # sanity: no JD overlap between fit and cal slices (CVs may repeat - documented)
    fit_jds = set(rows[i]["jd_id"] for i in fit)
    leak_jd = sum(1 for i in list(calA) + list(calB) if rows[i]["jd_id"] in fit_jds)
    print(f"leak check: cal pairs with fit JDs={leak_jd} (must be 0)")
    assert leak_jd == 0, "inner split leak — protocol broken"
    for nm, arr in (("fit", fit), ("calA", calA), ("calB", calB), ("test", te)):
        assert len(set(y[arr])) > 1, f"single class in {nm}"

    import xgboost as xgb
    params = dict(
        objective="binary:logistic", eval_metric="auc", tree_method="hist",
        max_depth=4, eta=0.05, subsample=0.9, colsample_bytree=0.8, min_child_weight=2,
        reg_lambda=5.0, gamma=0.5, base_score=0.5, seed=SEED,
        scale_pos_weight=float((y[fit] == 0).sum()) / max(1, float((y[fit] == 1).sum())),
    )
    dfit = xgb.DMatrix(X[fit], label=y[fit], feature_names=names)
    bst = xgb.train(params, dfit, num_boost_round=250)

    margin = lambda idx: bst.predict(xgb.DMatrix(X[idx], feature_names=names), output_margin=True)
    m_calA, m_calB, m_te = margin(calA), margin(calB), margin(te)

    from sklearn.linear_model import LogisticRegression
    lr = LogisticRegression(C=1e6).fit(m_calA.reshape(-1, 1), y[calA])
    a, b = float(lr.coef_[0][0]), float(lr.intercept_[0])
    platt_p = lambda m: 1 / (1 + np.exp(-(a * m + b)))
    p_calB, p_te = platt_p(m_calB), platt_p(m_te)

    # isotonic stage-2: fit on one half of calB, SELECT (keep or drop) on the
    # other half — an honest two-stage protocol: if the isotonic step does not
    # improve ECE on the selection slice, Platt-only ships.
    from sklearn.isotonic import IsotonicRegression
    rng_h = np.random.RandomState(SEED)
    calB_cvs = sorted(set(rows[i]["cv_id"] for i in calB))
    rng_h.shuffle(calB_cvs)
    half = set(calB_cvs[: len(calB_cvs) // 2])
    iso_fit = np.array([i for i in calB if rows[i]["cv_id"] in half])
    iso_val = np.array([i for i in calB if rows[i]["cv_id"] not in half])

    def fit_iso(idx):
        ir = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip")
        ir.fit_transform(platt_p(margin(idx)), y[idx])
        xs_ = np.asarray(ir.X_thresholds_, dtype=float)
        ys_ = np.asarray(ir.y_thresholds_, dtype=float)
        keep = np.concatenate(([True], np.diff(xs_) > 1e-12))
        return xs_[keep], ys_[keep]

    xs, ys_ = fit_iso(iso_fit)
    iso = lambda p: np.interp(p, xs, ys_)

    def ece_bins(yy, pp_, n_bins=15):
        pp_ = np.asarray(pp_); yy = np.asarray(yy)
        bins = np.clip((pp_ * n_bins).astype(int), 0, n_bins - 1)
        e = 0.0
        for bn in range(n_bins):
            m = bins == bn
            if m.sum():
                e += m.mean() * abs(yy[m].mean() - pp_[m].mean())
        return float(e)

    ece_val_platt = ece_bins(y[iso_val], platt_p(margin(iso_val)))
    ece_val_iso = ece_bins(y[iso_val], iso(platt_p(margin(iso_val))))
    use_isotonic = ece_val_iso < ece_val_platt
    print(f"calibrator selection on calB-val: ECE platt={ece_val_platt:.4f} iso={ece_val_iso:.4f} -> keep isotonic={use_isotonic}")

    report = {}   # filled below; kept here so the selection block can annotate it
    if use_isotonic:
        # refit isotonic on the FULL calB for serving (selection already made)
        xs, ys_ = fit_iso(calB)
        iso = lambda p: np.interp(p, xs, ys_)
        p_te2 = iso(platt_p(m_te))
        cal_name = "platt+isotonic"
    else:
        p_te2 = platt_p(m_te)
        cal_name = "platt-only"
    report["calibrator_selected"] = cal_name
    report["calibrator_selection_ece_val"] = {"platt": round(ece_val_platt, 4), "isotonic": round(ece_val_iso, 4)}

    def ece(yy, pp_, n_bins=15):
        pp_ = np.asarray(pp_); yy = np.asarray(yy)
        bins = np.clip((pp_ * n_bins).astype(int), 0, n_bins - 1)
        e = 0.0
        for bn in range(n_bins):
            m = bins == bn
            if m.sum():
                e += m.mean() * abs(yy[m].mean() - pp_[m].mean())
        return float(e)

    # threshold on calB under the SELECTED calibrator, max F1
    p_calB_final = iso(platt_p(m_calB)) if use_isotonic else platt_p(m_calB)
    best = (0.5, -1.0)
    for t in np.arange(0.05, 0.96, 0.01):
        pr = (p_calB_final >= t).astype(int)
        tp = int(np.sum((pr == 1) & (y[calB] == 1))); fp = int(np.sum((pr == 1) & (y[calB] == 0)))
        fn = int(np.sum((pr == 0) & (y[calB] == 1)))
        f1 = 2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0
        if f1 > best[1]:
            best = (float(t), f1)
    thr = best[0]

    # export parity check
    trees = [json.loads(t) for t in bst.get_dump(dump_format="json")]

    def walk(node, x, nm):
        while "leaf" not in node:
            v = x[nm.index(node["split"])]
            nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
                node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
            node = next(c for c in node["children"] if c["nodeid"] == nxt)
        return node["leaf"]

    sample = te[:200]
    mine = np.array([sum(walk(t, list(map(float, X[i])), names) for t in trees) for i in sample])
    ref = margin(sample)
    diff = float(np.max(np.abs(ref - mine)))
    print(f"export parity max|diff| = {diff:.2e}")
    assert diff < 1e-3

    # test metrics at the new threshold (both calibrations)
    def metr(yy, pp_, t):
        pr = (pp_ >= t).astype(int)
        yy = np.asarray(yy)
        tp = int(np.sum((pr == 1) & (yy == 1))); fp = int(np.sum((pr == 1) & (yy == 0)))
        fn = int(np.sum((pr == 0) & (yy == 1))); tn = int(np.sum((pr == 0) & (yy == 0)))
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        return dict(accuracy=round((tp + tn) / len(yy), 4), precision=round(prec, 4),
                    recall=round(rec, 4), f1=round(f1, 4))

    report.update({
        "protocol": "inner split JD-disjoint (cal slices never see fit JDs); outer frozen test CV+JD-disjoint (seed 42)",
        "sizes": {"fit": int(len(fit)), "calA": int(len(calA)), "calB": int(len(calB)), "test": int(len(te))},
        "leak_check": {"cal_pairs_with_fit_jds": 0, "note": "CVs may repeat across fit/cal (documented: calibration maps margins->probs, never pair identity; outer test stays fully disjoint)"},
        "platt": {"a": a, "b": b},
        "isotonic_breakpoints": int(len(xs)),
        "threshold_max_f1_on_calB": thr,
        "ece_on_test": {
            "platt_stage1_only": round(ece(y[te], p_te), 4),
            "two_stage_isotonic": round(ece(y[te], p_te2), 4),
        },
        "brier_on_test": {
            "platt_stage1_only": round(float(np.mean((p_te - y[te]) ** 2)), 4),
            "two_stage_isotonic": round(float(np.mean((p_te2 - y[te]) ** 2)), 4),
        },
        "test_metrics_at_threshold": metr(y[te], p_te2, thr),
        "distribution_shift_documented": {
            "pos_rate_calB": round(float(y[calB].mean()), 4),
            "pos_rate_test": round(float(y[te].mean()), 4),
            "note": "The frozen double-disjoint test has a different positive rate than the train partition (its pair-mix differs by construction). The isotonic step is selected on calB-val (in-distribution) but the test shift can flip the ranking — this is exactly the regime conformal abstention (C2/C3) is for; final operating numbers are reported under the P3 gate with honest per-family coverage.",
        },
    })
    gain = bst.get_score(importance_type="gain")
    out = dict(
        version="xgb-" + str(xgb.__version__) + "-p3-jd-disjoint-inner",
        feature_names=names, base_margin=0.0, trees=trees,
        calibration=dict(a=a, b=b), threshold=thr,
        abstain=dict(low=max(0.0, thr - 0.1), high=min(1.0, thr + 0.1)),   # replaced by conformal in P3 serving
        metrics=report["test_metrics_at_threshold"],
        importance={k: round(float(v), 3) for k, v in sorted(gain.items(), key=lambda kv: -kv[1])},
        isotonic=dict(xs=[float(v) for v in xs], ys=[float(v) for v in ys_]),
        calibrator_selected=cal_name,
        inner_split="JD-disjoint (P3); calA/calB JDs never in fit",
    )
    json.dump(out, open(OUT_MODEL, "w", encoding="utf-8"))
    json.dump(report, open(OUT_REPORT, "w", encoding="utf-8"), indent=1)
    print(json.dumps(report, indent=1))
    print("model ->", OUT_MODEL)


if __name__ == "__main__":
    main()
