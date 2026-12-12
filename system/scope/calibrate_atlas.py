"""Calibrate + report the TechScope classifier on the labeled atlas corpus.

Ground truth: resume_atlas.csv categories (13,889+ resumes, 24 categories).
TECH_CATEGORIES below is the project's official scope decision — documented
in docs/TECH_SCOPE.md. Adjacent categories (Business Analyst, Digital Media,
Designing) are OUT of the strict scope: mostly non-engineering work.

Output: data/processed/tech_scope_calibration.json
  * confusion matrix + precision/recall/F1 for tech detection
  * per-category tech recall and false-positive sources
  * the operating rule actually shipped in tech_scope.py
"""
import json
import sys

import pandas as pd

sys.path.insert(0, "/home/z/my-project/system")
from scope.tech_scope import TechScope  # noqa: E402

ATLAS = "/home/z/my-project/data/raw/resume_atlas.csv"
OUT = "/home/z/my-project/data/processed/tech_scope_calibration.json"

# ---- the official scope decision (documented, reviewed by project owner) ----
# The 49 official tracks (tracks_data.json) are ALL tech tracks and include
# Business Analyst (#14), Product Manager, Scrum Master, UI/UX Designer —
# so the atlas Business Analyst category is IN scope ground truth.
TECH_CATEGORIES = {
    "Java Developer", "SQL Developer", "Python Developer", "React Developer",
    "DotNet Developer", "Blockchain", "Data Science", "ETL Developer",
    "Database", "DevOps", "Information Technology", "Network Security Engineer",
    "SAP Developer", "Testing", "Web Designing", "Business Analyst",
}
# Unambiguous NON-tech: the engine must route these OUT.
CLEAR_NON_TECH = {
    "Education", "Electrical Engineering", "Mechanical Engineer", "Sales",
    "Civil Engineer", "Human Resources", "Accountant", "Operations Manager",
    "Building and Construction", "Aviation", "Finance", "Public Relations",
    "Health and Fitness", "Arts", "Apparel", "Banking", "Automobile",
    "Agriculture", "Advocate", "Food and Beverages",
}
# Tech-INDUSTRY-adjacent: mixed populations (IT PMO, IT consultants, web
# content creators, web designers, call-center tech support, tech-org
# managers). Their resumes carry genuine tech tooling; routing them
# in-scope is a DELIBERATE, documented choice. NOT counted as FP.
ADJACENT_CATEGORIES = {
    "Consultant", "Digital Media", "Designing", "Architecture", "PMO", "BPO",
    "Management",
}


def main():
    df = pd.read_csv(ATLAS)
    df["is_tech"] = df["Category"].isin(TECH_CATEGORIES)
    scope = TechScope()

    # classify ONCE per resume (the classifier is deterministic)
    preds, fams = [], []
    for text in df["Text"]:
        d = scope.classify(str(text))
        preds.append(d.in_scope)
        fams.append(d.family)
    df["pred"] = preds
    df["family"] = fams

    rows = []
    for cat, sub in df.groupby("Category"):
        is_tech = cat in TECH_CATEGORIES
        tp = int((sub["pred"]).sum()) if is_tech else 0
        fn = int((~sub["pred"]).sum()) if is_tech else 0
        fp = int((sub["pred"]).sum()) if not is_tech else 0
        tn = int((~sub["pred"]).sum()) if not is_tech else 0
        rows.append({
            "category": cat, "n": len(sub),
            "label": "tech" if is_tech else (
                "adjacent" if cat in ADJACENT_CATEGORIES else "non_tech"),
            "pred_in_scope": tp + fp,
            "recall_tech": round(tp / (tp + fn), 4) if (tp + fn) else None,
            "fp_rate_non_tech": round(fp / (fp + tn), 4) if (fp + tn) else None,
        })

    tp = int((df["is_tech"] & df["pred"]).sum())
    fp = int((~df["is_tech"] & df["pred"]).sum())
    fn = int((df["is_tech"] & ~df["pred"]).sum())
    tn = int((~df["is_tech"] & ~df["pred"]).sum())

    # --- honest 3-way reporting ---
    # A) tech detection: recall on the 16 tech categories
    # B) non-tech rejection: false-accept rate on the 21 CLEAR non-tech cats
    # C) adjacent acceptance: in-scope rate on the 6 adjacent cats (deliberate)
    clear = df[df["Category"].isin(CLEAR_NON_TECH)]
    adj = df[df["Category"].isin(ADJACENT_CATEGORIES)]
    adj_accept = float(adj["pred"].mean()) if len(adj) else None
    clear_fp = float(clear["pred"].mean()) if len(clear) else None

    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0

    report = {
        "corpus": "resume_atlas.csv",
        "n_total": int(len(df)),
        "n_tech_label": int(df["is_tech"].sum()),
        "n_clear_non_tech": int(len(clear)),
        "n_adjacent": int(len(adj)),
        "rule": "tech_score>=2 AND tech_score>anti_effective (ERP rule: see tech_scope.py)",
        "confusion_strict": {"tp": int(tp), "fp": int(fp), "fn": int(fn), "tn": int(tn)},
        "precision_vs_tech_labels": round(prec, 4),
        "recall_tech": round(rec, 4),
        "f1_tech": round(f1, 4),
        "A_tech_detection": {
            "recall_on_16_tech_categories": round(rec, 4),
            "missed": int(fn),
        },
        "B_non_tech_rejection": {
            "false_accept_rate_on_clear_non_tech": round(clear_fp, 4),
            "n_clear_non_tech": int(len(clear)),
            "accepted_wrongly": int(clear["pred"].sum()),
        },
        "C_adjacent_acceptance": {
            "in_scope_rate_on_adjacent": round(adj_accept, 4) if adj_accept is not None else None,
            "n_adjacent": int(len(adj)),
            "note": "deliberate: IT-PMO/consultants/web-designers/BPO-tech carry real tech tooling",
        },
        "per_category": sorted(rows, key=lambda r: -r["n"]),
    }
    json.dump(report, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(json.dumps({k: v for k, v in report.items() if k != "per_category"},
                     indent=2, ensure_ascii=False))
    print("\n--- tech categories recall ---")
    for r in report["per_category"]:
        if r["label"] == "tech":
            print(f"  {r['category']:28} n={r['n']:4}  recall={r['recall_tech']}")
    print("\n--- worst false-positive sources (non-tech predicted in-scope) ---")
    for r in sorted(report["per_category"], key=lambda r: -(r["fp_rate_non_tech"] or 0))[:8]:
        if r["label"] != "tech":
            print(f"  {r['category']:28} n={r['n']:4}  fp_rate={r['fp_rate_non_tech']}")


if __name__ == "__main__":
    main()
