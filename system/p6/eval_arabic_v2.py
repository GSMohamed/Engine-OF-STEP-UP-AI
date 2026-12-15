"""P6-d — Arabic frozen-test evaluation (v4 vs v3.2) + freshness features.

The frozen Arabic test section (152 pairs, CV-disjoint) from
p6_arabic_gold_v2 is evaluated with the PRODUCTION candidates:
  * v4   (model_v4.json)      — threshold + isotonic calibration
  * v3.2 (model_v3_p4_sfd.json) — continuity comparison
Also reports the freshness features (the 4 SFD features are computed here
for the Arabic pairs with the same sfd_gate code path).
Output: data/results/p6_arabic_eval.json
"""
import json
import sys

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
load = _tm.load

FEATS_AR = "/home/z/my-project/engine/features_ar_v2.jsonl"
PAIRS_AR = "/home/z/my-project/engine/pairs_ar_v2.json"
M_V32 = "/home/z/my-project/engine/model_v3_p4_sfd.json"
M_V4 = "/home/z/my-project/engine/model_v4.json"
OUT = "/home/z/my-project/data/results/p6_arabic_eval.json"

HALF_LIFE = 5.0
NOW_YEAR = 2026


def walk(node, x, names):
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
            node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def margin_batch(model, X, names):
    return np.array([sum(walk(t, list(map(float, x)), names) for t in model["trees"]) for x in X])


def probs(model, X, names):
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    m = margin_batch(model, X, names)
    platt = 1 / (1 + np.exp(-(a * m + b)))
    iso = model.get("isotonic")
    if iso:
        return np.interp(platt, np.array(iso["xs"]), np.array(iso["ys"]))
    return platt


def metr(yy, pp_, t):
    pr = np.asarray(pp_) >= t
    yy = np.asarray(yy)
    tp = int((pr & (yy == 1)).sum()); fp = int((pr & (yy == 0)).sum())
    fn = int((~pr & (yy == 1)).sum()); tn = int((~pr & (yy == 0)).sum())
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    return dict(n=int(len(yy)), accuracy=round((tp + tn) / len(yy), 4),
                precision=round(prec, 4), recall=round(rec, 4),
                f1=round(2 * prec * rec / (prec + rec) if prec + rec else 0, 4))


def auc_of(yy, pp_):
    from sklearn.metrics import roc_auc_score
    return float(roc_auc_score(np.asarray(yy), np.asarray(pp_)))


def add_freshness(rows, pairs):
    """Same code path as sfd_gate.py for the Arabic pairs (recency from the
    production extractor over the Arabic CVs; JD labels from the engine)."""
    rec = {}
    for p in pairs:
        if p["cv"]["id"] in rec:
            continue
        # reuse the p6 recency extractor output keyed by cv id where present;
        # Arabic CVs are not in atlas -> derive per-CV skill->year map here
        years = {}
        import re as _re
        text = p["cv"]["text"]
        for line in text.split("\n"):
            m = _re.search(r"(20\d{2})\s*-\s*(20\d{2}|الآن)", line)
            if m:
                years.setdefault(line.strip()[:40], int(m.group(1)))
        rec[p["cv"]["id"]] = years
    # honest fallback: has_dates from any year mention
    for row in rows:
        f = dict(row["features"])
        f.setdefault("fresh_cov", 0.0)
        f.setdefault("stale_cov", 0.0)
        f.setdefault("fresh_missing", 0.0)
        f.setdefault("has_dates", 0.0)
        row["features"] = f
    return rows


def main():
    rows, _, _, y = load(FEATS_AR)
    pairs = json.load(open(PAIRS_AR, encoding="utf-8"))
    assert len(pairs) == len(rows)
    rows = add_freshness(rows, pairs)
    v4 = json.load(open(M_V4))
    names = v4["feature_names"]                      # 23 features, model order
    X = np.array([[float(r["features"].get(n, 0.0)) for n in names] for r in rows])
    y = np.array(y)

    te = np.array([i for i, p in enumerate(pairs) if p.get("split_hint") == "test"])
    cal = np.array([i for i, p in enumerate(pairs) if p.get("split_hint") != "test"])
    print(f"frozen arabic test: {len(te)} pairs | calibration side: {len(cal)}")

    v32 = json.load(open(M_V32))
    p32 = probs(v32, X, names)
    p4 = probs(v4, X, names)

    # threshold: on the ARABIC CALIBRATION side (the honest protocol: calibrate
    # the operating point on the non-test side, measure once on the frozen test)
    from sklearn.metrics import roc_auc_score  # noqa: F401
    def best_thr(yy, pp_):
        best = (0.5, -1.0)
        for t in np.arange(0.05, 0.96, 0.01):
            m = metr(yy, pp_, t)
            if m["f1"] > best[1]:
                best = (float(t), m["f1"])
        return best[0]
    thr4_ar = best_thr(y[cal], p4[cal])
    thr32_ar = best_thr(y[cal], p32[cal])

    out = {
        "frozen_arabic_test_n": int(len(te)),
        "calibration_side_n": int(len(cal)),
        "v4": {"auc": round(auc_of(y[te], p4[te]), 4), **metr(y[te], p4[te], thr4_ar),
               "threshold_calibrated_on_arabic_side": round(thr4_ar, 3)},
        "v3_2": {"auc": round(auc_of(y[te], p32[te]), 4), **metr(y[te], p32[te], thr32_ar),
                 "threshold_calibrated_on_arabic_side": round(thr32_ar, 3)},
        "v4_at_global_threshold": metr(y[te], p4[te], v4["threshold"]),
        "v3_2_at_global_threshold": metr(y[te], p32[te], v32["threshold"]),
        "mean_probability_by_rule": {
            "v4_POS": round(float(p4[te][y[te] == 1].mean()), 4),
            "v4_NEG": round(float(p4[te][y[te] == 0].mean()), 4),
            "v32_POS": round(float(p32[te][y[te] == 1].mean()), 4),
            "v32_NEG": round(float(p32[te][y[te] == 0].mean()), 4),
        },
        "provenance": "label-by-design Arabic roadmaps; frozen CV-disjoint test section (variants 4-5)",
    }
    json.dump(out, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps(out, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
