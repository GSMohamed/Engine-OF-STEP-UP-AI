"""build_benchmark.py — reconstruct the external IT benchmark from
`facehuggerapoorv/resume-jd-match` (HF) into data/processed/benchmark_it.parquet.

Each HF row is one templated text:
    "For the given job description <<JD>> the resume: <<CV>>. The result is, LABEL"
with label in {Good Fit, Potential Fit, No Fit} (the label COLUMN is
authoritative — the test split strips the in-text label).

This script was missing from the repo (it lived only in the owner's
environment, where it produced 2,520 pairs / 63 CV / 125 JD). Its exact
historical filter could not be recovered from the current public HF revision
(no candidate predicate reproduces those counts), so this reconstruction
uses ONE deterministic, documented rule instead:

    IT benchmark = unique (cv, jd) text pairs where BOTH sides pass
    TechScope (strict) — i.e. tech-CV x tech-JD, matching the project's
    Tech-only specialization decision (TECH_SCOPE.md).

label    = 1 if label3 in {Good Fit, Potential Fit} else 0
label3   = the original three-way human label
Determinism: rows processed in file order (train then test); first
occurrence wins for duplicated (cv, jd) pairs; no sampling, no seed needed.

To keep the pipeline runnable offline, the HF parquet files are cached at
data/raw/hf_benchmark/{train,test}.parquet (download once with:
  curl -L https://huggingface.co/datasets/facehuggerapoorv/resume-jd-match/resolve/main/data/train-00000-of-00001.parquet
  curl -L https://huggingface.co/datasets/facehuggerapoorv/resume-jd-match/resolve/main/data/test-00000-of-00001.parquet
)
"""
import json
import os
import sys

import pandas as pd

sys.path.insert(0, "/home/z/my-project/system")
from scope.tech_scope import TechScope  # noqa: E402

HF_DIR = "/home/z/my-project/data/raw/hf_benchmark"
OUT = "/home/z/my-project/data/processed/benchmark_it.parquet"
OUT_REPORT = "/home/z/my-project/data/processed/benchmark_build_report.json"

PRE = "For the given job description <<"
MID = ">> the resume: <<"
POST = ">>. The result is, "


def parse(t):
    if not t.startswith(PRE):
        return None
    i = t.find(MID)
    if i < 0:
        return None
    j = t.rfind(POST)
    if j < i:
        return None
    return t[len(PRE):i], t[i + len(MID):j]


def load_rows():
    rows = []
    for name in ("train", "test"):
        p = os.path.join(HF_DIR, f"{name}.parquet")
        df = pd.read_parquet(p)
        for t, lab3 in zip(df["text"], df["label"]):
            parts = parse(t)
            if parts is None:
                raise ValueError(f"unparseable row in {name}")
            jd, cv = parts
            rows.append((jd, cv, str(lab3).strip()))
    return rows


def main():
    rows = load_rows()
    uniq = {}
    dup = 0
    for jd, cv, lab in rows:
        k = (jd, cv)
        if k in uniq:
            dup += 1
            if uniq[k] != lab:
                print(f"WARNING: duplicate pair with conflicting label: {lab} vs {uniq[k]}")
        else:
            uniq[k] = lab
    print(f"rows={len(rows)} unique_pairs={len(uniq)} dups={dup}")

    scope = TechScope()
    ujd = {k[0] for k in uniq}
    ucv = {k[1] for k in uniq}
    jd_in = {t: scope.classify(t).in_scope for t in ujd}
    cv_in = {t: scope.classify(t).in_scope for t in ucv}

    kept = [(jd, cv, lab) for (jd, cv), lab in uniq.items() if jd_in[jd] and cv_in[cv]]
    recs = [
        {
            "cv": cv,
            "jd": jd,
            "label": 1 if lab in ("Good Fit", "Potential Fit") else 0,
            "label3": lab,
        }
        for jd, cv, lab in kept
    ]
    df = pd.DataFrame(recs, columns=["cv", "jd", "label", "label3"])
    df.to_parquet(OUT)

    from collections import Counter
    report = {
        "source": "facehuggerapoorv/resume-jd-match (HF, revision bfab7ac)",
        "rule": "unique (cv,jd) pairs, BOTH sides TechScope-strict in scope",
        "rows_total": len(rows),
        "unique_pairs": len(uniq),
        "duplicates_dropped": dup,
        "pairs_kept": len(kept),
        "unique_cvs": int(df["cv"].nunique()),
        "unique_jds": int(df["jd"].nunique()),
        "label_dist": {str(k): int(v) for k, v in df["label"].value_counts().items()},
        "label3_dist": {str(k): int(v) for k, v in df["label3"].value_counts().items()},
        "deviation_note": (
            "owner-env historical build_benchmark.py produced 2,520 pairs / 63 CV / "
            "125 JD; that exact filter is not recoverable from the current public HF "
            "revision, so this rebuild is documented here and fully deterministic"
        ),
    }
    json.dump(report, open(OUT_REPORT, "w"), ensure_ascii=False, indent=1)
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
