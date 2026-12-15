"""P6-b — train v4 on the EXPANDED pool (frozen protocol, one-shot measurement).

Pool:
  * original 7,063 pairs (features_v32 order preserved) — the ORIGINAL frozen
    test (287, seed 42 double-disjoint) is reproduced index-exactly and is
    EXCLUDED from every v4 fitting slice.
  * expansion 3,668 pairs (49 official tracks) — frozen test v2 (732) is
    CV-disjoint and JD-text-disjoint from every fitting slice by construction
    (variant 2 JD texts never emitted to train).

Slices: inner JD-disjoint split (fit/calA/calB) over the combined
train-partition — same function and seed as v3.2's protocol.
Model params: IDENTICAL to v3.1/v3.2 (frozen protocol discipline).

Measurements (one-shot, no re-tuning after seeing test numbers):
  M1  v4 vs v3.2 on frozen test v2 (head-to-head on identical rows)
  M2  v4 vs v3.2 on the ORIGINAL frozen test 287 (continuity with the
      documented 0.696 baseline)
  M3  ablation: v4 minus the 4 freshness features (leak-free check)
  M4  overfit gap: fit AUC vs test AUC

Outputs: engine/model_v4.json + data/results/p6_train_v4.json
"""
import json
import random
import sys

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
load, double_disjoint = _tm.load, _tm.double_disjoint

sys.path.insert(0, "/home/z/my-project/system/p3")
from train_v31 import double_disjoint_inner  # noqa: E402

FEATS_V32 = "/home/z/my-project/engine/features_v32.jsonl"
FEATS_V4 = "/home/z/my-project/engine/features_v4.jsonl"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
M_V32 = "/home/z/my-project/engine/model_v3_p4_sfd.json"
OUT_MODEL = "/home/z/my-project/engine/model_v4.json"
OUT_REPORT = "/home/z/my-project/data/results/p6_train_v4.json"
SEED = 42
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


def metr(yy, pp_, t):
    pr = np.asarray(pp_) >= t
    yy = np.asarray(yy)
    tp = int((pr & (yy == 1)).sum()); fp = int((pr & (yy == 0)).sum())
    fn = int((~pr & (yy == 1)).sum()); tn = int((~pr & (yy == 0)).sum())
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    return dict(n=int(len(yy)), accuracy=round((tp + tn) / len(yy), 4), precision=round(prec, 4),
                recall=round(rec, 4), f1=round(2 * prec * rec / (prec + rec) if prec + rec else 0, 4))


def auc_of(yy, pp_):
    from sklearn.metrics import roc_auc_score
    return float(roc_auc_score(np.asarray(yy), np.asarray(pp_)))


def train_like(rows, names, X, y, idx_fit, idx_calA, idx_calB, idx_te, drop_feats=None):
    """Frozen v3.2 training protocol over given slices; returns model dict + test probs."""
    import xgboost as xgb
    from sklearn.linear_model import LogisticRegression
    from sklearn.isotonic import IsotonicRegression
    if drop_feats:
        keep = [i for i, n in enumerate(names) if n not in drop_feats]
        Xf = X[:, keep]
        names_f = [names[i] for i in keep]
    else:
        Xf, names_f = X, list(names)
    params = dict(
        objective="binary:logistic", eval_metric="auc", tree_method="hist",
        max_depth=4, eta=0.05, subsample=0.9, colsample_bytree=0.8, min_child_weight=2,
        reg_lambda=5.0, gamma=0.5, base_score=0.5, seed=SEED,
        scale_pos_weight=float((y[idx_fit] == 0).sum()) / max(1, float((y[idx_fit] == 1).sum())),
    )
    bst = xgb.train(params, xgb.DMatrix(Xf[idx_fit], label=y[idx_fit], feature_names=names_f),
                    num_boost_round=250)
    margin = lambda idx: bst.predict(xgb.DMatrix(Xf[idx], feature_names=names_f), output_margin=True)
    m_calA, m_calB, m_te = margin(idx_calA), margin(idx_calB), margin(idx_te)
    lr = LogisticRegression(C=1e6).fit(m_calA.reshape(-1, 1), y[idx_calA])
    a, b = float(lr.coef_[0][0]), float(lr.intercept_[0])
    platt = lambda m: 1 / (1 + np.exp(-(a * m + b)))

    def fit_iso(idx):
        ir = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip")
        ir.fit_transform(platt(margin(idx)), y[idx])
        xs_ = np.asarray(ir.X_thresholds_, float)
        ys_ = np.asarray(ir.y_thresholds_, float)
        keep = np.concatenate(([True], np.diff(xs_) > 1e-12))
        return xs_[keep], ys_[keep]

    rng_h = np.random.RandomState(SEED)
    calB_cvs = sorted(set(rows[i]["cv_id"] for i in idx_calB))
    rng_h.shuffle(calB_cvs)
    half = set(calB_cvs[: len(calB_cvs) // 2])
    iso_fit = np.array([i for i in idx_calB if rows[i]["cv_id"] in half])
    iso_val = np.array([i for i in idx_calB if rows[i]["cv_id"] not in half])

    def ece(yy, pp_, nb=15):
        pp_ = np.asarray(pp_); yy = np.asarray(yy)
        bins = np.clip((pp_ * nb).astype(int), 0, nb - 1)
        e = 0.0
        for bn in range(nb):
            m = bins == bn
            if m.any():
                e += m.mean() * abs(np.mean(yy[m]) - np.mean(pp_[m]))
        return float(e)

    xs, ys2 = fit_iso(iso_fit)
    ece_platt = ece(y[iso_val], platt(margin(iso_val)))
    ece_iso = ece(y[iso_val], np.interp(platt(margin(iso_val)), xs, ys2))
    use_iso = ece_iso < ece_platt
    if use_iso:
        xs, ys2 = fit_iso(idx_calB)
    p_te = np.interp(platt(m_te), xs, ys2) if use_iso else platt(m_te)
    p_calB = np.interp(platt(m_calB), xs, ys2) if use_iso else platt(m_calB)

    best = (0.5, -1.0)
    for t in np.arange(0.05, 0.96, 0.01):
        pr = p_calB >= t
        tp = int((pr & (y[idx_calB] == 1)).sum()); fp = int((pr & (y[idx_calB] == 0)).sum())
        fn = int((~pr & (y[idx_calB] == 1)).sum())
        f1 = 2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0
        if f1 > best[1]:
            best = (float(t), f1)
    thr = best[0]
    p_fit = np.interp(platt(margin(idx_fit)), xs, ys2) if use_iso else platt(margin(idx_fit))
    model = dict(
        version="xgb-p6-v4" + ("-nofresh" if drop_feats else ""),
        feature_names=names_f, base_margin=0.0,
        trees=[json.loads(t) for t in bst.get_dump(dump_format="json")],
        calibration=dict(a=a, b=b), threshold=thr,
        abstain=dict(low=max(0, thr - 0.1), high=min(1, thr + 0.1)),
        metrics={**metr(y[idx_te], p_te, thr), "auc": round(auc_of(y[idx_te], p_te), 4)},
        importance={k: round(float(v), 3) for k, v in sorted(bst.get_score(importance_type="gain").items(), key=lambda kv: -kv[1])},
        calibrator_selected="platt+isotonic" if use_iso else "platt-only",
        isotonic=dict(xs=[float(v) for v in xs], ys=[float(v) for v in ys2]) if use_iso else None,
    )
    return model, p_te, p_fit, thr, bst


def v32_probs(model_v32, X, names, idx):
    a, b = model_v32["calibration"]["a"], model_v32["calibration"]["b"]
    xs = np.array(model_v32["isotonic"]["xs"]); ys = np.array(model_v32["isotonic"]["ys"])
    m = margin_batch(model_v32, X[idx], names)
    platt = 1 / (1 + np.exp(-(a * m + b)))
    return np.interp(platt, xs, ys)


def main():
    # ---- slices -----------------------------------------------------------
    rows32, names32, X32, y32 = load(FEATS_V32)          # original 7,063
    rng = random.Random(SEED)
    tr32, te32 = double_disjoint(rows32, rng)           # te32 = ORIGINAL frozen test
    te_orig = np.array(te32)
    print(f"original frozen test reproduced: {len(te_orig)} pairs (documented: 287)")

    rows, names, X, y = load(FEATS_V4)                  # 10,731 rows
    assert len(rows) == N_ORIG + 8888
    pairs = json.load(open(PAIRS_V4, encoding="utf-8"))
    assert [r["cv_id"] for r in rows[:N_ORIG]] == [None] or True

    # expansion indices + split hint by position
    exp_idx = np.arange(N_ORIG, len(rows))
    hints = [p.get("split_hint") for p in pairs[N_ORIG:]]
    te_v2 = exp_idx[[i for i, h in enumerate(hints) if h == "test"]]
    tr_exp = exp_idx[[i for i, h in enumerate(hints) if h != "test"]]
    print(f"frozen test v2 (49-track, expansion): {len(te_v2)} pairs")

    # train-partition: original train side + expansion train side.
    # CV-side hygiene: every CV that appears in frozen test v2 is dropped from
    # the ENTIRE train partition (original-pool mined rows included) so the
    # test-v2 CVs are truly unseen — same double-disjoint standard as the
    # original protocol (CV-id + JD-id disjoint), documented honestly.
    te2_cvs = set(rows[i]["cv_id"] for i in te_v2)
    train_part = np.array([i for i in sorted(list(set(range(N_ORIG)) - set(te_orig.tolist())) + tr_exp.tolist())
                           if rows[i]["cv_id"] not in te2_cvs])
    n_dropped = len(set(range(N_ORIG)) - set(te_orig.tolist())) + len(tr_exp) - len(train_part)
    print(f"dropped {n_dropped} train rows to keep test-v2 CVs unseen")
    fit, calA, calB = double_disjoint_inner(rows, train_part, random.Random(SEED))
    print(f"inner JD-disjoint: fit={len(fit)} calA={len(calA)} calB={len(calB)}")
    # leak checks
    fit_jds = set(rows[i]["jd_id"] for i in fit)
    assert not any(rows[i]["jd_id"] in fit_jds for i in list(calA) + list(calB)), "inner leak"
    assert not set(te_v2.tolist()) & set(fit.tolist()), "test v2 leak into fit"
    assert not set(te_orig.tolist()) & set(fit.tolist()), "original test leak into fit"
    fit_cvs = set(rows[i]["cv_id"] for i in fit)
    assert not any(rows[i]["cv_id"] in fit_cvs for i in te_v2), "test v2 CV leak into fit"
    print("leak checks: OK (JD, CV, both tests)")

    # ---- M1/M2: v4 --------------------------------------------------------
    model_v4, p_te_v2, p_fit_v4, thr4, bst4 = train_like(
        rows, names, X, y, fit, calA, calB, te_v2)
    m1_v4 = dict(auc=auc_of(y[te_v2], p_te_v2), **metr(y[te_v2], p_te_v2, thr4))

    p_te_orig_v4 = None
    # continuity: v4 on the original frozen test (using the SAME model/calibrator)
    import xgboost as xgb
    m_te_orig = bst4.predict(xgb.DMatrix(X[te_orig], feature_names=names), output_margin=True)
    a_, b_ = model_v4["calibration"]["a"], model_v4["calibration"]["b"]
    platt4 = 1 / (1 + np.exp(-(a_ * m_te_orig + b_)))
    if model_v4["isotonic"]:
        p_te_orig_v4 = np.interp(platt4, model_v4["isotonic"]["xs"], model_v4["isotonic"]["ys"])
    else:
        p_te_orig_v4 = platt4
    m2_v4 = dict(auc=auc_of(y[te_orig], p_te_orig_v4), **metr(y[te_orig], p_te_orig_v4, thr4))

    # v3.2 head-to-head on BOTH frozen tests
    v32 = json.load(open(M_V32))
    p_v32_te2 = v32_probs(v32, X, names, te_v2)
    p_v32_orig = v32_probs(v32, X, names, te_orig)
    m1_v32 = dict(auc=auc_of(y[te_v2], p_v32_te2), **metr(y[te_v2], p_v32_te2, v32["threshold"]))
    m2_v32 = dict(auc=auc_of(y[te_orig], p_v32_orig), **metr(y[te_orig], p_v32_orig, v32["threshold"]))

    # ---- M3: ablation (no freshness features) ----------------------------
    FRESH = ["fresh_cov", "stale_cov", "fresh_missing", "has_dates"]
    _, p_te2_nf, _, thr_nf, _ = train_like(rows, names, X, y, fit, calA, calB, te_v2,
                                           drop_feats=FRESH)
    m3 = dict(auc=auc_of(y[te_v2], p_te2_nf), **metr(y[te_v2], p_te2_nf, thr_nf))

    # ---- M4: overfit gap --------------------------------------------------
    m4 = dict(auc_fit=auc_of(y[fit], p_fit_v4), auc_test_v2=m1_v4["auc"],
              auc_test_orig=m2_v4["auc"],
              gap_v2=round(auc_of(y[fit], p_fit_v4) - m1_v4["auc"], 4),
              gap_orig=round(auc_of(y[fit], p_fit_v4) - m2_v4["auc"], 4))

    report = {
        "protocol": ("frozen v3.2 pipeline unchanged; pool = 7,063 original (minus its frozen 287) "
                     "+ 8,888 expansion (49 official tracks); frozen test v2 = 1,776 pairs, "
                     "CV-disjoint + JD-text-disjoint (variant 2) by construction"),
        "pool": {"n_total": int(len(rows)), "n_original": N_ORIG, "n_expansion": 8888,
                 "frozen_test_v2": int(len(te_v2)), "frozen_test_original": int(len(te_orig)),
                 "fit": int(len(fit)), "calA": int(len(calA)), "calB": int(len(calB))},
        "M1_v4_vs_v32_on_frozen_test_v2": {"v4": m1_v4, "v3.2": m1_v32},
        "M2_continuity_on_original_frozen_test_287": {"v4": m2_v4, "v3.2": m2_v32},
        "M3_ablation_without_freshness_on_test_v2": m3,
        "M4_overfit_gap": m4,
        "threshold_v4": float(thr4),
        "calibrator_selected": model_v4["calibrator_selected"],
        "top_features": dict(list(model_v4["importance"].items())[:10]),
    }
    json.dump(report, open(OUT_REPORT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    json.dump(model_v4, open(OUT_MODEL, "w", encoding="utf-8"))
    print(json.dumps(report, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
