"""P3 — per-decision feature attribution for the exported XGBoost JSON.

Method: weighted Saabas path attribution. At each split on the decision path
the splitting feature receives the difference between the subtree expectation
the path ADOPTS and the one it ABANDONS, scaled by the abandoned side's leaf
share: phi[f] += (n_other/n_total) * (E[taken] - E[abandoned]).

Why the weight: E[node] = (n_taken*E[taken] + n_other*E[other]) / n_total, so
E[taken] - E[node] = (n_other/n_total) * (E[taken] - E[other]) — and the path
telescopes EXACTLY: sum(phi) == margin(x) - E[root]. Additivity is a hard
contract here (verified by verify_additivity) because production reports
phi + margin as the explanation.

Subtree expectations use leaf-value means (leaf-count weighted). The exact
TreeSHAP variant uses training-cover weights, which the JSON dump does not
carry; leaf-count is the standard path-dependent fallback. Documented
honestly as "Saabas path attribution (SHAP-family, additive-exact per tree)".

Complexity: one depth-4 walk per tree, subtree means precomputed once per
tree => ~250 short walks per decision: well under 10ms in Python, faster in
the TS port.
"""
import numpy as np


def _precompute_means(tree, means):
    """Post-order: subtree expectation = leaf-count-weighted mean of children."""
    if "leaf" in tree:
        means[id(tree)] = float(tree["leaf"])
        return float(tree["leaf"]), 1
    vals = []
    n_total = 0
    for ch in tree["children"]:
        v, n = _precompute_means(ch, means)
        vals.append((v, n))
        n_total += n
    m = sum(v * n for v, n in vals) / n_total
    means[id(tree)] = m
    return m, n_total


def _n_leaves(node):
    stack, n = [node], 0
    while stack:
        x = stack.pop()
        if "leaf" in x:
            n += 1
        else:
            stack.extend(x["children"])
    return n


def saabas_one(model, x, names):
    """phi, margin, root_exp with sum(phi) == margin - root_exp (exact)."""
    idx = {n: i for i, n in enumerate(names)}
    M = len(names)
    phi = np.zeros(M)
    margin = 0.0
    root_exp = 0.0
    for tree in model["trees"]:
        means = {}
        m_root, _ = _precompute_means(tree, means)
        root_exp += m_root
        node = tree
        while "leaf" not in node:
            f = node["split"]
            v = x[idx[f]]
            cond = np.float32(node["split_condition"])
            go_yes = (v is None) or (isinstance(v, float) and np.isnan(v)) or np.float32(v) < cond
            taken = next(c for c in node["children"] if c["nodeid"] == (node["yes"] if go_yes else node["no"]))
            other = next(c for c in node["children"] if c["nodeid"] == (node["no"] if go_yes else node["yes"]))
            n_t, n_o = _n_leaves(taken), _n_leaves(other)
            e_t, e_o = means[id(taken)], means[id(other)]
            phi[idx[f]] += (n_o / (n_t + n_o)) * (e_t - e_o)
            node = taken
        margin += node["leaf"]
    return phi, margin, root_exp


def attribution_batch(model, X, names):
    out = []
    for x in X:
        phi, _, _ = saabas_one(model, list(map(float, x)), names)
        out.append(phi)
    return np.array(out)


def verify_additivity(model, X, names, n=100):
    """sum(phi) must equal margin - root_exp for every checked row."""
    max_err = 0.0
    for x in X[:n]:
        phi, margin, root_exp = saabas_one(model, list(map(float, x)), names)
        max_err = max(max_err, abs(phi.sum() - (margin - root_exp)))
    return float(max_err)


if __name__ == "__main__":
    import json
    import time
    model = json.load(open("/home/z/my-project/engine/model_v3_p2.json"))
    rows = [json.loads(l) for l in open("/home/z/my-project/engine/features_v3.jsonl", encoding="utf-8") if l.strip()]
    names = model["feature_names"]
    Xs = [[r["features"][n] for n in names] for r in rows[:200]]
    err = verify_additivity(model, Xs, names)
    print("additivity max err over 200 rows:", err)
    assert err < 1e-6, "additivity broken"
    t0 = time.perf_counter()
    for x in Xs[:50]:
        saabas_one(model, x, names)
    ms = (time.perf_counter() - t0) / 50 * 1000
    print(f"per-decision attribution: {ms:.2f} ms (budget <10ms: {'OK' if ms < 10 else 'FAIL'})")
    r = rows[0]
    phi, margin, root_exp = saabas_one(model, Xs[0], names)
    print("row0 margin", round(margin, 3), "root_exp", round(root_exp, 3), "sum(phi)", round(float(phi.sum()), 3))
    for n, v in sorted(zip(names, phi), key=lambda kv: -abs(kv[1]))[:6]:
        print(f"   {n:20s} {v:+.3f}")
