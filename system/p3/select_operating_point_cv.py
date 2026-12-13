"""P3 — CV-based selection of the transferred 0.60/0.75 operating policy.

Root cause documented by the first attempt: calB (JD-disjoint slice) has
pos-rate 0.19 vs the frozen test's 0.43 — a single calB slice is NOT an
exchangeable estimator of test performance, so a policy selected on it can
collapse. The honest fix stays INSIDE the train partition:

  5-fold JD-blocked CV over the train partition:
    fold f: fit JDs (80%) / eval JDs (20%, disjoint)
    For every candidate policy (conformal mult m, threshold t):
      fit Platt+isotonic + conformal quantiles on the fit side,
      measure (coverage, precision, recall) on the eval side.
  Policy score = MEAN over folds (and worst-case precision).
  Ship: smallest-threshold policy whose MEAN precision >= 0.75; among them
        the highest mean coverage (measured once on the frozen test).

This yields an out-of-JD estimate of the policy's operating point — the same
quantity the test measures — so the selection finally estimates what we ship.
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
from calibrate import FAMILIES, DEFAULT_FAMILY  # noqa: E402

OUT = "/home/z/my-project/data/results/p3_operating_point_cv.json"
MODEL = "/home/z/my-project/engine/model_v3_p3.json"
ALPHA = 0.1
N_FOLDS = 5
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


def main():
    rng = random.Random(SEED)
    rows, names, X, y = load("/home/z/my-project/engine/features_v3.jsonl")
    pairs = json.load(open("/home/z/my-project/engine/pairs_v2.json"))
    fam_of = []
    for p in pairs:
        tr = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
        fam_of.append(FAMILIES.get(tr, DEFAULT_FAMILY))
    tr_, te = double_disjoint(rows, rng)
    tr_, te = np.array(tr_), np.array(te)
    model = json.load(open(MODEL))
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    xs = np.array(model["isotonic"]["xs"]); ys = np.array(model["isotonic"]["ys"])
    platt = lambda m: 1 / (1 + np.exp(-(a * np.asarray(m) + b)))
    iso = lambda m: np.interp(platt(m), xs, ys)

    # margins/probs once
    p_all = iso(margin_batch(model, X[tr_], names))
    y_all = y[tr_]
    fam_all = [fam_of[i] for i in tr_]
    jd_all = [rows[i]["jd_id"] for i in tr_]

    # ---- restrict CV to the JD-unseen region (calA+calB of the inner split) ----
    # v3.1 was trained on the inner fit bucket's JDs; honest policy evaluation
    # must only use pairs whose JDs the model NEVER saw (calA/calB JDs) — same
    # condition as production. (The first CV over all train JDs leaked ~78% of
    # eval-side JDs into training and inflated the estimates.)
    from train_v31 import double_disjoint_inner
    _, calA, calB = double_disjoint_inner(rows, tr_, random.Random(SEED))
    unseen = set(calA.tolist()) | set(calB.tolist())
    # remap global pair indices -> positions inside tr_ (p_all is in tr_ order)
    pos_of = {int(g): k for k, g in enumerate(tr_.tolist())}
    sel_pos = np.array([pos_of[g] for g in sorted(unseen)])
    p_cv, y_cv = p_all[sel_pos], y_all[sel_pos]
    fam_cv = [fam_all[k] for k in sel_pos]
    jd_cv = [jd_all[k] for k in sel_pos]
    jds = sorted(set(jd_cv))
    print(f"CV region: {len(unseen)} pairs over {len(jds)} model-unseen JDs "
          f"(pos rate {y_cv.mean():.3f})")
    folds = [set(jds[kk::N_FOLDS]) for kk in range(N_FOLDS)]

    def q_os(s, alpha=ALPHA):
        if len(s) == 0:
            return 1.0
        return float(np.quantile(s, min(1.0, (len(s) + 1) * (1 - alpha) / len(s))))

    grid = np.arange(0.05, 0.96, 0.01)
    mults = np.arange(0.8, 1.61, 0.05)
    # evaluate every (mult, t) policy across folds
    results = {}          # (mult, t) -> list of fold dicts
    for k in range(N_FOLDS):
        ev_jds = folds[k]
        ev_mask = np.array([jd in ev_jds for jd in jd_cv])
        fit_mask = ~ev_mask
        p_fit, y_fit, f_fit = p_cv[fit_mask], y_cv[fit_mask], [f for f, m in zip(fam_cv, fit_mask) if m]
        p_ev, y_ev, f_ev = p_cv[ev_mask], y_cv[ev_mask], [f for f, m in zip(fam_cv, ev_mask) if m]
        # quantiles from fit side
        fams_fit = sorted(set(f_fit) | set(f_ev))
        q0_f, q1_f = {}, {}
        for f in fams_fit:
            idx = np.array([i for i, ff in enumerate(f_fit) if ff == f])
            if len(idx) >= 20 and (y_fit[idx] == 0).sum() >= 10 and (y_fit[idx] == 1).sum() >= 10:
                q0_f[f] = q_os(p_fit[idx][y_fit[idx] == 0])
                q1_f[f] = q_os(1 - p_fit[idx][y_fit[idx] == 1])
            else:
                q0_f[f] = q_os(p_fit[y_fit == 0])
                q1_f[f] = q_os(1 - p_fit[y_fit == 1])
        for mult in mults:
            # eval-side answered mask
            ans_idx = [i for i in range(len(p_ev))
                       if (p_ev[i] >= 1 - mult * q1_f[f_ev[i]]) != (p_ev[i] <= mult * q0_f[f_ev[i]])]
            if len(ans_idx) < 20:
                continue
            pa = p_ev[ans_idx]; ya = y_ev[ans_idx]
            for t in grid:
                pr = (pa >= t).astype(int)
                tp = int(((pr == 1) & (ya == 1)).sum()); fp = int(((pr == 1) & (ya == 0)).sum())
                fn = int(((pr == 0) & (ya == 1)).sum()); tn = int(((pr == 0) & (ya == 0)).sum())
                prec = tp / (tp + fp) if tp + fp else 0.0
                rec = tp / (tp + fn) if tp + fn else 0.0
                key = (round(float(mult), 3), round(float(t), 2))
                d = results.setdefault(key, {"cov": [], "prec": [], "rec": []})
                d["cov"].append(len(ans_idx) / len(p_ev))
                d["prec"].append(prec)
                d["rec"].append(rec)

    # aggregate across folds
    cands = []
    for (mult, t), d in results.items():
        if len(d["cov"]) < 3:            # must be answerable in >=3 folds
            continue
        mean_p = float(np.mean(d["prec"]))
        mean_r = float(np.mean(d["rec"]))
        mean_c = float(np.mean(d["cov"]))
        worst_p = float(np.min(d["prec"]))
        cands.append({"mult": mult, "threshold": t,
                      "mean_precision": round(mean_p, 4), "mean_recall": round(mean_r, 4),
                      "mean_coverage": round(mean_c, 4), "worst_precision": round(worst_p, 4),
                      "n_folds": len(d["cov"])})
    # selection: mean precision >= 0.75 AND mean recall >= 0.60; maximize coverage
    ok = [c for c in cands if c["mean_precision"] >= 0.75 and c["mean_recall"] >= 0.60]
    ok.sort(key=lambda c: -c["mean_coverage"])
    print("policies meeting 0.75/0.60 in CV:", len(ok))
    for c in ok[:8]:
        print("  ", c)

    out = {"protocol": f"{N_FOLDS}-fold JD-blocked CV inside train partition; policy measured ONCE on frozen test",
           "policies_meeting_clause_in_cv": ok[:12],
           "n_candidates_evaluated": len(cands)}
    if ok:
        sel = ok[0]
        # one-shot measurement on the frozen test with the shipped model's own
        # quantiles (same as production: quantiles from calB via model file)
        p_calB = iso(margin_batch(model, X[calB], names))
        yb = y[calB]
        fam_calB = [fam_of[i] for i in calB]
        fam_te = [fam_of[i] for i in te]
        q0_f, q1_f = {}, {}
        fams = sorted(set(fam_calB) | set(fam_te))
        for f in fams:
            idx = np.array([i for i, ff in enumerate(fam_calB) if ff == f])
            if len(idx) >= 20 and (yb[idx] == 0).sum() >= 10 and (yb[idx] == 1).sum() >= 10:
                q0_f[f] = q_os(p_calB[idx][yb[idx] == 0])
                q1_f[f] = q_os(1 - p_calB[idx][yb[idx] == 1])
            else:
                q0_f[f] = q_os(p_calB[yb == 0])
                q1_f[f] = q_os(1 - p_calB[yb == 1])
        p_te = iso(margin_batch(model, X[te], names))
        yt = y[te]
        ans_idx = [i for i in range(len(p_te))
                   if (p_te[i] >= 1 - sel["mult"] * q1_f[fam_te[i]]) != (p_te[i] <= sel["mult"] * q0_f[fam_te[i]])]
        pa, ya = p_te[ans_idx], yt[ans_idx]
        pr = (pa >= sel["threshold"]).astype(int)
        tp = int(((pr == 1) & (ya == 1)).sum()); fp = int(((pr == 1) & (ya == 0)).sum())
        fn = int(((pr == 0) & (ya == 1)).sum()); tn = int(((pr == 0) & (ya == 0)).sum())
        meas = {"n": int(len(ya)),
                "accuracy": round((tp + tn) / len(ya), 4) if len(ya) else 0,
                "precision": round(tp / (tp + fp), 4) if tp + fp else 0,
                "recall": round(tp / (tp + fn), 4) if tp + fn else 0,
                "coverage": round(len(ans_idx) / len(p_te), 4)}
        out["shipped_policy"] = sel
        out["test_measurement_one_shot"] = meas
        out["clause_met_on_test"] = bool(meas["precision"] >= 0.75 and meas["recall"] >= 0.60)
    json.dump(out, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps({k: out[k] for k in out if k != "policies_meeting_clause_in_cv"}, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
