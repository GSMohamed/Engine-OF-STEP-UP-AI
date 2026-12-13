"""P3 — honest selection of the transferred 0.60/0.75 operating policy.

Policy family: (conformal multiplier m, threshold t).
  answered  = pairs whose Sadinle set at m is a singleton
  prediction = p >= t among answered
Selection: on calB ONLY — the smallest threshold meeting precision >= 0.75
(maximizes recall subject to the precision floor), for each m; among those,
the m with the highest calB coverage is kept (fewest abstentions at the
guarantee). ONE policy ships. Then it is measured ONCE on the frozen test.

Also reported: the same policy's answer-all variant (no conformal filter)
so the reader sees what the conformal layer buys.
"""
import json
import random
import sys

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
sys.path.insert(0, "/home/z/my-project/system/p3")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
load, double_disjoint = _tm.load, _tm.double_disjoint
from calibrate import FAMILIES, DEFAULT_FAMILY, margin_batch  # noqa: E402
from train_v31 import double_disjoint_inner  # noqa: E402

OUT = "/home/z/my-project/data/results/p3_operating_point.json"
ALPHA = 0.1


def main():
    rng = random.Random(42)
    rows, names, X, y = load("/home/z/my-project/engine/features_v3.jsonl")
    pairs = json.load(open("/home/z/my-project/engine/pairs_v2.json"))
    fam_of = []
    for p in pairs:
        tr = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
        fam_of.append(FAMILIES.get(tr, DEFAULT_FAMILY))
    tr_, te = double_disjoint(rows, rng)
    te = np.array(te)
    fit, calA, calB = double_disjoint_inner(rows, tr_, random.Random(42))

    model = json.load(open("/home/z/my-project/engine/model_v3_p3.json"))
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    xs = np.array(model["isotonic"]["xs"]); ys = np.array(model["isotonic"]["ys"])
    platt = lambda m: 1 / (1 + np.exp(-(a * np.asarray(m) + b)))
    iso = lambda m: np.interp(platt(m), xs, ys)
    p_calB = iso(margin_batch(model, X[calB], names))
    p_te = iso(margin_batch(model, X[te], names))
    yb, yt = y[calB], y[te]
    fam_calB = [fam_of[i] for i in calB]
    fam_te = [fam_of[i] for i in te]

    def q_os(s, alpha=ALPHA):
        if len(s) == 0:
            return 1.0
        return float(np.quantile(s, min(1.0, (len(s) + 1) * (1 - alpha) / len(s))))

    # per-family quantiles on calB (same shrinkage rule as the shipped gate)
    fams = sorted(set(fam_calB) | set(fam_te))
    q0_f, q1_f = {}, {}
    for f in fams:
        idx = np.array([i for i, ff in enumerate(fam_calB) if ff == f])
        if len(idx) >= 20 and (yb[idx] == 0).sum() >= 10 and (yb[idx] == 1).sum() >= 10:
            q0_f[f] = q_os(p_calB[idx][yb[idx] == 0])
            q1_f[f] = q_os(1 - p_calB[idx][yb[idx] == 1])
        else:
            q0_f[f] = q_os(p_calB[yb == 0])
            q1_f[f] = q_os(1 - p_calB[yb == 1])

    def answered_mask(probs, fams_arr, mult):
        n = len(probs)
        mask = np.zeros(n, dtype=bool)
        for k in range(n):
            inc1 = probs[k] >= 1 - mult * q1_f[fams_arr[k]]
            inc0 = probs[k] <= mult * q0_f[fams_arr[k]]
            mask[k] = inc1 != inc0          # singleton
        return mask

    def prf(y_arr, pred):
        tp = int(((pred == 1) & (y_arr == 1)).sum()); fp = int(((pred == 1) & (y_arr == 0)).sum())
        fn = int(((pred == 0) & (y_arr == 1)).sum()); tn = int(((pred == 0) & (y_arr == 0)).sum())
        prec = tp / (tp + fp) if tp + fp else 0.0
        rec = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
        return dict(n=int(len(y_arr)), accuracy=round((tp + tn) / len(y_arr), 4) if len(y_arr) else 0.0,
                    precision=round(prec, 4), recall=round(rec, 4), f1=round(f1, 4))

    # ---------------- selection ON calB ----------------
    grid = np.arange(0.05, 0.96, 0.01)
    candidates = []
    for mult in np.arange(0.6, 1.61, 0.05):
        mask = answered_mask(p_calB, fam_calB, mult)
        if mask.sum() < 30:
            continue
        # smallest threshold with precision >= 0.75 on calB (max recall under floor)
        best_t = None
        for t in grid[::-1]:                     # scan high->low, stop at floor
            m = prf(yb[mask], (p_calB[mask] >= t).astype(int))
            if m["precision"] >= 0.75:
                best_t = float(t)                # keep lowering until floor breaks
        if best_t is None:
            continue
        m = prf(yb[mask], (p_calB[mask] >= best_t).astype(int))
        if m["recall"] >= 0.60:
            candidates.append({"mult": round(float(mult), 3), "threshold": best_t,
                               "calB_metrics": m, "calB_coverage": round(float(mask.mean()), 4)})
    if not candidates:
        print("no calB policy meets 0.75/0.60 — clause not reachable under this family")
        json.dump({"meets_on_calB": False}, open(OUT, "w"), indent=1)
        return
    # ship the policy with the highest calB coverage among candidates
    sel = max(candidates, key=lambda c: c["calB_coverage"])
    print("selected on calB:", json.dumps(sel))

    # ---------------- ONE-SHOT measurement on the frozen test ----------------
    mask_te = answered_mask(p_te, fam_te, sel["mult"])
    m_ans = prf(yt[mask_te], (p_te[mask_te] >= sel["threshold"]).astype(int))
    result = {
        "policy_selected_on_calB": sel,
        "all_calB_candidates": candidates,
        "test_measurement_one_shot": {
            **m_ans,
            "coverage": round(float(mask_te.mean()), 4),
            "conformal_filter": f"Sadinle per-family, alpha={ALPHA}, mult={sel['mult']}",
        },
        "clause_0.60_0.75_on_test": bool(m_ans["precision"] >= 0.75 and m_ans["recall"] >= 0.60),
        "test_answer_all_same_threshold": prf(yt, (p_te >= sel["threshold"]).astype(int)),
    }
    json.dump(result, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps(result, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
