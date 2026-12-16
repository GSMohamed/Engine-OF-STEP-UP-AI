"""P8 — train v6: same frozen protocol as v5, PLUS sample weights that
break the routing-feature dominance the live cross-track tests exposed.

Diagnosis (data/results/p8_live20.json + model_v5 importance):
  * 53.6% of v5's gain importance sits in the 4 routing features
    (route_norm alone 31.9%), because label-by-design pairs (JD track ==
    CV track BY CONSTRUCTION for POS, near-miss families for HN) make the
    router nearly a label oracle IN-DISTRIBUTION.
  * On realistic, differently-phrased CV/JD pairs (the 20 live cases) the
    router misroutes (rank 5-14) and drags correct evidence features down:
    3/20 hard disagreements (BI dev 'match', bootcamper 'match', real
    GenAI engineer 'no_match').

Fix (pre-registered BEFORE measuring v6 on any test):
  * Same slices, seeds, params, Platt->isotonic selection, threshold search.
  * Sample weights in the XGBoost fit: realistic-pairs rows (gold274 +
    benchmark_tech) get WEIGHT_W (4.0); label-by-design rows keep weight 1.
    This makes the router's in-distribution shortcut 4x more expensive to
    exploit than learning the evidence features (req_cov, years, listed,
    unverified) that generalize across phrasings.
  * The 4 routing features STAY in the matrix (they carry real signal:
    route_norm AUC 0.7348 for route_cos etc.) — we only rebalance how much
    the model may lean on them.

Measurements (one-shot, on frozen tests only):
  M1 v6 vs v5 on frozen test v2 (1,776)   M2 v6 vs v5 on original frozen 287
  M3 route-feature importance share       M4 overfit gap

Outputs: engine/model_v6.json + data/results/p8_train_v6.json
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

FEATS_V5 = "/home/z/my-project/engine/features_v5.jsonl"
FEATS_V32 = "/home/z/my-project/engine/features_v32.jsonl"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
M_V5 = "/home/z/my-project/engine/model_v5.json"
OUT_MODEL = "/home/z/my-project/engine/model_v6.json"
OUT_REPORT = "/home/z/my-project/data/results/p8_train_v6.json"
SEED = 42
N_ORIG = 7063
ROUTE_FEATS = ["route_norm", "route_rank", "route_cos", "route_jdconf"]
REALISTIC_PROV = {"gold274", "benchmark_tech"}
WEIGHT_W = 4.0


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


def auc_of(y, p):
    order = np.argsort(p)
    r = np.empty(len(p)); r[order] = np.arange(1, len(p) + 1)
    n1 = int((y == 1).sum()); n0 = len(y) - n1
    d = (r[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0) if n1 and n0 else 0.0
    return float(d)


def metr(yy, pp, thr):
    pred = (pp >= thr).astype(int)
    tp = int(((pred == 1) & (yy == 1)).sum()); fp = int(((pred == 1) & (yy == 0)).sum())
    fn = int(((pred == 0) & (yy == 1)).sum()); tn = int(((pred == 0) & (yy == 0)).sum())
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    return dict(n=int(len(yy)), accuracy=round((tp + tn) / max(1, len(yy)), 4),
                precision=round(prec, 4), recall=round(rec, 4), f1=round(f1, 4))


def train_v6(rows, names, X, y, w, idx_fit, idx_calA, idx_calB, idx_te):
    import xgboost as xgb
    from sklearn.linear_model import LogisticRegression
    from sklearn.isotonic import IsotonicRegression
    params = dict(
        objective="binary:logistic", eval_metric="auc", tree_method="hist",
        max_depth=4, eta=0.05, subsample=0.9, colsample_bytree=0.8, min_child_weight=2,
        reg_lambda=5.0, gamma=0.5, base_score=0.5, seed=SEED,
        scale_pos_weight=float((y[idx_fit] == 0).sum()) / max(1, float((y[idx_fit] == 1).sum())),
    )
    dfit = xgb.DMatrix(X[idx_fit], label=y[idx_fit], weight=w[idx_fit], feature_names=names)
    bst = xgb.train(params, dfit, num_boost_round=250)
    margin = lambda idx: bst.predict(xgb.DMatrix(X[idx], feature_names=names), output_margin=True)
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
        version="xgb-p8-v6",
        feature_names=names, base_margin=0.0,
        trees=[json.loads(t) for t in bst.get_dump(dump_format="json")],
        calibration=dict(a=a, b=b), threshold=thr,
        abstain=dict(low=max(0, thr - 0.1), high=min(1, thr + 0.1)),
        metrics={**metr(y[idx_te], p_te, thr), "auc": round(auc_of(y[idx_te], p_te), 4)},
        importance={k: round(float(v), 3) for k, v in sorted(bst.get_score(importance_type="gain").items(), key=lambda kv: -kv[1])},
        calibrator_selected="platt+isotonic" if use_iso else "platt-only",
        isotonic=dict(xs=[float(v) for v in xs], ys=[float(v) for v in ys2]) if use_iso else None,
        sample_weights=dict(realistic_rows=list(REALISTIC_PROV), weight=WEIGHT_W,
                            n_weighted=int(w[idx_fit][w[idx_fit] > 1].sum() / (WEIGHT_W - 1)) if len(idx_fit) else 0),
    )
    return model, p_te, p_fit, thr, bst


def main():
    # ---- slices: EXACTLY train_v5.py --------------------------------------
    rows32, _, _, _ = load(FEATS_V32)
    rng = random.Random(SEED)
    _, te32 = double_disjoint(rows32, rng)
    te_orig = np.array(te32)
    print(f"original frozen test reproduced: {len(te_orig)} pairs (documented: 287)")

    rows, names, X, y = load(FEATS_V5)
    assert len(rows) == N_ORIG + 8888
    pairs = json.load(open(PAIRS_V4, encoding="utf-8"))
    assert len(pairs) == len(rows)

    exp_idx = np.arange(N_ORIG, len(rows))
    hints = [p.get("split_hint") for p in pairs[N_ORIG:]]
    te_v2 = exp_idx[[i for i, h in enumerate(hints) if h == "test"]]
    tr_exp = exp_idx[[i for i, h in enumerate(hints) if h != "test"]]

    te2_cvs = set(rows[i]["cv_id"] for i in te_v2)
    train_part = np.array([i for i in sorted(list(set(range(N_ORIG)) - set(te_orig.tolist())) + tr_exp.tolist())
                           if rows[i]["cv_id"] not in te2_cvs])
    print(f"train pool: {len(train_part)} rows")
    fit, calA, calB = double_disjoint_inner(rows, train_part, random.Random(SEED))
    print(f"inner JD-disjoint: fit={len(fit)} calA={len(calA)} calB={len(calB)}")

    # leak checks (same as v5)
    fit_jds = set(rows[i]["jd_id"] for i in fit)
    assert not any(rows[i]["jd_id"] in fit_jds for i in list(calA) + list(calB)), "inner leak"
    assert not set(te_v2.tolist()) & set(fit.tolist()), "test v2 leak into fit"
    assert not set(te_orig.tolist()) & set(fit.tolist()), "original test leak into fit"
    fit_cvs = set(rows[i]["cv_id"] for i in fit)
    assert not any(rows[i]["cv_id"] in fit_cvs for i in te_v2), "test v2 CV leak into fit"
    print("leak checks: OK (JD, CV, both tests)")

    # ---- sample weights: realistic rows weigh WEIGHT_W ---------------------
    w = np.ones(len(rows))
    n_real = 0
    for i, p in enumerate(pairs):
        if p.get("provenance") in REALISTIC_PROV:
            w[i] = WEIGHT_W
            n_real += 1
    print(f"weighted rows (gold274+benchmark_tech x{WEIGHT_W}): {n_real}")

    model_v6, p_te_v2, p_fit_v6, thr6, bst6 = train_v6(rows, names, X, y, w, fit, calA, calB, te_v2)
    m1_v6 = dict(auc=auc_of(y[te_v2], p_te_v2), **metr(y[te_v2], p_te_v2, thr6))

    import xgboost as xgb  # noqa: N813
    m_te_orig = bst6.predict(xgb.DMatrix(X[te_orig], feature_names=names), output_margin=True)
    a_, b_ = model_v6["calibration"]["a"], model_v6["calibration"]["b"]
    platt6 = 1 / (1 + np.exp(-(a_ * m_te_orig + b_)))
    if model_v6["isotonic"]:
        p_te_orig_v6 = np.interp(platt6, model_v6["isotonic"]["xs"], model_v6["isotonic"]["ys"])
    else:
        p_te_orig_v6 = platt6
    m2_v6 = dict(auc=auc_of(y[te_orig], p_te_orig_v6), **metr(y[te_orig], p_te_orig_v6, thr6))

    # ---- v5 baselines on the same rows -------------------------------------
    v5 = json.load(open(M_V5))
    names5 = v5["feature_names"]
    p_v5_te2 = model_probs(v5, X[te_v2], names5)
    p_v5_orig = model_probs(v5, X[te_orig], names5)
    m1_v5 = dict(auc=auc_of(y[te_v2], p_v5_te2), **metr(y[te_v2], p_v5_te2, v5["threshold"]))
    m2_v5 = dict(auc=auc_of(y[te_orig], p_v5_orig), **metr(y[te_orig], p_v5_orig, v5["threshold"]))

    # ---- M3: route share -----------------------------------------------------
    def route_share(imp):
        tot = sum(imp.values())
        return round(sum(imp.get(k, 0) for k in ROUTE_FEATS) / tot, 4) if tot else 0.0
    m3 = {"v5_route_gain_share": route_share(v5["importance"]),
          "v6_route_gain_share": route_share(model_v6["importance"]),
          "v6_top_features": dict(list(sorted(model_v6["importance"].items(), key=lambda kv: -kv[1]))[:12])}

    # ---- M4: overfit gap -----------------------------------------------------
    m4 = {"auc_fit": round(auc_of(y[fit], p_fit_v6), 4),
          "auc_test_v2": round(m1_v6["auc"], 4), "auc_test_orig": round(m2_v6["auc"], 4),
          "gap_v2": round(auc_of(y[fit], p_fit_v6) - m1_v6["auc"], 4),
          "gap_orig": round(auc_of(y[fit], p_fit_v6) - m2_v6["auc"], 4)}

    json.dump(model_v6, open(OUT_MODEL, "w"), separators=(",", ":"))
    report = dict(
        protocol="frozen v5 pipeline; ONLY change: sample weights (gold274+benchmark_tech rows x4.0) "
                 "to break the routing-feature shortcut exposed by the live 20-case audit",
        pool=dict(n_total=len(rows), fit=len(fit), calA=len(calA), calB=len(calB),
                 test_v2=len(te_v2), test_orig=len(te_orig), weighted_realistic=n_real),
        M1_on_frozen_test_v2=dict(v6=m1_v6, v5=m1_v5),
        M2_on_original_frozen_test_287=dict(v6=m2_v6, v5=m2_v5),
        M3_route_share=m3,
        M4_overfit_gap=m4,
        threshold_v6=thr6,
        calibrator=model_v6["calibrator_selected"],
    )
    json.dump(report, open(OUT_REPORT, "w"), indent=1)
    print(json.dumps(report, indent=1)[:2400])
    print(f"\n-> {OUT_MODEL} and {OUT_REPORT}")


if __name__ == "__main__":
    main()
