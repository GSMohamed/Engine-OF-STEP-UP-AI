"""P9 — export the parity sample for the TS contract tests over v7 (P9 stack).

Picks 20 REAL rows of the frozen test v2 (never trained on), computes the
Python-side v5 decision for each (model_v5 + p7-calibration, the same code
path as calibrate_v5.py), and writes engine/p7_parity_sample.json plus a
BBSE block. Each row ALSO carries the cv/jd texts so the TS contract test
can verify the TS ROUTER reproduces the 4 routing features exactly.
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
from calibrate import FAMILIES, DEFAULT_FAMILY  # noqa: E402
from train_v31 import double_disjoint_inner  # noqa: E402

OUT = "/home/z/my-project/engine/p9_parity_sample.json"
MODEL = "/home/z/my-project/engine/model_v7.json"
CAL = "/home/z/my-project/engine/p9-calibration.json"
FEATS_V5 = "/home/z/my-project/engine/features_v5.jsonl"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
FEATS_V32 = "/home/z/my-project/engine/features_v32.jsonl"
N_ORIG = 7063
SEED = 42


def walk(node, x, names):
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
            node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def margin_batch(model, X, names):
    return np.array([sum(walk(t, list(map(float, x)), names) for t in model["trees"]) for x in X])


def bbse_prior(p_source, y_source, p_target, thr=0.5):
    n0 = sum(1 for v in y_source if v == 0)
    n1 = sum(1 for v in y_source if v == 1)
    if not n0 or not n1:
        return None
    C = [[0, 0], [0, 0]]
    for i in range(len(y_source)):
        j = 1 if p_source[i] >= thr else 0
        C[j][int(y_source[i])] += 1
    c00, c01, c10, c11 = C[0][0] / n0, C[0][1] / n1, C[1][0] / n0, C[1][1] / n1
    det = c00 * c11 - c01 * c10
    if abs(det) < 1e-12:
        return None
    mu1 = sum(1 for p in p_target if p >= thr) / len(p_target)
    pi1 = (c00 * mu1 - c10 * (1 - mu1)) / det
    return min(max(pi1, 0.0), 1.0)


def main():
    rows, names, X, y = load(FEATS_V5)
    pairs = json.load(open(PAIRS_V4))
    model = json.load(open(MODEL))
    cal = json.load(open(CAL))

    rows32, _, _, _ = load(FEATS_V32)
    rng = random.Random(SEED)
    _, te32 = double_disjoint(rows32, rng)
    te_orig = np.array(te32)
    hints = [p.get("split_hint") for p in pairs[N_ORIG:]]
    te_v2 = np.array(N_ORIG + np.array([i for i, h in enumerate(hints) if h == "test"]))
    tr_exp = np.array(N_ORIG + np.array([i for i, h in enumerate(hints) if h != "test"]))
    te2_cvs = set(rows[i]["cv_id"] for i in te_v2)
    train_part = np.array([i for i in sorted(list(set(range(N_ORIG)) - set(te_orig.tolist())) + tr_exp.tolist())
                           if rows[i]["cv_id"] not in te2_cvs])
    fit, calA, calB = double_disjoint_inner(rows, train_part, random.Random(SEED))

    a, b = model["calibration"]["a"], model["calibration"]["b"]
    xs = np.array(model["isotonic"]["xs"]); ys = np.array(model["isotonic"]["ys"])
    platt = lambda m: 1 / (1 + np.exp(-(a * np.asarray(m) + b)))
    iso = lambda m: np.interp(platt(m), xs, ys)

    sample = te_v2[:: max(1, len(te_v2) // 20)][:20]
    out_rows = []
    for i in sample:
        p = pairs[i]
        track = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
        fam = FAMILIES.get(track, DEFAULT_FAMILY)
        q0 = cal["conformal"]["q0_by_family"].get(fam, cal["conformal"]["q0_global"])
        q1 = cal["conformal"]["q1_by_family"].get(fam, cal["conformal"]["q1_global"])
        m = margin_batch(model, X[i:i + 1], names)[0]
        prob = float(iso(np.array([m]))[0])
        s = []
        if prob >= 1 - q1:
            s.append("match")
        if prob <= q0:
            s.append("no_match")
        out_rows.append({
            "features": {n: float(rows[i]["features"][n]) for n in names},
            "track": track, "family": fam, "y": int(y[i]),
            "p_py": prob, "set_py": s,
            "cv_text": p["cv"]["text"], "jd_title": p["jd"].get("title", ""),
            "jd_text": p["jd"]["text"],
        })

    p_source = [float(v) for v in iso(margin_batch(model, X[calB], names))]
    y_source = [int(v) for v in y[calB]]
    p_target = [float(v) for v in iso(margin_batch(model, X[te_v2[:100]], names))]
    pi_py = bbse_prior(p_source, y_source, p_target)
    bbse = {"p_source": p_source, "y_source": y_source, "p_target": p_target,
            "pi_py": pi_py, "pi_source": float(np.mean(y_source))}

    json.dump({"rows": out_rows, "bbse": bbse,
               "note": "python-side v5 decisions on REAL frozen-test-v2 rows (27 feats incl. routing); "
                       "texts included for the TS router parity check"},
              open(OUT, "w", encoding="utf-8"), indent=1)
    print(f"wrote {len(out_rows)} parity rows + bbse block -> {OUT}")


if __name__ == "__main__":
    main()
