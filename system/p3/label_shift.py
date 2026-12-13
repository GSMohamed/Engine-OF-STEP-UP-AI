"""P3-max — label-shift-adaptive calibration (EM prior + BBSE cross-check).

The frozen-test failure mode documented in P3 (ECE 0.24, threshold transfer
collapse) is driven by a PRIOR shift: the test partition's positive rate
(0.4251) differs from the train-partition calibration slices (0.19). Label
shift is correctable WITHOUT test labels — the estimator sees only unlabeled
target predictions. This module implements the two standard estimators and
the full adjusted pipeline:

  EM prior estimation (Saerens et al. 2002, "Using sensible reasoning to
  obtain the right class posteriors"): treat target labels as missing,
  E-step r_i = P_T(1|x_i) under current prior, M-step pi_T = mean(r).
  Identifiable from source-calibrated probs; converges to a fixed point
  where mean(adjusted target probs) == estimated prior.

  BBSE (Lipton et al. 2018, "Detecting and Correcting for Label Shift with
  Black Box Predictors"): confusion matrix of hard predictions on source,
  moment-match target hard-prediction rates, solve for importance weights.
  Used as an independent cross-check of EM.

  Prior adjustment: P_T(1|x) = p_B(1|x)*w1 / (p_B*w1 + (1-p_B)*w0),
  w_y = pi_T(y)/pi_B(y).

  Weighted conformal (label-shift special case of Tibshirani et al. 2019,
  "Conformal Prediction Under Covariate Shift"): calibration scores carry
  importance weights w(y_i); quantiles are weighted with an effective-sample
  finite-sample correction.

  Weighted thresholds/metrics: precision/recall/F-beta computed with weights
  w(y_i) on the source slice — the target-distribution estimate of the
  operating point.

Honesty: the estimator never touches target labels. The frozen test's y is
used ONLY for the single one-shot measurement in label_shift_apply.py.
The method itself is validated on SIMULATED shifts inside the train
partition (label_shift_simulate.py) before it is applied.
"""
import numpy as np


def estimate_prior_em(p_source, pi1_init=None, max_iter=200, tol=1e-8,
                      bounds=(1e-4, 1 - 1e-4)):
    """Target prior of class 1 from unlabeled, SOURCE-calibrated probs.

    p_source: array of P_B(1|x_i) for TARGET points (calibrated on source).
    Returns pi_T1. Assumes p_source is calibrated on the source distribution
    and the shift is (approximately) label shift. Bounds only guard against
    degenerate fixed points (all-zero/all-one probs), not the estimate.
    """
    p = np.asarray(p_source, dtype=float)
    pi1 = float(pi1_init) if pi1_init is not None else float(np.clip(p.mean(), *bounds))
    pi1 = float(np.clip(pi1, *bounds))
    for _ in range(max_iter):
        r1 = p * pi1 / (p * pi1 + (1 - p) * (1 - pi1))
        new = float(np.clip(r1.mean(), *bounds))
        if abs(new - pi1) < tol:
            pi1 = new
            break
        pi1 = new
    return pi1


def estimate_prior_bbse(p_source_cal, y_source, p_target_cal, hard_thr=0.5):
    """BBSE closed-form estimate of the target class-1 prior.

    Confusion matrix C[j, y] = P_B(j | y) from the labeled SOURCE slice with
    hard predictions at hard_thr; target moment mu_T[j] = P_T(j) from
    unlabeled target hard predictions. Solves C @ w = mu_T, then
    pi_T = w * pi_B elementwise. Returns (pi_T1, weights) or (None, None) if
    C is singular (degenerate classifier).
    """
    ps = np.asarray(p_source_cal, dtype=float)
    pt = np.asarray(p_target_cal, dtype=float)
    ys = np.asarray(y_source)
    C = np.zeros((2, 2))
    for y in (0, 1):
        m = ys == y
        if not m.any():
            return None, None
        pred1 = (ps[m] >= hard_thr).mean()
        C[1, y] = pred1
        C[0, y] = 1 - pred1
    if abs(np.linalg.det(C)) < 1e-12:
        return None, None
    mu = np.array([1 - (pt >= hard_thr).mean(), (pt >= hard_thr).mean()])
    # mu_T[j] = sum_y C[j,y] * P_T(y)  =>  solving C @ v = mu_T yields v = P_T
    # directly (Lipton et al. 2018, eq. 5). w = P_T / P_B are the importance
    # weights; do NOT multiply v by pi_b again.
    pi_t = np.linalg.solve(C, mu)
    if (pi_t <= 0).any():                # invalid estimate -> clip honestly
        pi_t = np.clip(pi_t, 1e-4, 0.9999)
    pi_b = np.array([float((ys == 0).mean()), float((ys == 1).mean())])
    w = np.clip(pi_t / np.maximum(pi_b, 1e-9), 1e-6, None)
    return float(pi_t[1]), w


def adjust_probs(p, pi1_source, pi1_target):
    """Prior odds correction: source posteriors -> target posteriors."""
    p = np.asarray(p, dtype=float)
    w1 = pi1_target / max(pi1_source, 1e-9)
    w0 = (1 - pi1_target) / max(1 - pi1_source, 1e-9)
    return (p * w1) / np.clip(p * w1 + (1 - p) * w0, 1e-12, None)


def weights_for(y, pi1_source, pi1_target):
    """Importance weights w(y_i) = pi_T(y)/pi_B(y), aligned to labels."""
    y = np.asarray(y)
    w1 = pi1_target / max(pi1_source, 1e-9)
    w0 = (1 - pi1_target) / max(1 - pi1_source, 1e-9)
    return np.where(y == 1, w1, w0)


def weighted_quantile(scores, weights, level):
    """Weighted quantile with effective-sample finite-sample correction.

    level is adjusted by (n_eff+1)/n_eff as in the standard conformal
    finite-sample correction, where n_eff = (Σw)²/Σ(w²) (Kish).
    """
    s = np.asarray(scores, dtype=float)
    w = np.asarray(weights, dtype=float)
    order = np.argsort(s)
    s, w = s[order], w[order]
    n_eff = (w.sum() ** 2) / max(np.sum(w ** 2), 1e-12)
    adj = min(1.0, level * (n_eff + 1) / n_eff)
    cum = np.cumsum(w) / max(w.sum(), 1e-12)
    idx = int(np.searchsorted(cum, adj))
    return float(s[min(idx, len(s) - 1)])


def weighted_prf(y, pred, w):
    """Precision/recall/F1/F-beta(1.5) under target-tilted weights."""
    y = np.asarray(y); pred = np.asarray(pred); w = np.asarray(w, dtype=float)
    tp = float(w[(pred == 1) & (y == 1)].sum())
    fp = float(w[(pred == 1) & (y == 0)].sum())
    fn = float(w[(pred == 0) & (y == 1)].sum())
    tn = float(w[(pred == 0) & (y == 0)].sum())
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    beta = 1.5
    fb = (1 + beta ** 2) * prec * rec / (beta ** 2 * prec + rec) if prec + rec else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    acc = (tp + tn) / max(tp + fp + fn + tn, 1e-12)
    return dict(precision=prec, recall=rec, f1=f1, fbeta=fb, accuracy=acc)


def estimate_prior(p_target, p_source_cal, y_source, disagree_tol=0.05):
    """Primary prior estimator: BBSE (closed form; robust to probability
    miscalibration because it only inverts the hard-prediction confusion
    matrix). EM is run as a cross-check, INITIALIZED from BBSE: EM is only
    consistent when source posteriors are exactly calibrated — with
    miscalibrated scores it can drift past the truth (documented in
    label_shift_simulate.py), so it never overrides BBSE, only flags
    disagreement (which suggests the shift is not purely label shift).

    Returns dict(pi1=..., pi1_em=..., agree=..., method="bbse-primary").
    """
    pi_bbse, _ = estimate_prior_bbse(p_source_cal, y_source, p_target)
    if pi_bbse is None:                     # degenerate confusion matrix
        pi_em = estimate_prior_em(p_target)
        return {"pi1": pi_em, "pi1_em": pi_em, "agree": True,
                "method": "em-fallback", "note": "BBSE singular; EM only"}
    pi_em = estimate_prior_em(p_target, pi1_init=pi_bbse)
    agree = abs(pi_em - pi_bbse) <= disagree_tol
    return {"pi1": float(pi_bbse), "pi1_em": float(pi_em), "agree": bool(agree),
            "method": "bbse-primary+em-crosscheck"}


def ece_bins(y, p, n_bins=15, w=None):
    """(Weighted) expected calibration error, equal-width bins."""
    y = np.asarray(y); p = np.asarray(p, dtype=float)
    w = np.ones(len(p)) if w is None else np.asarray(w, dtype=float)
    bins = np.clip((p * n_bins).astype(int), 0, n_bins - 1)
    total = w.sum()
    e = 0.0
    for b in range(n_bins):
        m = bins == b
        if m.any() and w[m].sum() > 0:
            wm = w[m].sum() / total
            e += wm * abs(np.average(y[m], weights=w[m]) - np.average(p[m], weights=w[m]))
    return float(e)
