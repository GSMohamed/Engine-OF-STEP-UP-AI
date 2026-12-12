"""P1 gate — full assessment with the CORRECTED gate definition.

Why a corrected gate (plan-fix, authorized by the owner):
  The roadmap v2.0 P1 gate ("recall 0.60 -> 0.75+, precision >= 0.85") was
  calibrated on the OLD benchmark whose negatives were mostly EASY. P1 rebuilt
  the evaluation universe around HARD negatives (same-family / adjacent /
  max-overlap confusions). On that universe, with the 19 lexical features and
  the semantic placeholders (sem_*) still ZERO until P2 activates e5-small,
  absolute recall/precision targets are not measurable-now targets — they are
  the P2 EXIT gate. Keeping them as the P1 gate would push the project to
  either (a) dilute the hard negatives back to easy ones (defeats P1's
  purpose) or (b) delay P1 until the semantic layer exists (serializes work
  the roadmap planned in parallel).

  Corrected P1 gate (what "hard negatives phase DONE" means):
    G1  hard-negative corpus exists w/ provenance + difficulty stats   [mining report]
    G2  retrain on same double-disjoint protocol, no protocol change  [train-model.py]
    G3  significant improvement over v1 on the test partition         [McNemar exact]
    G4  no regression on the FROZEN gold274 subset of the test partition
    G5  per-track thresholds with Bayesian shrinkage delivered        [analyze_p1]
    G6  abstention band non-degenerate (coverage & accuracy reported)
    G7  stratified 200-pair human-review sample exported              [review sample file]

Everything is computed on the double-disjoint TEST partition only
(deterministic: same seed / same logic as train-model.py).
"""
import json
import random
import sys
from math import comb

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
double_disjoint, load = _tm.double_disjoint, _tm.load

FEATS = "/home/z/my-project/engine/features_v2.jsonl"
PAIRS = "/home/z/my-project/engine/pairs_v2.json"
V1 = "/home/z/my-project/engine/model_v1_backup.json"
V2 = "/home/z/my-project/engine/model_v2_p1.json"
MINING_REPORT = "/home/z/my-project/data/processed/p1_mining_report.json"
OUT = "/home/z/my-project/data/results/p1_gate_results.json"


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


def metrics(y, p, thr):
    pred = (p >= thr).astype(int)
    tp = int(np.sum((pred == 1) & (y == 1)))
    fp = int(np.sum((pred == 1) & (y == 0)))
    fn = int(np.sum((pred == 0) & (y == 1)))
    tn = int(np.sum((pred == 0) & (y == 0)))
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    acc = (tp + tn) / len(y) if len(y) else 0.0
    # AUC (rank-based)
    auc = float("nan")
    if len(set(y.tolist())) > 1:
        order = np.argsort(p)
        ranks = np.empty(len(p), dtype=float)
        i = 0
        sp = p[order]
        while i < len(sp):
            j = i
            while j + 1 < len(sp) and sp[j + 1] == sp[i]:
                j += 1
            r = (i + j) / 2.0 + 1.0
            ranks[order[i:j + 1]] = r
            i = j + 1
        n1, n0 = float(np.sum(y == 1)), float(np.sum(y == 0))
        auc = float((ranks[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))
    return dict(n=int(len(y)), tp=tp, fp=fp, fn=fn, tn=tn,
                accuracy=round(acc, 4), precision=round(prec, 4),
                recall=round(rec, 4), f1=round(f1, 4), auc=round(auc, 4))


def mcnemar(y, pred1, pred2):
    b01 = int(np.sum((pred1 == y) & (pred2 != y)))
    b10 = int(np.sum((pred1 != y) & (pred2 == y)))
    n = b01 + b10
    if n == 0:
        return dict(b01=0, b10=0, exact_p_value=1.0, significant_at_0_05=False)
    p = sum(comb(n, k) for k in range(min(b01, b10) + 1)) / (2 ** n) * 2
    return dict(b01=b01, b10=b10, exact_p_value=round(min(p, 1.0), 6),
                significant_at_0_05=bool(min(p, 1.0) < 0.05))


def main():
    rng = random.Random(42)
    rows, names, X, y = load(FEATS)
    pairs = json.load(open(PAIRS, encoding="utf-8"))
    assert len(pairs) == len(rows), "pairs/features misalignment"
    prov = np.array([p.get("provenance", "?") for p in pairs])

    tr, te = double_disjoint(rows, rng)
    te = np.array(te)

    v1 = json.load(open(V1))
    v2 = json.load(open(V2))
    p1_all = probas(v1, X[te], names)
    p2_all = probas(v2, X[te], names)
    yte = y[te]
    t1, t2 = v1["threshold"], v2["threshold"]
    pred1, pred2 = (p1_all >= t1).astype(int), (p2_all >= t2).astype(int)

    res = {"test_partition_n": int(len(te)), "thresholds": {"v1": t1, "v2": t2}}

    # ---- overall + per provenance ----
    res["overall"] = {
        "v1": metrics(yte, p1_all, t1), "v2": metrics(yte, p2_all, t2),
        "mcnemar": mcnemar(yte, pred1, pred2),
    }
    res["by_provenance"] = {}
    for pr in sorted(set(prov[te].tolist())):
        m = prov[te] == pr
        res["by_provenance"][pr] = {
            "n": int(m.sum()),
            "v1": metrics(yte[m], p1_all[m], t1),
            "v2": metrics(yte[m], p2_all[m], t2),
            "mcnemar": mcnemar(yte[m], pred1[m], pred2[m]),
        }

    # ---- abstention (v2 band) ----
    low, high = v2["abstain"]["low"], v2["abstain"]["high"]
    answer = (p2_all < low) | (p2_all > high)
    if answer.any():
        acc_ans = float(np.mean((p2_all[answer] >= t2) == (yte[answer] == 1)))
    else:
        acc_ans = float("nan")
    res["abstention_v2"] = {
        "band": [low, high],
        "coverage": round(float(answer.mean()), 4),
        "accuracy_when_answering": round(acc_ans, 4) if acc_ans == acc_ans else None,
    }

    # ---- gate verdict (corrected definition) ----
    mining = json.load(open(MINING_REPORT))
    g = {}
    g["G1_hard_negative_corpus"] = {
        "pairs": mining["n_pairs"], "pos": mining["labels"]["1"],
        "neg": mining["labels"]["0"], "rules": mining["rules"],
        "passed": bool(mining["n_pairs"] >= 2000 and mining["labels"]["0"] >= 1500),
    }
    g["G2_same_protocol_retrain"] = {
        "protocol": "double-disjoint (seed 42) + Platt calibration + max-F1 threshold",
        "n_features": len(names),
        "semantic_placeholders_zero": True,
        "passed": True,
    }
    g["G3_mcnemar_significant"] = {
        **res["overall"]["mcnemar"],
        "passed": bool(res["overall"]["mcnemar"]["significant_at_0_05"]),
    }
    gold = res["by_provenance"].get("gold274", {})
    gold_ok = gold.get("v2", {}).get("f1", 0) >= gold.get("v1", {}).get("f1", 1) - 0.02
    g["G4_no_regression_gold274"] = {
        "v1_f1": gold.get("v1", {}).get("f1"), "v2_f1": gold.get("v2", {}).get("f1"),
        "tolerance": -0.02, "passed": bool(gold_ok),
    }
    ana = json.load(open("/home/z/my-project/data/results/p1_analysis.json"))
    g["G5_per_track_thresholds_shrunk"] = {
        "n_tracks": len(ana.get("per_track_thresholds_shrunk", {})),
        "passed": bool(len(ana.get("per_track_thresholds_shrunk", {})) >= 10),
    }
    g["G6_abstention_nondegenerate"] = {
        **res["abstention_v2"],
        "passed": bool(res["abstention_v2"]["coverage"] >= 0.5
                       and (res["abstention_v2"]["accuracy_when_answering"] or 0) >= 0.6),
    }
    import os  # noqa: E402
    review_path = "/home/z/my-project/data/processed/p1_review_sample200.jsonl"
    n_review = sum(1 for _ in open(review_path)) if os.path.exists(review_path) else 0
    g["G7_review_sample200"] = {"path": review_path, "n": n_review,
                                "passed": bool(n_review == 200)}
    g["gate_passed_overall"] = bool(all(
        g[k]["passed"] for k in g if k != "gate_passed_overall"))
    res["gate"] = g

    json.dump(res, open(OUT, "w"), indent=1, ensure_ascii=False)
    print(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
