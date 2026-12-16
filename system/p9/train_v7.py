"""P9 — train v7: the REAL-DATA model (v6 pool + human-annotated rjf rows).

Pre-registered design (decided BEFORE any measurement):

  * Pool = the ENTIRE v5/v6 pool (15,951 rows: 7,063 original + 8,888
    expansion — slices unchanged) PLUS the real-data rows
    (2,671 fit + 572 calA + 573 calB from cnamuangtoun/resume-job-description-fit,
    human-annotated, tech-strict, binary labels).
  * The rjf real-test (1,096 rows) is FROZEN: never in fit, never in
    calibration, never used for threshold search.
  * Sample weights: real-data rows get REAL_W=3.0 (they are actual human
    hiring judgements on actual resumes and JDs — the closest thing to
    ground truth we have); synthetic/expansion rows keep the v6 scheme
    (gold274+benchmark_tech x4); original rows weight 1.
    Rationale: v6 showed that letting label-by-design data dominate makes
    the model over-trust the router; real data is the antidote and gets a
    premium.
  * SAME XGBoost params/seed/rounds as v5/v6 (frozen protocol). Platt on
    calA(all sources), isotonic selection on calB halves, threshold on calB.
  * One-shot measurement on THREE frozen tests:
      M1 frozen test v2 (1,776)     — comparability with P7/P8
      M2 original frozen 287         — human-labeled original data
      M3 rjf real-test (1,096)      — REAL-WORLD resumes x JDs, human labels
    plus v6/v5 baselines on each.

Outputs: engine/model_v7.json + data/results/p9_train_v7.json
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
FEATS_REAL = "/home/z/my-project/engine/features_real_v5.jsonl"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
M_V6 = "/home/z/my-project/engine/model_v6.json"
M_V5 = "/home/z/my-project/engine/model_v5.json"
OUT_MODEL = "/home/z/my-project/engine/model_v7.json"
OUT_REPORT = "/home/z/my-project/data/results/p9_train_v7.json"
SEED = 42
N_ORIG = 7063
REALISTIC_PROV = {"gold274", "benchmark_tech"}
WEIGHT_W = 4.0     # v6 scheme for synthetic-realistic rows
REAL_W = 3.0       # P9 premium for human-annotated real rows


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
    if not n1 or not n0:
        return 0.0
    return float((r[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def metr(yy, pp, thr):
    pred = (pp >= thr).astype(int)
    tp = int(((pred == 1) & (yy == 1)).sum()); fp = int(((pred == 1) & (yy == 0)).sum())
    fn = int(((pred == 0) & (yy == 1)).sum()); tn = int(((pred == 0) & (yy == 0)).sum())
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    return dict(n=int(len(yy)), accuracy=round((tp + tn) / max(1, len(yy)), 4),
                precision=round(prec, 4), recall=round(rec, 4), f1=round(f1, 4))


def train_v7(names, X, y, w, idx_fit, idx_calA, idx_calB):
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
    m_calA, m_calB = margin(idx_calA), margin(idx_calB)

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
    calB_cvs = sorted(set(rows_cv[idx_calB]))
    rng_h.shuffle(calB_cvs)
    half = set(calB_cvs[: len(calB_cvs) // 2])
    iso_fit = np.array([i for i in idx_calB if rows_cv[i] in half])
    iso_val = np.array([i for i in idx_calB if rows_cv[i] not in half])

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

    def probs_of(idx):
        m = margin(idx)
        return np.interp(platt(m), xs, ys2) if use_iso else platt(m)

    model = dict(
        version="xgb-p9-v7",
        feature_names=names, base_margin=0.0,
        trees=[json.loads(t) for t in bst.get_dump(dump_format="json")],
        calibration=dict(a=a, b=b), threshold=thr,
        abstain=dict(low=max(0, thr - 0.1), high=min(1, thr + 0.1)),
        metrics={},
        importance={k: round(float(v), 3) for k, v in sorted(bst.get_score(importance_type="gain").items(), key=lambda kv: -kv[1])},
        calibrator_selected="platt+isotonic" if use_iso else "platt-only",
        isotonic=dict(xs=[float(v) for v in xs], ys=[float(v) for v in ys2]) if use_iso else None,
        sample_weights=dict(synthetic_realistic=list(REALISTIC_PROV), synthetic_w=WEIGHT_W,
                            real_data_w=REAL_W, provenance="cnamuangtoun/resume-job-description-fit"),
    )
    return model, probs_of, thr, bst


def main():
    # ---- old pool (exactly as v6) -----------------------------------------
    rows32, _, _, _ = load(FEATS_V32)
    rng = random.Random(SEED)
    _, te32 = double_disjoint(rows32, rng)
    te_orig = np.array(te32)

    rows, names, X, y = load(FEATS_V5)
    pairs = json.load(open(PAIRS_V4, encoding="utf-8"))
    exp_idx = np.arange(N_ORIG, len(rows))
    hints = [p.get("split_hint") for p in pairs[N_ORIG:]]
    te_v2 = exp_idx[[i for i, h in enumerate(hints) if h == "test"]]
    tr_exp = exp_idx[[i for i, h in enumerate(hints) if h != "test"]]

    te2_cvs = set(rows[i]["cv_id"] for i in te_v2)
    train_part = np.array([i for i in sorted(list(set(range(N_ORIG)) - set(te_orig.tolist())) + tr_exp.tolist())
                           if rows[i]["cv_id"] not in te2_cvs])
    fit_old, calA_old, calB_old = double_disjoint_inner(rows, train_part, random.Random(SEED))

    # ---- real rows ---------------------------------------------------------
    real_rows = []
    for l in open(FEATS_REAL, encoding="utf-8"):
        if l.strip():
            real_rows.append(json.loads(l))
    slices = {r["cv_id"]: r["slice"] for r in real_rows}
    real_fit = np.array([len(rows) + i for i, r in enumerate(real_rows) if r["slice"] == "fit"])
    real_calA = np.array([len(rows) + i for i, r in enumerate(real_rows) if r["slice"] == "calA"])
    real_calB = np.array([len(rows) + i for i, r in enumerate(real_rows) if r["slice"] == "calB"])
    real_test = np.array([len(rows) + i for i, r in enumerate(real_rows) if r["slice"] == "real_test"])
    print(f"real rows: fit={len(real_fit)} calA={len(real_calA)} calB={len(real_calB)} frozen-test={len(real_test)}")

    # ---- merged matrix -------------------------------------------------------
    Xr = np.array([[r["features"][n] for n in names] for r in real_rows], dtype=np.float32)
    yr = np.array([r["label"] for r in real_rows], dtype=np.float32)
    X = np.vstack([X, Xr]); y = np.concatenate([y, yr])
    global rows_cv
    rows_cv = np.array([r["cv_id"] for r in rows] + [r["cv_id"] for r in real_rows])

    # ---- weights --------------------------------------------------------------
    w = np.ones(len(y))
    for i, p in enumerate(pairs):
        if p.get("provenance") in REALISTIC_PROV:
            w[i] = WEIGHT_W
    for i in range(len(real_fit) + len(real_calA) + len(real_calB) + len(real_test)):
        w[len(rows) + i] = REAL_W

    # ---- slices: fit/calA/calB from BOTH sources; all three tests frozen -----
    fit = np.concatenate([fit_old, real_fit])
    calA = np.concatenate([calA_old, real_calA])
    calB = np.concatenate([calB_old, real_calB])
    print(f"merged: fit={len(fit)} calA={len(calA)} calB={len(calB)}")

    # leak checks
    assert not set(te_v2.tolist()) & set(fit.tolist())
    assert not set(te_orig.tolist()) & set(fit.tolist())
    assert not set(real_test.tolist()) & set(fit.tolist())
    assert not (set(real_test.tolist()) & (set(calA.tolist()) | set(calB.tolist())))
    fit_cvs = set(rows_cv[i] for i in fit)
    assert not any(rows_cv[i] in fit_cvs for i in te_v2), "test v2 CV leak"
    assert not any(rows_cv[i] in fit_cvs for i in real_test), "real test CV leak"
    print("leak checks: OK")

    model_v7, probs_of, thr7, _ = train_v7(names, X, y, w, fit, calA, calB)

    # ---- measurements (one-shot) ----------------------------------------------
    p_v2, p_orig = probs_of(te_v2), probs_of(te_orig)
    p_real = probs_of(real_test)
    m1 = dict(auc=auc_of(y[te_v2], p_v2), **metr(y[te_v2], p_v2, thr7))
    m2 = dict(auc=auc_of(y[te_orig], p_orig), **metr(y[te_orig], p_orig, thr7))
    m3 = dict(auc=auc_of(y[real_test], p_real), **metr(y[real_test], p_real, thr7))

    v6 = json.load(open(M_V6)); v5 = json.load(open(M_V5))
    p_v6_v2 = model_probs(v6, X[te_v2], names)
    p_v6_orig = model_probs(v6, X[te_orig], names)
    p_v6_real = model_probs(v6, X[real_test], names)
    m1_v6 = dict(auc=auc_of(y[te_v2], p_v6_v2), **metr(y[te_v2], p_v6_v2, v6["threshold"]))
    m2_v6 = dict(auc=auc_of(y[te_orig], p_v6_orig), **metr(y[te_orig], p_v6_orig, v6["threshold"]))
    m3_v6 = dict(auc=auc_of(y[real_test], p_v6_real), **metr(y[real_test], p_v6_real, v6["threshold"]))
    p_v5_real = model_probs(v5, X[real_test], names)
    m3_v5 = dict(auc=auc_of(y[real_test], p_v5_real), **metr(y[real_test], p_v5_real, v5["threshold"]))

    # overfit gap
    p_fit = probs_of(fit)
    m4 = dict(auc_fit=round(auc_of(y[fit], p_fit), 4),
              auc_test_v2=round(m1["auc"], 4), auc_test_orig=round(m2["auc"], 4),
              auc_test_real=round(m3["auc"], 4))

    model_v7["metrics"] = {**metr(y[te_v2], p_v2, thr7), "auc": round(auc_of(y[te_v2], p_v2), 4)}
    model_v7["metrics_real_test"] = {**metr(y[real_test], p_real, thr7), "auc": round(auc_of(y[real_test], p_real), 4)}
    json.dump(model_v7, open(OUT_MODEL, "w"), separators=(",", ":"))

    report = dict(
        protocol="frozen v6 protocol + REAL human-annotated rows (rjf) at weight 3.0; "
                 "rjf real-test (1,096) frozen; one-shot measurement on three frozen tests",
        pool=dict(n_old=len(rows), n_real=len(real_rows),
                  fit=len(fit), calA=len(calA), calB=len(calB),
                  test_v2=len(te_v2), test_orig=len(te_orig), test_real=len(real_test)),
        M1_on_frozen_test_v2=dict(v7=m1, v6=m1_v6),
        M2_on_original_frozen_287=dict(v7=m2, v6=m2_v6),
        M3_on_real_rjf_test=dict(v7=m3, v6=m3_v6, v5=m3_v5),
        M4_overfit=m4,
        threshold_v7=thr7,
        calibrator=model_v7["calibrator_selected"],
        top_features=dict(list(model_v7["importance"].items())[:12]),
    )
    json.dump(report, open(OUT_REPORT, "w"), indent=1)
    print(json.dumps(report, indent=1)[:3000])


if __name__ == "__main__":
    main()
