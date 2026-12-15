"""P7-b — train v5 on the expanded pool + 4 routing features
(frozen protocol, one-shot measurement).

Protocol: IDENTICAL to train_v4.py (same slices, seeds, XGBoost params,
Platt->isotonic selection on calB-val, threshold on calB) — the ONLY change
is the feature matrix: 23 frozen v4 features + 4 deterministic routing
features (see build_features_v5.py for the leak-free router construction).

Measurements (one-shot, no re-tuning after seeing test numbers):
  M1  v5 vs v4 vs v3.2 on frozen test v2 (1,776 pairs, head-to-head)
  M2  v5 vs v4 vs v3.2 on the ORIGINAL frozen test (287, seed 42)
  M3  ablation: v5 minus the 4 routing features == the v4 protocol itself
      (identical slices/params/features) -> v4's M1/M2 numbers ARE the
      ablation; we restate them, no re-fit needed
  M4  overfit gap: fit AUC vs both test AUCs

Outputs: engine/model_v5.json + data/results/p7_train_v5.json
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
FEATS_V5 = "/home/z/my-project/engine/features_v5.jsonl"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
M_V32 = "/home/z/my-project/engine/model_v3_p4_sfd.json"
M_V4 = "/home/z/my-project/engine/model_v4.json"
OUT_MODEL = "/home/z/my-project/engine/model_v5.json"
OUT_REPORT = "/home/z/my-project/data/results/p7_train_v5.json"
SEED = 42
N_ORIG = 7063
ROUTE_FEATS = ["route_norm", "route_rank", "route_cos", "route_jdconf"]


def walk(node, x, names):
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
            node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def margin_batch(model, X, names):
    return np.array([sum(walk(t, list(map(float, x)), names) for t in model["trees"]) for x in X])


def model_probs(model, X, names):
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    m = margin_batch(model, X, names)
    platt = 1 / (1 + np.exp(-(a * m + b)))
    if model.get("isotonic"):
        xs = np.array(model["isotonic"]["xs"]); ys = np.array(model["isotonic"]["ys"])
        return np.interp(platt, xs, ys)
    return platt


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
    """Frozen v3.2/v4 training protocol over given slices; returns model dict + test probs."""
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
        version="xgb-p7-v5",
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


def main():
    # ---- slices: EXACTLY train_v4.py --------------------------------------
    rows32, _, _, _ = load(FEATS_V32)
    rng = random.Random(SEED)
    _, te32 = double_disjoint(rows32, rng)
    te_orig = np.array(te32)
    print(f"original frozen test reproduced: {len(te_orig)} pairs (documented: 287)")

    rows, names, X, y = load(FEATS_V5)
    assert len(rows) == N_ORIG + 8888
    pairs = json.load(open(PAIRS_V4, encoding="utf-8"))

    exp_idx = np.arange(N_ORIG, len(rows))
    hints = [p.get("split_hint") for p in pairs[N_ORIG:]]
    te_v2 = exp_idx[[i for i, h in enumerate(hints) if h == "test"]]
    tr_exp = exp_idx[[i for i, h in enumerate(hints) if h != "test"]]

    te2_cvs = set(rows[i]["cv_id"] for i in te_v2)
    train_part = np.array([i for i in sorted(list(set(range(N_ORIG)) - set(te_orig.tolist())) + tr_exp.tolist())
                           if rows[i]["cv_id"] not in te2_cvs])
    n_dropped = len(set(range(N_ORIG)) - set(te_orig.tolist())) + len(tr_exp) - len(train_part)
    print(f"dropped {n_dropped} train rows to keep test-v2 CVs unseen")
    fit, calA, calB = double_disjoint_inner(rows, train_part, random.Random(SEED))
    print(f"inner JD-disjoint: fit={len(fit)} calA={len(calA)} calB={len(calB)}")
    fit_jds = set(rows[i]["jd_id"] for i in fit)
    assert not any(rows[i]["jd_id"] in fit_jds for i in list(calA) + list(calB)), "inner leak"
    assert not set(te_v2.tolist()) & set(fit.tolist()), "test v2 leak into fit"
    assert not set(te_orig.tolist()) & set(fit.tolist()), "original test leak into fit"
    fit_cvs = set(rows[i]["cv_id"] for i in fit)
    assert not any(rows[i]["cv_id"] in fit_cvs for i in te_v2), "test v2 CV leak into fit"
    print("leak checks: OK (JD, CV, both tests)")

    # ---- v5 ----------------------------------------------------------------
    model_v5, p_te_v2, p_fit_v5, thr5, bst5 = train_like(rows, names, X, y, fit, calA, calB, te_v2)
    m1_v5 = dict(auc=auc_of(y[te_v2], p_te_v2), **metr(y[te_v2], p_te_v2, thr5))

    import xgboost as xgb  # noqa: N813
    m_te_orig = bst5.predict(xgb.DMatrix(X[te_orig], feature_names=names), output_margin=True)
    a_, b_ = model_v5["calibration"]["a"], model_v5["calibration"]["b"]
    platt5 = 1 / (1 + np.exp(-(a_ * m_te_orig + b_)))
    if model_v5["isotonic"]:
        p_te_orig_v5 = np.interp(platt5, model_v5["isotonic"]["xs"], model_v5["isotonic"]["ys"])
    else:
        p_te_orig_v5 = platt5
    m2_v5 = dict(auc=auc_of(y[te_orig], p_te_orig_v5), **metr(y[te_orig], p_te_orig_v5, thr5))

    # ---- baselines on the SAME rows ----------------------------------------
    v32 = json.load(open(M_V32))
    v4 = json.load(open(M_V4))
    names32 = v32["feature_names"]
    names4 = v4["feature_names"]
    sub32 = [names.index(n) for n in names32]
    sub4 = [names.index(n) for n in names4]
    p_v32_te2 = model_probs(v32, X[:, sub32], names32)[te_v2] if False else None

    # v3.2 has only the original 7,063-row space semantics BUT features_v32
    # rows == the first 7,063 of features_v4/v5 (byte order preserved) — use
    # the same approach train_v4.py used: v32_probs over the FULL matrix.
    X32 = X[:, sub32]
    p_v32_te2 = model_probs(v32, X32[te_v2], names32)
    p_v32_orig = model_probs(v32, X32[te_orig], names32)
    m1_v32 = dict(auc=auc_of(y[te_v2], p_v32_te2), **metr(y[te_v2], p_v32_te2, v32["threshold"]))
    m2_v32 = dict(auc=auc_of(y[te_orig], p_v32_orig), **metr(y[te_orig], p_v32_orig, v32["threshold"]))

    X4 = X[:, sub4]
    p_v4_te2 = model_probs(v4, X4[te_v2], names4)
    p_v4_orig = model_probs(v4, X4[te_orig], names4)
    m1_v4 = dict(auc=auc_of(y[te_v2], p_v4_te2), **metr(y[te_v2], p_v4_te2, v4["threshold"]))
    m2_v4 = dict(auc=auc_of(y[te_orig], p_v4_orig), **metr(y[te_orig], p_v4_orig, v4["threshold"]))

    # ---- M3: ablation = v4 protocol itself (stated, not refit) -------------
    m3 = ("v5 minus route_norm/route_rank/route_cos/route_jdconf == the v4 protocol on identical "
          "slices (same XGBoost params/seed) -> the ablation numbers ARE v4's M1/M2 above "
          f"(test v2 F1 {m1_v4['f1']}, original F1 {m2_v4['f1']})")

    # ---- M4: overfit gap ----------------------------------------------------
    m4 = dict(auc_fit=auc_of(y[fit], p_fit_v5), auc_test_v2=m1_v5["auc"], auc_test_orig=m2_v5["auc"],
              gap_v2=round(auc_of(y[fit], p_fit_v5) - m1_v5["auc"], 4),
              gap_orig=round(auc_of(y[fit], p_fit_v5) - m2_v5["auc"], 4))

    report = {
        "protocol": ("frozen v3.2/v4 pipeline unchanged; pool = 15,951 pairs; feature matrix = "
                     "23 frozen features + 4 deterministic routing features (build_features_v5.py); "
                     "one-shot measurement, no test-driven iteration"),
        "pool": {"n_total": int(len(rows)), "n_original": N_ORIG, "n_expansion": 8888,
                 "frozen_test_v2": int(len(te_v2)), "frozen_test_original": int(len(te_orig)),
                 "fit": int(len(fit)), "calA": int(len(calA)), "calB": int(len(calB))},
        "M1_on_frozen_test_v2": {"v5": m1_v5, "v4": m1_v4, "v3.2": m1_v32},
        "M2_on_original_frozen_test_287": {"v5": m2_v5, "v4": m2_v4, "v3.2": m2_v32},
        "M3_ablation": m3,
        "M4_overfit_gap": m4,
        "threshold_v5": float(thr5),
        "calibrator_selected": model_v5["calibrator_selected"],
        "top_features": dict(list(model_v5["importance"].items())[:12]),
    }
    json.dump(report, open(OUT_REPORT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    json.dump(model_v5, open(OUT_MODEL, "w", encoding="utf-8"))
    print(json.dumps(report, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
