#!/usr/bin/env python3
"""
train-model.py — train a light XGBoost on the features exported by evaluate-and-features.ts
and write model.json that xgb-inference.ts can run (no Python at serving time).

    pip install xgboost scikit-learn numpy
    python train-model.py features.jsonl model.json

Method follows the ontology paper's protocol:
  * DOUBLE-DISJOINT split: candidates and jobs are partitioned independently;
    a pair is kept only if both sides are in the same partition (no CV/JD leaks into test).
  * train partition -> fit / calibration / threshold-validation subsets
  * sigmoid (Platt) calibration, threshold = max F1 on the threshold subset
  * abstain band = widest-needed margin around the threshold so that confident
    predictions reach TARGET_ACC on validation
"""
import json
import random
import sys
from collections import defaultdict

import numpy as np

SEED = 42
TARGET_ACC = 0.85          # accuracy wanted on non-abstained predictions
MIN_COVERAGE = 0.5         # never abstain on more than 50% of cases


# ---------------------------------------------------------------- tree walking
def walk_tree(node, x, names):
    """Mirror of the TypeScript traversal. XGBoost: go 'yes' branch when x < split_condition."""
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        if v is None or (isinstance(v, float) and np.isnan(v)):
            nxt = node["missing"]
        else:
            nxt = node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"]
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def margin_from_dump(trees, x, names):
    return float(sum(walk_tree(t, x, names) for t in trees))


# ---------------------------------------------------------------- data / splits
def load(path):
    rows = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
    names = list(rows[0]["features"].keys())
    X = np.array([[r["features"][n] for n in names] for r in rows], dtype=np.float32)
    y = np.array([r["label"] for r in rows], dtype=np.int32)
    return rows, names, X, y


def split_ids(ids, fracs, rng):
    ids = sorted(set(ids))
    rng.shuffle(ids)
    out, start = [], 0
    for f in fracs[:-1]:
        k = int(round(len(ids) * f))
        out.append(set(ids[start:start + k]))
        start += k
    out.append(set(ids[start:]))
    return out


def double_disjoint(rows, rng):
    cv_tr, cv_te = split_ids([r["cv_id"] for r in rows], [0.8, 0.2], rng)
    jd_tr, jd_te = split_ids([r["jd_id"] for r in rows], [0.8, 0.2], rng)
    train = [i for i, r in enumerate(rows) if r["cv_id"] in cv_tr and r["jd_id"] in jd_tr]
    test = [i for i, r in enumerate(rows) if r["cv_id"] in cv_te and r["jd_id"] in jd_te]
    return train, test


def best_f1_threshold(y, p):
    best = (0.5, -1.0)
    for t in np.arange(0.05, 0.96, 0.01):
        pred = p >= t
        tp = int(np.sum(pred & (y == 1))); fp = int(np.sum(pred & (y == 0))); fn = int(np.sum(~pred & (y == 1)))
        f1 = 2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0.0
        if f1 > best[1]:
            best = (float(t), f1)
    return best


def abstain_band(y, p, thr):
    for d in np.arange(0.0, 0.31, 0.01):
        keep = np.abs(p - thr) > d
        if keep.sum() == 0:
            break
        if keep.mean() < MIN_COVERAGE:
            return float(max(d - 0.01, 0.0))
        if np.mean((p[keep] >= thr) == (y[keep] == 1)) >= TARGET_ACC:
            return float(d)
    return 0.1             # fallback if the target accuracy is never reached


def report(y, p, thr, tag):
    from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
    pred = (p >= thr).astype(int)
    m = dict(
        accuracy=accuracy_score(y, pred), precision=precision_score(y, pred, zero_division=0),
        recall=recall_score(y, pred, zero_division=0), f1=f1_score(y, pred, zero_division=0),
        auc=roc_auc_score(y, p) if len(set(y)) > 1 else float("nan"),
    )
    print(f"[{tag}] " + "  ".join(f"{k}={v:.3f}" for k, v in m.items()))
    return {k: round(float(v), 4) for k, v in m.items()}


# ---------------------------------------------------------------- main
def train(features_path, out_path):
    import xgboost as xgb
    from sklearn.linear_model import LogisticRegression

    rng = random.Random(SEED)
    rows, names, X, y = load(features_path)
    tr_idx, te_idx = double_disjoint(rows, rng)
    print(f"pairs={len(rows)}  train-partition={len(tr_idx)}  test-partition={len(te_idx)} (mixed pairs dropped)")
    if len(tr_idx) < 200 or len(te_idx) < 50:
        print("WARNING: very small split — results will be unreliable. Use more labelled pairs.")

    # inside the train partition: fit 70% / calibration 15% / threshold 15%, grouped by candidate
    by_cv = defaultdict(list)
    for i in tr_idx:
        by_cv[rows[i]["cv_id"]].append(i)
    fit_cv, cal_cv, thr_cv = split_ids(list(by_cv), [0.7, 0.15, 0.15], rng)
    pick = lambda s: np.array([i for c in s for i in by_cv[c]])
    fit, cal, thr_set, te = pick(fit_cv), pick(cal_cv), pick(thr_cv), np.array(te_idx)
    for nm, arr in (("fit", fit), ("cal", cal), ("thr", thr_set), ("test", te)):
        if len(set(y[arr])) < 2:
            sys.exit(f"subset '{nm}' has a single class — need more/varied data")

    params = dict(
        objective="binary:logistic", eval_metric="auc", tree_method="hist",
        max_depth=4, eta=0.05, subsample=0.9, colsample_bytree=0.8, min_child_weight=2,
        reg_lambda=5.0, gamma=0.5, base_score=0.5, seed=SEED,        # base_score 0.5 => base margin 0
        scale_pos_weight=float((y[fit] == 0).sum()) / max(1, float((y[fit] == 1).sum())),
    )
    dfit = xgb.DMatrix(X[fit], label=y[fit], feature_names=names)
    bst = xgb.train(params, dfit, num_boost_round=250)

    margin = lambda idx: bst.predict(xgb.DMatrix(X[idx], feature_names=names), output_margin=True)
    cal_lr = LogisticRegression(C=1e6).fit(margin(cal).reshape(-1, 1), y[cal])
    a, b = float(cal_lr.coef_[0][0]), float(cal_lr.intercept_[0])
    proba = lambda m: 1.0 / (1.0 + np.exp(-(a * m + b)))

    thr, _ = best_f1_threshold(y[thr_set], proba(margin(thr_set)))
    band = abstain_band(y[thr_set], proba(margin(thr_set)), thr)

    p_te = proba(margin(te))
    metrics = report(y[te], p_te, thr, "TEST (double-disjoint)")
    keep = np.abs(p_te - thr) > band
    if keep.any():
        acc = float(np.mean((p_te[keep] >= thr) == (y[te][keep] == 1)))
        print(f"abstain band ±{band:.2f}: answers {keep.mean():.0%} of cases, accuracy on those = {acc:.3f}")
        metrics.update(abstain_coverage=round(float(keep.mean()), 3), accuracy_when_answering=round(acc, 3))

    # ---- export + parity self-check (Python tree-walk must equal xgboost margins)
    trees = [json.loads(t) for t in bst.get_dump(dump_format="json")]
    sample = te[:200]
    ref = margin(sample)
    mine = np.array([margin_from_dump(trees, list(map(float, X[i])), names) for i in sample])
    diff = float(np.max(np.abs(ref - mine)))
    print(f"export parity max|diff| = {diff:.2e}")
    assert diff < 1e-3, "exported trees do not reproduce xgboost — check xgboost version / dump format"

    gain = bst.get_score(importance_type="gain")
    out = dict(
        version="xgb-" + str(xgb.__version__), feature_names=names, base_margin=0.0, trees=trees,
        calibration=dict(a=a, b=b), threshold=thr, abstain=dict(low=max(0.0, thr - band), high=min(1.0, thr + band)),
        metrics=metrics, importance={k: round(float(v), 3) for k, v in sorted(gain.items(), key=lambda kv: -kv[1])},
    )
    json.dump(out, open(out_path, "w", encoding="utf-8"))
    print("top features:", list(out["importance"].items())[:6])
    print("model ->", out_path)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: python train-model.py features.jsonl model.json")
    train(sys.argv[1], sys.argv[2])
