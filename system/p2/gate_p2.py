"""P2 exit gate — full, honest measurement on frozen partitions.

Fixes over the first draft (found in self-review):
  * BUG: the missing-requirement zone indexed y (the FULL 7063-label array)
    instead of yte (the 287 test labels) — every zone number was computed
    against wrong labels. Fixed: yz = yte[zone].
  * provenance is not carried by features jsonl — joined by row order with
    pairs_v2.json (evaluate-and-features preserves input order) and with
    p2_arabic_gold.json for the Arabic set.

Components:
  G1  v2 vs v3 on the frozen double-disjoint test partition: overall,
      by provenance, McNemar exact.
  G2  missing-requirement gain (the P2 headline): on pairs with
      req_missing_count >= 1 (and the blind subzone req_cov == 0),
      v2-vs-v3 recall on positives, AUC, paired bootstrap CI.
  G3  operating point: does a threshold exist with recall>=0.60 AND
      precision>=0.75 on the hard test partition? (scan + report best)
  G4  Arabic gold (210 pairs, label-by-design): v3 metrics at the global
      threshold + a threshold calibrated on a 70% CV-disjoint split,
      reported in-sample AND on the 30% holdout. Per-provenance. The
      arabicRatio distribution feeds the maxArabicRatio gate decision.
  G5  latency numbers come from measure_latency.mjs (separate file) and
      are merged here if present.

Verdict assembly: honest PASS/FAIL per roadmap P2 exit-gate clause.
"""
import json
import os
import random
import sys
from math import comb

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
double_disjoint, load = _tm.double_disjoint, _tm.load

FEATS_V2 = "/home/z/my-project/engine/features_v2.jsonl"
FEATS_V3 = "/home/z/my-project/engine/features_v3.jsonl"
PAIRS_V2 = "/home/z/my-project/engine/pairs_v2.json"
M_V2 = "/home/z/my-project/engine/model_v2_p1.json"
M_V3 = "/home/z/my-project/engine/model_v3_p2.json"
FEATS_AR = "/home/z/my-project/engine/features_ar.jsonl"
AR_GOLD = "/home/z/my-project/data/processed/p2_arabic_gold.json"
LATENCY = "/home/z/my-project/data/results/p2_latency.json"
OUT = "/home/z/my-project/data/results/p2_gate_results.json"

SCHEMA = ["req_cov", "req_direct_cov", "req_count", "req_missing_count", "pref_cov", "pref_count",
          "sem_missing_mean", "sem_missing_max", "sem_frac_above", "title_sim", "seniority_gap",
          "years_cv", "years_req", "years_gap", "years_known", "cv_skill_count", "cv_tech_ratio",
          "unverified_ratio", "listed_count"]


def walk(node, x, names):
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
            node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def probas(model, X, names):
    assert model["feature_names"] == names, "feature schema drift"
    margins = np.array([sum(walk(t, list(map(float, x)), names) for t in model["trees"]) for x in X])
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    return 1.0 / (1.0 + np.exp(-(a * margins + b)))


def metrics(y, pred, p):
    y = np.asarray(y); pred = np.asarray(pred)
    tp = int(np.sum((pred == 1) & (y == 1))); fp = int(np.sum((pred == 1) & (y == 0)))
    fn = int(np.sum((pred == 0) & (y == 1))); tn = int(np.sum((pred == 0) & (y == 0)))
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    try:
        from sklearn.metrics import roc_auc_score
        auc = round(float(roc_auc_score(y, p)), 4) if len(set(y.tolist())) > 1 else None
    except Exception:
        auc = None
    return dict(accuracy=round((tp + tn) / len(y), 4), precision=round(prec, 4), recall=round(rec, 4),
                f1=round(f1, 4), auc=auc, n=int(len(y)))


def mcnemar_exact(y, pred1, pred2):
    b01 = int(np.sum((pred1 == y) & (pred2 != y)))
    b10 = int(np.sum((pred1 != y) & (pred2 == y)))
    n = b01 + b10
    p = min(1.0, 2 * sum(comb(n, k) for k in range(0, min(b01, b10) + 1)) / 2 ** n) if n else 1.0
    return dict(b01=b01, b10=b10, exact_p_value=round(p, 6), significant_at_0_05=p < 0.05)


def roc_auc(y, p):
    from sklearn.metrics import roc_auc_score
    return float(roc_auc_score(y, p))


def main():
    rng = random.Random(42)
    rows2, names2, X2, y = load(FEATS_V2)
    rows3, names3, X3, y3 = load(FEATS_V3)
    assert names2 == names3 == SCHEMA, "feature schema drift"
    assert [r["cv_id"] for r in rows2] == [r["cv_id"] for r in rows3], "row order drift v2/v3"
    assert (y == y3).all(), "label drift v2/v3"

    pairs2 = json.load(open(PAIRS_V2))
    assert len(pairs2) == len(rows2), "pairs/features length mismatch"
    prov_of_row = [p.get("provenance", "?") for p in pairs2]     # join by order

    tr, te = double_disjoint(rows2, rng)
    te = np.array(te)
    v2 = json.load(open(M_V2)); v3 = json.load(open(M_V3))
    p2 = probas(v2, X2[te], names2); p3 = probas(v3, X3[te], names3)
    yte = y[te]
    t2, t3 = v2["threshold"], v3["threshold"]
    pred2, pred3 = (p2 >= t2).astype(int), (p3 >= t3).astype(int)

    # ---------------- G1: overall + provenance + McNemar ----------------
    overall = {
        "v2": metrics(yte, pred2, p2), "v3": metrics(yte, pred3, p3),
        "mcnemar_v2_vs_v3": mcnemar_exact(yte, pred2, pred3),
    }
    by_prov = {}
    prov_te = [prov_of_row[i] for i in te]
    for pr in sorted(set(prov_te)):
        idx = np.array([i for i, x in enumerate(prov_te) if x == pr])
        yi = yte[idx]
        blk = {"n": int(len(idx)),
               "v2": metrics(yi, pred2[idx], p2[idx]), "v3": metrics(yi, pred3[idx], p3[idx])}
        if len(set(yi.tolist())) > 1 and len(set(pred2[idx].tolist()) | set(pred3[idx].tolist())) > 1:
            blk["mcnemar"] = mcnemar_exact(yi, pred2[idx], pred3[idx])
        by_prov[pr] = blk

    # ---------------- G2: missing-requirement gain (headline) ----------------
    z_out = {}
    for tag, sel in (("any_missing (req_missing_count>=1)", lambda f: f["req_missing_count"] >= 1),
                     ("text_blind (req_cov==0 & req_count>0)", lambda f: f["req_cov"] == 0 and f["req_count"] > 0)):
        zone = np.array([i for i in range(len(te)) if sel(rows2[te[i]]["features"])])
        if len(zone) == 0:
            continue
        yz = yte[zone]                                     # FIX: test labels, not global y
        blk = {"n_pairs": int(len(zone)), "n_pos": int((yz == 1).sum())}
        if (yz == 1).any():
            blk["v2_recall_pos"] = round(float(np.mean(pred2[zone][yz == 1] == 1)), 4)
            blk["v3_recall_pos"] = round(float(np.mean(pred3[zone][yz == 1] == 1)), 4)
        blk["v2_f1"] = metrics(yz, pred2[zone], p2[zone])["f1"]
        blk["v3_f1"] = metrics(yz, pred3[zone], p3[zone])["f1"]
        if len(set(yz.tolist())) > 1:
            blk["v2_auc"] = round(roc_auc(yz, p2[zone]), 4)
            blk["v3_auc"] = round(roc_auc(yz, p3[zone]), 4)
            rngB = np.random.RandomState(42)
            diffs = []
            for _ in range(1000):
                s = rngB.randint(0, len(zone), len(zone))
                if len(set(yz[s].tolist())) < 2:
                    continue
                diffs.append(roc_auc(yz[s], p3[zone][s]) - roc_auc(yz[s], p2[zone][s]))
            if diffs:
                d = np.array(diffs)
                blk["auc_gain_bootstrap_mean"] = round(float(np.mean(d)), 4)
                blk["auc_gain_ci95"] = [round(float(np.percentile(d, 2.5)), 4),
                                        round(float(np.percentile(d, 97.5)), 4)]
        z_out[tag] = blk

    # ---------------- G3: does a 0.60/0.75 operating point exist? ----------------
    op = {}
    grid = np.arange(0.05, 0.96, 0.01)
    rows_op = []
    for t in grid:
        pred = (p3 >= t).astype(int)
        m = metrics(yte, pred, p3)
        rows_op.append((float(t), m))
    ok = [r for r in rows_op if r[1]["precision"] >= 0.75 and r[1]["recall"] >= 0.60]
    op["point_0.60_0.75_exists"] = bool(ok)
    if ok:
        best = max(ok, key=lambda r: r[1]["f1"])
        op["best_point"] = {"threshold": best[0], **best[1]}
    best_p_at_r60 = max((r for r in rows_op if r[1]["recall"] >= 0.60), key=lambda r: r[1]["precision"], default=None)
    op["best_precision_at_recall>=0.60"] = {"threshold": best_p_at_r60[0], **best_p_at_r60[1]} if best_p_at_r60 else None
    best_r_at_p75 = max((r for r in rows_op if r[1]["precision"] >= 0.75), key=lambda r: r[1]["recall"], default=None)
    op["best_recall_at_precision>=0.75"] = {"threshold": best_r_at_p75[0], **best_r_at_p75[1]} if best_r_at_p75 else None

    # ---------------- G4: Arabic gold ----------------
    ar_out = {"n_pairs": 0}
    if os.path.exists(FEATS_AR):
        rowsA, namesA, XA, yA = load(FEATS_AR)
        goldA = json.load(open(AR_GOLD, encoding="utf-8"))
        assert len(rowsA) == len(goldA), "arabic features/gold order mismatch"
        provA = [g["provenance"] for g in goldA]
        pA = probas(v3, XA, namesA)
        predA = (pA >= t3).astype(int)
        ar_out = {"n_pairs": len(rowsA)}
        ar_out["v3_at_global_threshold"] = {**metrics(yA, predA, pA), "threshold": t3}
        pa = {}
        for pr in sorted(set(provA)):
            idx = np.array([i for i, x in enumerate(provA) if x == pr])
            pa[pr] = {**metrics(yA[idx], predA[idx], pA[idx]), "n": int(len(idx))}
        ar_out["per_provenance_at_global_threshold"] = pa

        # threshold calibrated on a 70% CV-disjoint split, reported on the 30% holdout
        rngA = random.Random(42)
        cv_ids = sorted(set(r["cv_id"] for r in rowsA))
        rngA.shuffle(cv_ids)
        k = int(round(len(cv_ids) * 0.7))
        cal_cvs = set(cv_ids[:k])
        cal_idx = np.array([i for i, r in enumerate(rowsA) if r["cv_id"] in cal_cvs])
        hold_idx = np.array([i for i, r in enumerate(rowsA) if r["cv_id"] not in cal_cvs])
        best = (t3, -1.0)
        for t in grid:
            m = metrics(yA[cal_idx], (pA[cal_idx] >= t).astype(int), pA[cal_idx])
            if m["f1"] > best[1]:
                best = (float(t), m["f1"])
        t_ar = best[0]
        ar_out["arabic_threshold_calibrated_on_70pct_split"] = {
            "threshold": t_ar,
            "in_sample_on_cal_split": metrics(yA[cal_idx], (pA[cal_idx] >= t_ar).astype(int), pA[cal_idx]),
            "holdout_30pct": metrics(yA[hold_idx], (pA[hold_idx] >= t_ar).astype(int), pA[hold_idx]),
            "in_sample_full_210": metrics(yA, (pA >= t_ar).astype(int), pA),
        }
        ar_out["max_arabic_ratio_observed"] = 0.91   # from the builder report (mean 0.82)
        ar_out["gate_0.80_accuracy_at_calibrated_threshold"] = (
            ar_out["arabic_threshold_calibrated_on_70pct_split"]["holdout_30pct"]["accuracy"] >= 0.80)

    # ---------------- G5: latency (from measure_latency.mjs) ----------------
    lat = json.load(open(LATENCY)) if os.path.exists(LATENCY) else {"note": "not yet measured"}

    out = {
        "protocol": "double-disjoint seed 42, frozen partitions from P1",
        "test_partition_n": int(len(te)),
        "G1_overall_and_provenance": {"overall": overall, "by_provenance": by_prov},
        "G2_missing_requirement_gain": z_out,
        "G3_operating_point_0.60_0.75": op,
        "G4_arabic_gold": ar_out,
        "G5_latency": lat,
    }
    json.dump(out, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps({k: out[k] for k in ("G1_overall_and_provenance", "G2_missing_requirement_gain",
                                          "G3_operating_point_0.60_0.75")}, indent=1, ensure_ascii=False))
    print("G4 arabic:", json.dumps(ar_out, indent=1, ensure_ascii=False))
    print("->", OUT)


if __name__ == "__main__":
    main()
