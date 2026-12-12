"""Build the TECH-ONLY corpora (the project's scope decision, applied).

Outputs (data/processed/):
  atlas_tech.parquet     — 16 labeled tech categories (labels are ground
                           truth here; classifier NOT used for selection)
  benchmark_tech.parquet — the 2,520-pair benchmark filtered to in-scope
                           (tech) JDs via TechScope
  mehyaar_tech.json      — {filename: family} for NER resumes routed in-scope
  tech_corpora_report.json — every count, measured

P0 guarantee: this is CORPUS SELECTION, not claim extraction — the anchor
contract is untouched. The P0 gate is re-measured on the tech subset by
p0_regress_tech.py to prove zero regression.
"""
import json
import os
import sys

import pandas as pd

sys.path.insert(0, "/home/z/my-project/system")
from scope.tech_scope import TechScope  # noqa: E402
from scope.calibrate_atlas import TECH_CATEGORIES  # noqa: E402

ATLAS = "/home/z/my-project/data/raw/resume_atlas.csv"
BENCH = "/home/z/my-project/data/processed/benchmark_it.parquet"
MEHYAAR = "/home/z/my-project/data/raw/mehyaar_ner/ResumesJsonAnnotated"
OUTDIR = "/home/z/my-project/data/processed"


def main():
    scope = TechScope()
    report = {"scope_rule": "TechScope v1 (tech_score>=2 AND tech_score>anti_effective)"}

    # ---------- 1. atlas: labeled tech categories ----------
    df = pd.read_csv(ATLAS)
    at = df[df["Category"].isin(TECH_CATEGORIES)].copy()
    at["text_len"] = at["Text"].str.len()
    at.to_parquet(os.path.join(OUTDIR, "atlas_tech.parquet"))
    report["atlas"] = {
        "total": int(len(df)),
        "tech_selected": int(len(at)),
        "per_category": at["Category"].value_counts().to_dict(),
        "median_chars": int(at["text_len"].median()),
    }

    # ---------- 2. benchmark: filter to in-scope JDs (lenient JD rule) ----------
    b = pd.read_parquet(BENCH)
    jd_scope = [scope.classify(t, lenient=True) for t in b["jd"]]
    cv_scope = [scope.classify(t) for t in b["cv"]]
    b2 = b.copy()
    b2["jd_in_scope"] = [d.in_scope for d in jd_scope]
    b2["cv_in_scope"] = [d.in_scope for d in cv_scope]
    b2["jd_family"] = [d.family for d in jd_scope]
    b2["cv_family"] = [d.family for d in cv_scope]
    tech = b2[b2["jd_in_scope"]].copy()
    tech.to_parquet(os.path.join(OUTDIR, "benchmark_tech.parquet"))
    report["benchmark"] = {
        "total_pairs": int(len(b)),
        "jd_in_scope": int(b2["jd_in_scope"].sum()),
        "cv_in_scope": int(b2["cv_in_scope"].sum()),
        "both_in_scope": int((b2["jd_in_scope"] & b2["cv_in_scope"]).sum()),
        "kept_pairs_jd_filter": int(len(tech)),
        "kept_label_dist": tech["label"].value_counts().to_dict(),
        "kept_label3_dist": tech["label3"].value_counts().to_dict(),
        "jd_family_dist": pd.Series([d.family or "none" for d in jd_scope]).value_counts().to_dict(),
    }

    # ---------- 3. mehyaar NER: tech subset ----------
    files = sorted(os.listdir(MEHYAAR))
    fams, kept = {}, []
    for fn in files:
        try:
            d = json.load(open(os.path.join(MEHYAAR, fn), encoding="utf-8"))
            dec = scope.classify(d.get("text", ""))
            fams[fn] = dec.family if dec.in_scope else None
            if dec.in_scope:
                kept.append(fn)
        except Exception:
            fams[fn] = "ERROR"
    json.dump({"tech_files": kept, "families": fams, "total": len(files)},
              open(os.path.join(OUTDIR, "mehyaar_tech.json"), "w"), indent=1)
    from collections import Counter
    fam_counts = Counter(v for v in fams.values() if v)
    report["mehyaar_ner"] = {
        "total": len(files),
        "tech_selected": len(kept),
        "family_dist": dict(fam_counts.most_common()),
    }

    json.dump(report, open(os.path.join(OUTDIR, "tech_corpora_report.json"), "w"),
              ensure_ascii=False, indent=2)
    print(json.dumps(report, indent=2, ensure_ascii=False)[:2600])


if __name__ == "__main__":
    main()
