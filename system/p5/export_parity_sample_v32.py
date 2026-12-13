"""P5 — export the parity sample for the TS contract tests over v3.2.

Same rule as system/p3/export_parity_sample.py — picks 20 rows of the frozen
test partition, computes the Python-side P5 decision for each (same code path
as calibrate_v32.py), and writes engine/p5_parity_sample.json.
test-p5-inference.ts asserts TS reproduces every probability and conformal
set exactly over the PRODUCTION candidate (v3.2 + p5-calibration).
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

OUT = "/home/z/my-project/engine/p5_parity_sample.json"
MODEL = "/home/z/my-project/engine/model_v3_p4_sfd.json"
CAL = "/home/z/my-project/engine/p5-calibration.json"


def walk(node, x, names):
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
            node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def margin_batch(model, X, names):
    return np.array([sum(walk(t, list(map(float, x)), names) for t in model["trees"]) for x in X])


def main():
    rng = random.Random(42)
    rows, names, X, y = load("/home/z/my-project/engine/features_v32.jsonl")
    pairs = json.load(open("/home/z/my-project/engine/pairs_v2.json"))
    tr_, te = double_disjoint(rows, rng)
    te = np.array(te)
    model = json.load(open(MODEL))
    cal = json.load(open(CAL))
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    xs = np.array(model["isotonic"]["xs"]); ys = np.array(model["isotonic"]["ys"])
    platt = lambda m: 1 / (1 + np.exp(-(a * np.asarray(m) + b)))
    iso = lambda m: np.interp(platt(m), xs, ys)

    sample = te[:: max(1, len(te) // 20)][:20]
    out_rows = []
    for i in sample:
        p = pairs[i]
        track = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
        fam = FAMILIES.get(track, DEFAULT_FAMILY)
        q0 = cal["conformal"]["q0_by_family"].get(fam, cal["conformal"]["q0_global"])
        q1 = cal["conformal"]["q1_by_family"].get(fam, cal["conformal"]["q1_global"])
        m = margin_batch(model, X[i:i + 1], names)[0]
        prob = float(iso(np.array([m]))[0])
        inc1 = prob >= 1 - q1
        inc0 = prob <= q0
        s = []
        if inc1:
            s.append("match")
        if inc0:
            s.append("no_match")
        out_rows.append({
            "features": {n: float(rows[i]["features"][n]) for n in names},
            "track": track,
            "family": fam,
            "y": int(y[i]),
            "p_py": prob,
            "set_py": s,
        })
    json.dump({"rows": out_rows, "note": "python-side P5 decisions on frozen-test rows (v3.2 + p5-calibration)"},
              open(OUT, "w", encoding="utf-8"), indent=1)
    print(f"wrote {len(out_rows)} parity rows -> {OUT}")


if __name__ == "__main__":
    main()
