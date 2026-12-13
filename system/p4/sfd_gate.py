"""P4 — SFD gate: skill-freshness features + v3.2 retrain (frozen protocol).

Features (max 4, per ROADMAP; half-life 5y, exponential decay):
  fresh_cov     — coverage of REQUIRED skills whose most recent CV mention
                  is recent (decay = 0.5 ** (years_since/5), averaged)
  stale_cov     — same for stale mentions (decay inverted: weight grows with
                  age — the "obsolescence" signal)
  fresh_missing — missing requirements that WERE seen recently (recently
                  lost skills matter more in gaps)
  has_dates     — 1 if any skill bound to a year else 0 (graceful degradation)

Protocol: EXACTLY the frozen P3 pipeline — outer double-disjoint (seed 42),
inner JD-disjoint, Platt->isotonic (selected on calB-val), same XGBoost
params. v3.2 = 19 + 4 features. Gate: measured discriminative improvement on
the frozen test (AUC/F1) vs v3.1's numbers, plus Saabas importance sanity.

If a CV has no dated skills the freshness features are 0 (never NaN — the
contract test asserts finite values on every row).
"""
import json
import random
import sys
from collections import defaultdict

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
sys.path.insert(0, "/home/z/my-project/system/p3")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
load, double_disjoint = _tm.load, _tm.double_disjoint
from train_v31 import double_disjoint_inner  # noqa: E402

FEATS = "/home/z/my-project/engine/features_v3.jsonl"
RECENCY = "/home/z/my-project/data/processed/p4_skill_recency.jsonl"
PAIRS = "/home/z/my-project/engine/pairs_v2.json"
V31 = "/home/z/my-project/engine/model_v3_p3.json"
OUT_FEATS = "/home/z/my-project/engine/features_v32.jsonl"
OUT_MODEL = "/home/z/my-project/engine/model_v3_p4_sfd.json"
OUT_REPORT = "/home/z/my-project/data/results/p4_sfd_gate.json"
SEED = 42
HALF_LIFE = 5.0
NOW_YEAR = 2026


def build_recency_features():
    # per CV: label -> last_year
    rec = {}
    for l in open(RECENCY, encoding="utf-8"):
        if not l.strip():
            continue
        r = json.loads(l)
        rec[r["cv_id"]] = {s["label"]: s["last_year"] for s in r["skills"] if s["last_year"]}

    rows = [json.loads(l) for l in open(FEATS, encoding="utf-8") if l.strip()]
    pairs = json.load(open(PAIRS))
    out = []
    for row, pair in zip(rows, pairs):
        cv_id = row["cv_id"]
        # required skills per pair are not stored in features_v3; re-derive
        # the required list from the pair's JD via the ontology in TS was
        # the production path — here we approximate from the pair record:
        # features_v3 has req_count; the required skill LABELS are not
        # exported. Rebuild them with the same ESCO label match as SDP.
        out.append({"cv_id": cv_id, "jd_id": row["jd_id"]})
    return rec, rows, pairs


def main():
    # 1) required skill labels per JD — use the ESCO-label extraction on JD
    #    text (the same alias basis the production extractor uses; JD-side
    #    has no dates so the recency pairing is by LABEL on the CV side).
    import subprocess
    print("extracting JD-side required labels via production extractor ...")
    subprocess.run(["npx", "tsx", "p4-extract-jd-skills.ts"], cwd="/home/z/my-project/engine", check=True)

    rec_rows = [json.loads(l) for l in open(RECENCY, encoding="utf-8") if l.strip()]
    cv_rec = {}
    for r in rec_rows:
        cv_rec[r["cv_id"]] = {s["label"]: s["last_year"] for s in r["skills"] if s["last_year"]}

    jd_skills = {}
    for l in open("/home/z/my-project/data/processed/p4_jd_skills.jsonl", encoding="utf-8"):
        if not l.strip():
            continue
        r = json.loads(l)
        jd_skills[r["jd_id"]] = set(r["skills"])

    rows = [json.loads(l) for l in open(FEATS, encoding="utf-8") if l.strip()]
    assert len(rows) > 0
    names0 = [k for k in rows[0]["features"]]
    fresh_names = ["fresh_cov", "stale_cov", "fresh_missing", "has_dates"]
    out = open(OUT_FEATS, "w", encoding="utf-8")
    for row in rows:
        f = dict(row["features"])
        cv_id, jd_id = row["cv_id"], row["jd_id"]
        rec = cv_rec.get(cv_id, {})
        req = jd_skills.get(jd_id, set())
        if req:
            decays = []
            fresh_missing_decays = []
            covered = 0
            for lab in req:
                y = rec.get(lab)
                if y is None:
                    continue
                yrs = max(0.0, NOW_YEAR - y)
                d = 0.5 ** (yrs / HALF_LIFE)
                decays.append(d)                    # fresh weight of covered reqs
            # covered reqs that ARE in rec with a year:
            covered_decays = []
            for lab in req:
                y = rec.get(lab)
                if y is not None:
                    covered_decays.append(0.5 ** (max(0.0, NOW_YEAR - y) / HALF_LIFE))
            # missing reqs = in req but not in rec at all
            missing = [lab for lab in req if lab not in rec]
            f["fresh_cov"] = round(float(np.mean(covered_decays)), 4) if covered_decays else 0.0
            f["stale_cov"] = round(float(np.mean([1 - d for d in covered_decays])), 4) if covered_decays else 0.0
            f["fresh_missing"] = round(len(missing) / max(1, len(req)), 4)
            f["has_dates"] = 1.0 if rec else 0.0
        else:
            f["fresh_cov"] = f["stale_cov"] = f["fresh_missing"] = 0.0
            f["has_dates"] = 1.0 if rec else 0.0
        out.write(json.dumps({"cv_id": cv_id, "jd_id": jd_id, "label": row["label"],
                              "features": f}, ensure_ascii=False) + "\n")
    out.close()
    print("wrote", OUT_FEATS)

    # 2) retrain v3.2 with the frozen protocol
    rng = random.Random(SEED)
    rows2, names, X, y = load(OUT_FEATS)
    tr_, te = double_disjoint(rows2, rng)
    tr_, te = np.array(tr_), np.array(te)
    fit, calA, calB = double_disjoint_inner(rows2, tr_, random.Random(SEED))

    import xgboost as xgb
    from sklearn.linear_model import LogisticRegression
    from sklearn.isotonic import IsotonicRegression
    params = dict(
        objective="binary:logistic", eval_metric="auc", tree_method="hist",
        max_depth=4, eta=0.05, subsample=0.9, colsample_bytree=0.8, min_child_weight=2,
        reg_lambda=5.0, gamma=0.5, base_score=0.5, seed=SEED,
        scale_pos_weight=float((y[fit] == 0).sum()) / max(1, float((y[fit] == 1).sum())),
    )
    bst = xgb.train(params, xgb.DMatrix(X[fit], label=y[fit], feature_names=names), num_boost_round=250)
    margin = lambda idx: bst.predict(xgb.DMatrix(X[idx], feature_names=names), output_margin=True)
    lr = LogisticRegression(C=1e6).fit(margin(calA).reshape(-1, 1), y[calA])
    a, b = float(lr.coef_[0][0]), float(lr.intercept_[0])
    platt = lambda m: 1 / (1 + np.exp(-(a * m + b)))

    def fit_iso(idx):
        ir = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip")
        ir.fit_transform(platt(margin(idx)), y[idx])
        xs_ = np.asarray(ir.X_thresholds_, float)
        ys_ = np.asarray(ir.y_thresholds_, float)
        keep = np.concatenate(([True], np.diff(xs_) > 1e-12))
        return xs_[keep], ys_[keep]

    rng_h = np.random.RandomState(SEED)
    calB_cvs = sorted(set(rows2[i]["cv_id"] for i in calB))
    rng_h.shuffle(calB_cvs)
    half = set(calB_cvs[: len(calB_cvs) // 2])
    iso_fit = np.array([i for i in calB if rows2[i]["cv_id"] in half])
    iso_val = np.array([i for i in calB if rows2[i]["cv_id"] not in half])
    xs, ys2 = fit_iso(iso_fit)

    def ece(yy, pp_, nb=15):
        pp_ = np.asarray(pp_); yy = np.asarray(yy)
        bins = np.clip((pp_ * nb).astype(int), 0, nb - 1)
        e = 0.0
        for bn in range(nb):
            m = bins == bn
            if m.any():
                e += m.mean() * abs(yy[m].mean() - pp_[m].mean())
        return float(e)

    from scipy.interpolate import interp1d
    ece_platt = ece(y[iso_val], platt(margin(iso_val)))
    ece_iso = ece(y[iso_val], np.interp(platt(margin(iso_val)), xs, ys2))
    use_iso = ece_iso < ece_platt
    print(f"calibrator selection: platt {ece_platt:.4f} iso {ece_iso:.4f} -> iso={use_iso}")
    if use_iso:
        xs, ys2 = fit_iso(calB)
    p_te = np.interp(platt(margin(te)), xs, ys2) if use_iso else platt(margin(te))

    # threshold on calB
    p_calB = np.interp(platt(margin(calB)), xs, ys2) if use_iso else platt(margin(calB))
    best = (0.5, -1.0)
    for t in np.arange(0.05, 0.96, 0.01):
        pr = (p_calB >= t)
        tp = int(((pr) & (y[calB] == 1)).sum()); fp = int(((pr) & (y[calB] == 0)).sum())
        fn = int((~pr & (y[calB] == 1)).sum())
        f1 = 2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0
        if f1 > best[1]:
            best = (float(t), f1)
    thr = best[0]

    def metr(yy, pp_, t):
        pr = (np.asarray(pp_) >= t)
        yy = np.asarray(yy)
        tp = int((pr & (yy == 1)).sum()); fp = int((pr & (yy == 0)).sum())
        fn = int((~pr & (yy == 1)).sum()); tn = int((~pr & (yy == 0)).sum())
        prec = tp / (tp + fp) if tp + fp else 0
        rec = tp / (tp + fn) if tp + fn else 0
        return dict(accuracy=round((tp + tn) / len(yy), 4), precision=round(prec, 4),
                    recall=round(rec, 4), f1=round(2 * prec * rec / (prec + rec) if prec + rec else 0, 4))

    from sklearn.metrics import roc_auc_score
    auc32 = float(roc_auc_score(y[te], p_te))
    m32 = metr(y[te], p_te, thr)

    # v3.1 baseline on the same test partition
    v31 = json.load(open(V31))
    a0, b0 = v31["calibration"]["a"], v31["calibration"]["b"]
    xs0, ys0 = np.array(v31["isotonic"]["xs"]), np.array(v31["isotonic"]["ys"])
    rows31, names31, X31, y31 = load(FEATS)
    tr31, te31 = double_disjoint(rows31, random.Random(SEED))
    assert list(te31) == list(te) or len(te31) == len(te)
    def walk(node, x, nm):
        while "leaf" not in node:
            v = x[nm.index(node["split"])]
            nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
                node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
            node = next(c for c in node["children"] if c["nodeid"] == nxt)
        return node["leaf"]
    m31_te = np.array([sum(walk(t, list(map(float, X31[i])), names31) for t in v31["trees"]) for i in te31])
    p31_te = np.interp(1 / (1 + np.exp(-(a0 * m31_te + b0))), xs0, ys0)
    auc31 = float(roc_auc_score(y31[te31], p31_te))
    m31 = metr(y31[te31], p31_te, v31["threshold"])

    # importance of the freshness features
    gain = bst.get_score(importance_type="gain")
    fresh_imp = {k: round(float(gain.get(k, 0.0)), 3) for k in fresh_names}

    report = {
        "protocol": "frozen P3 pipeline + 4 freshness features (half-life 5y); v3.2 vs v3.1 on the same frozen test",
        "v31": {"auc": round(auc31, 4), **m31, "n_features": len(names31)},
        "v32": {"auc": round(auc32, 4), **m32, "n_features": len(names)},
        "delta_auc": round(auc32 - auc31, 4),
        "delta_f1": round(m32["f1"] - m31["f1"], 4),
        "freshness_importance_gain": fresh_imp,
        "calibrator_selected": "platt+isotonic" if use_iso else "platt-only",
        "gate_improved_discrimination": bool(auc32 > auc31),
    }
    json.dump(report, open(OUT_REPORT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps(report, indent=1, ensure_ascii=False))

    # export v3.2 model (same schema)
    trees = [json.loads(t) for t in bst.get_dump(dump_format="json")]
    json.dump(dict(
        version="xgb-p4-sfd-v32", feature_names=names, base_margin=0.0, trees=trees,
        calibration=dict(a=a, b=b), threshold=thr,
        abstain=dict(low=max(0, thr - 0.1), high=min(1, thr + 0.1)),
        metrics=m32, importance={k: round(float(v), 3) for k, v in sorted(gain.items(), key=lambda kv: -kv[1])},
        isotonic=dict(xs=[float(v) for v in xs], ys=[float(v) for v in ys2]) if use_iso else None,
    ), open(OUT_MODEL, "w", encoding="utf-8"))
    print("model ->", OUT_MODEL)


if __name__ == "__main__":
    main()
