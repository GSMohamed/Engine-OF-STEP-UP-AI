"""P3 diagnostics — why did two-stage calibration hurt, and what fixes it?

Checks (all within the train partition; test only printed for context):
  D1  probability distributions: calB (Platt) vs test (Platt) — drift?
  D2  isotonic curve shape (breakpoints, flat steps)
  D3  ECE on calB-val for calibrator variants: identity / temperature /
      isotonic / per-family Platt (selection ONLY on calB-val, never test)
  D4  base rates per family on calB vs test — the shift in plain numbers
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
double_disjoint, load, split_ids = _tm.double_disjoint, _tm.load, _tm.split_ids
from calibrate import (FAMILIES, DEFAULT_FAMILY, Isotonic, ece, margin_batch, platt)  # noqa: E402

FEATS = "/home/z/my-project/engine/features_v3.jsonl"
PAIRS = "/home/z/my-project/engine/pairs_v2.json"
M_V3 = "/home/z/my-project/engine/model_v3_p2.json"
SEED = 42

rng = random.Random(SEED)
rows, names, X, y = load(FEATS)
pairs = json.load(open(PAIRS))
fam_of = []
for p in pairs:
    tr = (p.get("jd") or {}).get("track") or p.get("jd_track") or ""
    fam_of.append(FAMILIES.get(tr, DEFAULT_FAMILY))

tr, te = double_disjoint(rows, rng)
tr, te = np.array(tr), np.array(te)
rng2 = random.Random(SEED)
by_cv = defaultdict(list)
for i in tr:
    by_cv[rows[i]["cv_id"]].append(i)
fit_cv, calA_cv, calB_cv = split_ids(list(by_cv), [0.7, 0.15, 0.15], rng2)
pick = lambda s: np.array([i for c in s for i in by_cv[c]])
fit, calA, calB = pick(fit_cv), pick(calA_cv), pick(calB_cv)

model = json.load(open(M_V3))
m_calA, m_calB, m_te = margin_batch(model, X[calA], names), margin_batch(model, X[calB], names), margin_batch(model, X[te], names)

# ---- D1: drift
a, b = platt(m_calA, y[calA])
pp = lambda m: 1 / (1 + np.exp(-(a * m + b)))
p_calB, p_te = pp(m_calB), pp(m_te)
print("=== D1 probability drift (stage-1 Platt) ===")
for tag, p in (("calB", p_calB), ("test", p_te)):
    print(f"{tag:6s} mean={p.mean():.3f} p10={np.percentile(p,10):.3f} p50={np.percentile(p,50):.3f} p90={np.percentile(p,90):.3f} pos_rate={p.mean():.3f}")
print("label pos rate: calB", round(float(y[calB].mean()), 3), " test", round(float(y[te].mean()), 3))

# ---- D2: isotonic shape
iso = Isotonic().fit(p_calB, y[calB])
print("\n=== D2 isotonic curve ===")
print("breakpoints:", len(iso.xs))
print(" xs:", [round(float(v), 3) for v in iso.xs[:12]], "...")
print(" ys:", [round(float(v), 3) for v in iso.ys[:12]], "...")

# ---- D3: calibrator selection on calB-val (70/30 split of calB)
rng3 = np.random.RandomState(SEED)
by_fam_calB = defaultdict(list)
for k, i in enumerate(calB):
    by_fam_calB[fam_of[i]].append(k)
idx_all = np.arange(len(calB))
rng3.shuffle(idx_all)
n_val = int(0.3 * len(idx_all))
val_idx = set(idx_all[:n_val])
val = np.array([k for k in idx_all if k in val_idx])
fitb = np.array([k for k in idx_all if k not in val_idx])
print(f"\n=== D3 calibrator selection on calB-val (n={len(val)}) ===")
yv, pv = y[calB[val]], p_calB[val]

def ece10(yy, pp_):
    return ece(yy, pp_, n_bins=10)

variants = {}
variants["identity(platt)"] = pv
# temperature scaling on fitb (1 param on logit scale)
from scipy.optimize import minimize_scalar
def nll_temp(T):
    z = np.log(np.clip(p_calB[fitb], 1e-6, 1 - 1e-6) / (1 - np.clip(p_calB[fitb], 1e-6, 1 - 1e-6)))
    q = 1 / (1 + np.exp(-z / T))
    zz = np.log(np.clip(pv, 1e-6, 1 - 1e-6) / (1 - np.clip(pv, 1e-6, 1 - 1e-6)))
    qq = 1 / (1 + np.exp(-zz / T))
    return -np.mean(yv * np.log(np.clip(qq, 1e-9, 1)) + (1 - yv) * np.log(np.clip(1 - qq, 1e-9, 1)))
best_T = minimize_scalar(nll_temp, bounds=(0.2, 5.0), method="bounded").x
zz = np.log(np.clip(pv, 1e-6, 1 - 1e-6) / (1 - np.clip(pv, 1e-6, 1 - 1e-6)))
variants[f"temperature(T={best_T:.2f})"] = 1 / (1 + np.exp(-zz / best_T))
# isotonic fit on fitb
iso2 = Isotonic().fit(p_calB[fitb], y[calB[fitb]])
variants["isotonic"] = iso2(pv)
# per-family Platt (Mondrian calibration) fit on fitb
fam_fitb = [fam_of[calB[k]] for k in fitb]
fam_val = [fam_of[calB[k]] for k in val]
pfp = {}
for f in sorted(set(fam_fitb)):
    kk = [j for j, ff in enumerate(fam_fitb) if ff == f]
    if len(kk) >= 15:
        mm = m_calB[fitb[kk]]
        try:
            pfp[f] = platt(mm, y[calB[fitb[kk]]])
        except Exception:
            pfp[f] = None
out_pfp = pv.copy()
for j, f in enumerate(fam_val):
    if pfp.get(f):
        aa, bb = pfp[f]
        out_pfp[j] = 1 / (1 + np.exp(-(aa * m_calB[val[j]] + bb)))
variants["per-family Platt"] = out_pfp

for nm, q in variants.items():
    print(f"  {nm:28s} ECE10={ece10(yv, q):.4f}  Brier={np.mean((q - yv) ** 2):.4f}")

# ---- D4: base rates per family
print("\n=== D4 family base rates ===")
fam_te_arr = [fam_of[i] for i in te]
for f in sorted(set(fam_of[i] for i in calB) | set(fam_te_arr)):
    cb = [k for k, i in enumerate(calB) if fam_of[i] == f]
    tst = [k for k, i in enumerate(te) if fam_te_arr[k] == f]
    print(f"  {f:12s} calB n={len(cb):3d} pos={float(y[calB[cb]].mean()) if cb else float('nan'):.3f}   test n={len(tst):3d} pos={float(y[te[tst]].mean()) if tst else float('nan'):.3f}")
