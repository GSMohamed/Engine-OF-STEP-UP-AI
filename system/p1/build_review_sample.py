"""P1 deliverable — stratified 200-pair human-review sample.

Purpose (roadmap P1: "human review of a stratified 200-pair sample"):
  A reviewer reads each pair and answers: is the label correct?
  (yes / no / unsure).

Design (per stratum, 50/50):
  * TARGETED half   — v2 errors first, then v1/v2 disagreements
                     (label noise hides exactly where models fail)
  * REPRESENTATIVE half — uniform random (estimates the overall
                     label-noise rate of the new corpus)

Strata (quota):
  gold274 40 | benchmark_tech 40 (Good 14 / Potential 13 / No 13)
  POS_own_track 30 | HN-A 40 | HN-B 25 | HN-C 25
Deterministic (seed 42). Every record carries provenance, texts, label,
v1/v2 probabilities and empty reviewer fields.

Output: data/processed/p1_review_sample200.jsonl (+ _grid.csv summary)
"""
import csv
import json
import random
import sys
from collections import Counter, defaultdict

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
load = _tm.load

FEATS = "/home/z/my-project/engine/features_v2.jsonl"
PAIRS = "/home/z/my-project/engine/pairs_v2.json"
V1 = "/home/z/my-project/engine/model_v1_backup.json"
V2 = "/home/z/my-project/engine/model_v2_p1.json"
OUT = "/home/z/my-project/data/processed/p1_review_sample200.jsonl"
OUT_CSV = "/home/z/my-project/data/processed/p1_review_sample200_grid.csv"

QUOTA = {  # stratum -> quota
    "gold274": 40,
    "benchmark_tech:Good Fit": 14,
    "benchmark_tech:Potential Fit": 13,
    "benchmark_tech:No Fit": 13,
    "POS_own_track": 30,
    "HN-A_same_family": 40,
    "HN-B_adjacent_family": 25,
    "HN-C_max_overlap": 25,
}
SEED = 42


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
    out = np.empty(len(X), dtype=np.float64)
    for i, x in enumerate(X):
        x = list(map(float, x))
        margin = 0.0
        for t in model["trees"]:
            margin += walk(t, x, names)
        a, b = model["calibration"]["a"], model["calibration"]["b"]
        out[i] = 1.0 / (1.0 + np.exp(-(a * margin + b)))
    return out


def main():
    rng = random.Random(SEED)

    rows, names, X, y = load(FEATS)
    pairs = json.load(open(PAIRS, encoding="utf-8"))
    assert len(pairs) == len(rows)

    v1 = json.load(open(V1)); v2 = json.load(open(V2))
    p1_all = probas(v1, X, names)
    p2_all = probas(v2, X, names)
    t1, t2 = v1["threshold"], v2["threshold"]
    pred1 = (p1_all >= t1).astype(int)
    pred2 = (p2_all >= t2).astype(int)

    # stratum key per pair
    def stratum(i):
        p = pairs[i]
        pr = p.get("provenance", "?")
        if pr == "benchmark_tech":
            l3 = p.get("label3") or ("pos" if p["label"] == 1 else "neg")
            return f"benchmark_tech:{l3}"
        return pr

    by_st = defaultdict(list)
    for i in range(len(pairs)):
        by_st[stratum(i)].append(i)

    picked = []
    for st, q in QUOTA.items():
        idx = by_st.get(st, [])
        if not idx:
            print(f"WARNING: empty stratum {st}")
            continue
        n_target = q // 2
        n_repr = q - n_target
        # targeted: v2 errors first, then disagreements, then lowest-margin
        order = sorted(idx, key=lambda i: (
            0 if pred2[i] != y[i] else (1 if pred1[i] != pred2[i] else 2),
            -abs(p2_all[i] - t2),           # then closest to the boundary
            rng.random()))
        targeted = order[:n_target]
        rest = [i for i in idx if i not in set(targeted)]
        repr_pick = rng.sample(rest, min(n_repr, len(rest)))
        picked += [(i, st) for i in targeted + repr_pick]

    rng.shuffle(picked)
    assert len(picked) == 200, f"expected 200, got {len(picked)}"

    with open(OUT, "w", encoding="utf-8") as out:
        for rank, (i, st) in enumerate(picked, 1):
            p = pairs[i]
            rec = {
                "pair_id": f"rev{rank:03d}",
                "stratum": st,
                "cv": {"id": str(p["cv"]["id"]), "text": p["cv"]["text"]},
                "jd": {"id": str(p["jd"]["id"]), "title": p["jd"].get("title", ""),
                       "text": p["jd"]["text"]},
                "label": int(p["label"]),
                "label3": p.get("label3", ""),
                "cv_category": p.get("cv_category", ""),
                "jd_track": p.get("jd_track", ""),
                "overlap": p.get("overlap"),
                "v1_p": round(float(p1_all[i]), 4),
                "v2_p": round(float(p2_all[i]), 4),
                "v2_pred": int(pred2[i]),
                "selection": "targeted" if pred2[i] != y[i] or pred1[i] != pred2[i] else "representative",
                # ---- reviewer fields (to be filled by hand) ----
                "reviewer_label_correct": "",   # yes / no / unsure
                "reviewer_label": "",           # 1 / 0 (only if 'no')
                "reviewer_note": "",
            }
            out.write(json.dumps(rec, ensure_ascii=False) + "\n")

    grid = [{
        "pair_id": f"rev{rank:03d}", "stratum": st,
        "label": int(pairs[i]["label"]), "v1_p": round(float(p1_all[i]), 4),
        "v2_p": round(float(p2_all[i]), 4), "v2_pred": int(pred2[i]),
        "selection": "targeted" if pred2[i] != y[i] or pred1[i] != pred2[i] else "representative",
    } for rank, (i, st) in enumerate(picked, 1)]
    with open(OUT_CSV, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(grid[0].keys()))
        w.writeheader(); w.writerows(grid)

    print("sample size:", len(picked))
    print("strata:", dict(Counter(st for _, st in picked)))
    print("label dist:", dict(Counter(int(pairs[i]["label"]) for i, _ in picked)))
    print("targeted vs representative:",
          Counter("targeted" if (pred2[i] != y[i] or pred1[i] != pred2[i]) else "representative"
                  for i, _ in picked))
    print("v2 errors included:", sum(1 for i, _ in picked if pred2[i] != y[i]))
    print("->", OUT)
    print("->", OUT_CSV)


if __name__ == "__main__":
    main()
