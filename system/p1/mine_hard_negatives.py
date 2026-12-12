"""P1 — Hard-negative mining WITHIN the tech scope.

Why hard negatives: the current GSM model separates easy pairs but abstains
85% on the mixed benchmark and its probability distribution is degenerate —
the training pool never taught it the CONFUSABLE cases (Data Scientist vs
Data Engineer, Backend vs DevOps, QA vs Developer). Tech-only scoping makes
this worse if we keep only easy pairs, so the mining is deliberately built
on same-family confusions.

Sources:
  * atlas_tech.parquet   — 4,532 CVs, 16 labeled tech tracks
  * tracks_data.json     — the 49 OFFICIAL engine tracks, each with its own
                           job_descriptions + recommendation_keywords
                           (official provenance: a JD is in-track BY DESIGN)

Pair rules (per sampled CV):
  POS  — CV x JD of its own track              (label 1)
  HN-A — CV x JD of a SAME-family other track  (label 0)  hardest
  HN-B — CV x JD of an ADJACENT-family track   (label 0)  hard
  HN-C — CV x JD of a random OTHER tech track with max skill overlap (label 0)

Difficulty proxy (transparent, lexicon-based — the model-side difficulty is
re-scored when features v2 runs through the production TS pipeline):
  overlap = |terms(cv) ∩ terms(jd)| / |terms(jd) ∪ terms(cv)|  (Jaccard)

Output: data/processed/p1_mined_pairs.jsonl + p1_mining_report.json
Every pair carries provenance: which CV, which JD, which rule, which overlap.
"""
import json
import random
import sys
from collections import Counter, defaultdict

import pandas as pd

sys.path.insert(0, "/home/z/my-project/system")
from scope.tech_scope import (  # noqa: E402
    _FAMILY_MATCHERS, TechScope,
)

ATLAS_TECH = "/home/z/my-project/data/processed/atlas_tech.parquet"
TRACKS = "/home/z/my-project/data/processed/tracks_data.json"
OUT_PAIRS = "/home/z/my-project/data/processed/p1_mined_pairs.jsonl"
OUT_REPORT = "/home/z/my-project/data/processed/p1_mining_report.json"

# ---- atlas category -> (engine family, official-track candidates) ----
CAT_TO_TRACKS = {
    "Java Developer":       (["software_dev"],  ["Backend Developer", "Full Stack Developer"]),
    "Python Developer":     (["software_dev"],  ["Backend Developer", "Machine Learning Engineer"]),
    "DotNet Developer":     (["software_dev"],  ["Backend Developer"]),
    "React Developer":      (["web_frontend", "software_dev"], ["Frontend Developer"]),
    "Web Designing":        (["web_frontend"],  ["Frontend Developer", "UI/UX Designer"]),
    "Blockchain":           (["software_dev"],  ["Blockchain Developer"]),
    "Data Science":         (["data"],          ["Data Scientist", "Data Analyst"]),
    "ETL Developer":        (["data"],          ["Data Engineer"]),
    "SQL Developer":        (["data", "database_admin"], ["Database Administrator (DBA)", "Data Engineer"]),
    "Database":             (["database_admin", "data"], ["Database Administrator (DBA)"]),
    "DevOps":               (["infra_devops"],  ["DevOps Engineer", "Site Reliability Engineer (SRE)"]),
    "Network Security Engineer": (["security", "it_support_network"], ["Cybersecurity Engineer", "SOC Analyst", "Network Engineer"]),
    "SAP Developer":        (["sap_enterprise"], ["ERP / Salesforce Developer"]),
    "Testing":              (["qa_testing"],    ["QA / Automation Engineer"]),
    "Information Technology": (["it_support_network"], ["IT Support / Helpdesk Specialist", "System Administrator"]),
    "Business Analyst":     (["data"],          ["Business Analyst", "Data Analyst"]),
}
# family adjacency graph (HN-B source families)
ADJACENT = {
    "software_dev": ["web_frontend", "infra_devops", "data", "qa_testing"],
    "web_frontend": ["software_dev", "data"],
    "data": ["database_admin", "software_dev", "sap_enterprise"],
    "database_admin": ["data", "infra_devops"],
    "infra_devops": ["software_dev", "security", "database_admin"],
    "security": ["infra_devops", "it_support_network"],
    "it_support_network": ["security", "infra_devops"],
    "sap_enterprise": ["data"],
    "qa_testing": ["software_dev"],
}

FAM_TO_TRACKS = defaultdict(list)
for t in json.load(open(TRACKS, encoding="utf-8")):
    FAM_TO_TRACKS["__all__"].append(t["track_name"])
# map official tracks to families via their keywords (best-effort, auditable)
scope = TechScope()
for t in json.load(open(TRACKS, encoding="utf-8")):
    text = t["track_name"] + " " + " ".join(t.get("recommendation_keywords", []))
    d = scope.classify(text)
    if d.family:
        FAM_TO_TRACKS[d.family].append(t["track_name"])


def terms_of(text):
    """Distinct lexicon terms present in a text (for the overlap proxy)."""
    return {t for fam, ms in _FAMILY_MATCHERS.items() for t, rx in ms if rx.search(text)}


def jaccard(a, b):
    return len(a & b) / len(a | b) if (a or b) else 0.0


def main(seed=42, n_cvs=1260, per_cv=4):
    random.seed(seed)
    df = pd.read_parquet(ATLAS_TECH)
    tracks = json.load(open(TRACKS, encoding="utf-8"))
    by_name = {t["track_name"]: t for t in tracks}

    # stratified sample of CVs across the 16 categories
    cats = sorted(df["Category"].unique())
    per_cat = max(1, n_cvs // len(cats))
    sampled = []
    for c in cats:
        sub = df[df["Category"] == c]
        sampled += random.sample(list(sub.index), min(per_cat, len(sub)))
    random.shuffle(sampled)
    sampled = sampled[:n_cvs]

    pairs = []
    stats = Counter()
    for idx in sampled:
        row = df.loc[idx]
        cv_text, cv_cat = str(row["Text"]), row["Category"]
        fams, own_tracks = CAT_TO_TRACKS[cv_cat]
        cv_terms = terms_of(cv_text[:6000])

        def jd_text(track_name, which=0):
            jds = by_name[track_name].get("job_descriptions", [])
            kws = " ".join(by_name[track_name].get("recommendation_keywords", []))
            body = jds[which % len(jds)] if jds else ""
            return f"{track_name}. {kws}. {body}", by_name[track_name].get("recommendation_keywords", [])

        def emit(jd_t, jd_kws, rule, label, jd_track):
            jd_terms = terms_of(jd_t) | set(jd_kws)
            ov = round(jaccard(cv_terms, jd_terms), 4)
            pairs.append({
                "cv_id": int(idx), "cv_category": cv_cat,
                "jd_track": jd_track, "rule": rule, "label": label,
                "overlap": ov, "cv_family": fams[0],
            })
            stats[rule] += 1

        # POS: own track (rotate across its official tracks)
        own = own_tracks[random.randrange(len(own_tracks))]
        t, kws = jd_text(own, which=random.randrange(3))
        emit(t, kws, "POS_own_track", 1, own)

        # HN-A: same family, different track
        same_fam_tracks = [tn for f in fams for tn in FAM_TO_TRACKS.get(f, [])
                           if tn not in own_tracks]
        if same_fam_tracks:
            tn = random.choice(same_fam_tracks)
            t, kws = jd_text(tn, which=random.randrange(3))
            emit(t, kws, "HN-A_same_family", 0, tn)

        # HN-B: adjacent family
        adj_fams = [f for f in ADJACENT.get(fams[0], []) if f not in fams]
        adj_tracks = [tn for f in adj_fams for tn in FAM_TO_TRACKS.get(f, [])]
        if adj_tracks:
            tn = random.choice(adj_tracks)
            t, kws = jd_text(tn, which=random.randrange(3))
            emit(t, kws, "HN-B_adjacent_family", 0, tn)

        # HN-C: max-overlap track OUTSIDE own+same-family (the confusable one)
        excluded = set(own_tracks) | {tn for f in fams for tn in FAM_TO_TRACKS.get(f, [])}
        best_tn, best_ov = None, -1.0
        for tn in FAM_TO_TRACKS["__all__"]:
            if tn in excluded:
                continue
            t, kws = jd_text(tn, which=0)
            ov = jaccard(cv_terms, terms_of(t) | set(kws))
            if ov > best_ov:
                best_tn, best_ov = tn, ov
        if best_tn is not None and best_ov > 0:
            t, kws = jd_text(best_tn, which=random.randrange(3))
            emit(t, kws, "HN-C_max_overlap", 0, best_tn)

    with open(OUT_PAIRS, "w", encoding="utf-8") as fh:
        for p in pairs:
            fh.write(json.dumps(p, ensure_ascii=False) + "\n")

    # difficulty stats: overlap distribution by rule
    by_rule = defaultdict(list)
    for p in pairs:
        by_rule[p["rule"]].append(p["overlap"])
    report = {
        "n_cvs_sampled": len(sampled),
        "n_pairs": len(pairs),
        "labels": dict(Counter(p["label"] for p in pairs)),
        "rules": dict(stats),
        "overlap_stats_by_rule": {
            r: {"mean": round(sum(v) / len(v), 4), "max": round(max(v), 4),
                "p90": round(sorted(v)[int(len(v) * 0.9) - 1], 4)}
            for r, v in by_rule.items()
        },
        "top_HN-C_confusions": dict(Counter(
            f"{p['cv_category']} -> {p['jd_track']}"
            for p in pairs if p["rule"] == "HN-C_max_overlap").most_common(12)),
        "track_family_map": {k: v for k, v in FAM_TO_TRACKS.items() if k != "__all__"},
    }
    json.dump(report, open(OUT_REPORT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(json.dumps({k: v for k, v in report.items() if k != "track_family_map"},
                     indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
