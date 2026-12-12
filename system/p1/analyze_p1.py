"""P1 analysis — McNemar (old vs new model) + per-track thresholds with
Bayesian shrinkage (the roadmap's P1 deliverables on the SAME protocol).

Everything is computed on the double-disjoint TEST partition only (indices
reproduced with the same seed/logic as train-model.py — deterministic).
"""
import json
import random
import sys
from collections import defaultdict

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
double_disjoint, load = _tm.double_disjoint, _tm.load


def walk(node, x, names):
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
            node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def probas(model, X, names):
    m = model["feature_names"]
    assert m == names, "feature mismatch"
    margins = np.array([
        sum(walk(t, list(map(float, x)), names) for t in model["trees"]) for x in X])
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    return 1.0 / (1.0 + np.exp(-(a * margins + b)))


def main():
    rng = random.Random(42)
    rows, names, X, y = load("/home/z/my-project/engine/features_v2.jsonl")
    pairs = json.load(open("/home/z/my-project/engine/pairs_v2.json"))
    tr, te = double_disjoint(rows, rng)
    te = np.array(te)

    v1 = json.load(open("/home/z/my-project/engine/model_v1_backup.json"))
    v2 = json.load(open("/home/z/my-project/engine/model_v2_p1.json"))
    p1, p2 = probas(v1, X[te], names), probas(v2, X[te], names)
    yte = y[te]
    t1, t2 = v1["threshold"], v2["threshold"]
    pred1, pred2 = (p1 >= t1).astype(int), (p2 >= t2).astype(int)

    # ---- McNemar (exact, on discordant pairs) ----
    b01 = int(np.sum((pred1 == yte) & (pred2 != yte)))   # v1 right, v2 wrong
    b10 = int(np.sum((pred1 != yte) & (pred2 == yte)))   # v1 wrong, v2 right
    from math import comb
    n = b01 + b10
    p_value = sum(comb(n, k) for k in range(0, min(b01, b10) + 1)) / 2 ** n * 2 if n else 1.0
    p_value = min(1.0, p_value)

    def metr(pred, p):
        tp = int(np.sum((pred == 1) & (yte == 1))); fp = int(np.sum((pred == 1) & (yte == 0)))
        fn = int(np.sum((pred == 0) & (yte == 1))); tn = int(np.sum((pred == 0) & (yte == 0)))
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        return {"accuracy": round((tp + tn) / len(yte), 4), "precision": round(prec, 4),
                "recall": round(rec, 4),
                "f1": round(2 * prec * rec / (prec + rec), 4) if prec + rec else 0.0,
                "n": int(len(yte))}

    from sklearn.metrics import roc_auc_score
    out = {
        "test_partition": {"n": int(len(te))},
        "v1_current_model": {**metr(pred1, p1), "auc": round(float(roc_auc_score(yte, p1)), 4),
                              "threshold": t1},
        "v2_p1_model": {**metr(pred2, p2), "auc": round(float(roc_auc_score(yte, p2)), 4),
                         "threshold": t2},
        "mcnemar": {"v1_right_v2_wrong": b01, "v1_wrong_v2_right": b10,
                    "exact_p_value": round(p_value, 6),
                    "significant_at_0.05": p_value < 0.05},
    }

    # ---- per-track thresholds with Bayesian shrinkage ----
    # per cv_category (the P1 'track' proxy; the 49 official tracks arrive
    # with features v2 track labels in the next P1 session)
    K = 20  # shrinkage strength: category needs ~K pairs before its own data dominates
    global_thr = t2
    p_by_row = {i: float(p2[k]) for k, i in enumerate(te)}
    by_cat = defaultdict(lambda: {"y": [], "p": []})
    for i in te:
        pr = pairs[i]
        cat = pr.get("cv_category") or ("gold" if pr["provenance"] == "gold274"
                                         else "benchmark")
        by_cat[cat]["y"].append(rows[i]["label"])
        by_cat[cat]["p"].append(p_by_row[i])

    def best_f1(y, p):
        best = (0.5, -1.0)
        for t in np.arange(0.05, 0.96, 0.01):
            pred = np.array(p) >= t
            tp = int(np.sum(pred & (np.array(y) == 1)))
            fp = int(np.sum(pred & (np.array(y) == 0)))
            fn = int(np.sum(~pred & (np.array(y) == 1)))
            f1 = 2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0.0
            if f1 > best[1]:
                best = (float(t), f1)
        return best

    thr_table = {}
    for cat, d in sorted(by_cat.items()):
        n = len(d["y"])
        if n < 10 or len(set(d["y"])) < 2:
            thr_table[cat] = {"n": n, "threshold": round(global_thr, 3),
                              "rule": "global (too few pairs)"}
            continue
        raw_t, raw_f1 = best_f1(d["y"], d["p"])
        shrunk = (n * raw_t + K * global_thr) / (n + K)
        thr_table[cat] = {"n": n, "raw_threshold": round(raw_t, 3),
                          "shrunk_threshold": round(shrunk, 3), "raw_f1": round(raw_f1, 3)}
    out["per_track_thresholds_shrunk"] = thr_table

    path = "/home/z/my-project/data/results/p1_analysis.json"
    json.dump(out, open(path, "w"), ensure_ascii=False, indent=2)
    print(json.dumps(out, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
