"""P6-a — EXPANSION pair builder: wider official JD paths (49 tracks).

The honest limitation being fixed (P4_REPORT §6 / P5_REPORT §5):
  "JDs بمسارات رسمية أكثر" — the frozen test had only 45 steerable pairs
  across 2 paths (Data Scientist 23, DevOps 22) because steerable pairs are
  those whose JD carries an official 'Job Title: <track>' header.

Design (label-by-design, same provenance logic as P1 mining):
  * CV side  — atlas_tech CVs (16 tech categories, ground-truth labels)
  * JD side  — OFFICIAL track JDs from tracks_data.json, now emitted with an
               explicit 'Job Title: <track_name>' header so every pair is
               ROUTABLE (PTS) and family-assignable (conformal).
  Pair rules per sampled CV (same as P1 mining, JD variant rotation):
    POS  — CV x JD of its own track              (label 1)
    HN-A — CV x JD of a SAME-family other track   (label 0)
    HN-B — CV x JD of an ADJACENT-family track    (label 0)
    HN-C — CV x JD of max-overlap other track     (label 0)

FROZEN TEST v2 protocol (written BEFORE any training; seed 2027):
  * 20% of sampled CVs per category (stratified) -> frozen test v2.
  * Test pairs use JD variant index 2 ONLY; train pairs use variants 0/1 —
    so test JD texts are NEVER seen during fitting (JD-text-disjoint) and
    test CVs are disjoint from fit CVs (CV-disjoint): double-disjoint.
  * The ORIGINAL frozen test (287, seed 42 over pairs_v2) stays untouched
    and is excluded from any v4 fitting slice (handled in train_v4.py).

Output: engine/pairs_expansion.json (+ data/results/p6_expansion_report.json)
"""
import json
import random
import time
import sys
from collections import Counter, defaultdict

import pandas as pd

sys.path.insert(0, "/home/z/my-project/system")
from scope.tech_scope import _FAMILY_MATCHERS, TechScope  # noqa: E402

ATLAS_TECH = "/home/z/my-project/data/processed/atlas_tech.parquet"
TRACKS = "/home/z/my-project/data/processed/tracks_data.json"
OUT_PAIRS = "/home/z/my-project/engine/pairs_expansion.json"
OUT_REPORT = "/home/z/my-project/data/results/p6_expansion_report.json"

SEED = 2027
N_CVS_PER_CAT = 150
TEST_FRAC = 0.20

# ---- atlas category -> (engine family, official-track candidates) [P1 miner map]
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
_tracks = json.load(open(TRACKS, encoding="utf-8"))
FAM_TO_TRACKS["__all__"] = [t["track_name"] for t in _tracks]
scope = TechScope()
for t in _tracks:
    text = t["track_name"] + " " + " ".join(t.get("recommendation_keywords", []))
    d = scope.classify(text)
    if d.family:
        FAM_TO_TRACKS[d.family].append(t["track_name"])


def terms_of(text):
    return {t for fam, ms in _FAMILY_MATCHERS.items() for t, rx in ms if rx.search(text)}


def jaccard(a, b):
    return len(a & b) / len(a | b) if (a or b) else 0.0


def jd_payload(by_name, track_name, variant, split):
    """Official JD with an explicit Job Title header (routable by design).

    variant: 0/1 for train, 2 for frozen-test v2 (JD-text-disjoint by
    construction: variant 2 texts are never emitted to the train side).

    REALISM (v2.1 generator, after diagnosing the standardized-JD artifact
    in the first diagnostic run): a real JD lists a SUBSET of the track's
    keywords (~10-14), not the whole 46-keyword dump that made coverage
    features degenerate. The subset is deterministic per (track, variant).
    """
    t = by_name[track_name]
    jds = t.get("job_descriptions", [])
    kws = t.get("recommendation_keywords", [])
    body = jds[variant % len(jds)]["text"] if jds else ""
    r = random.Random(f"{track_name}|{variant}")
    n_req = min(len(kws), 10 + r.randrange(5))      # 10-14 requirements
    req_subset = sorted(r.sample(kws, n_req))
    jd_id = f"p6t:{track_name}" if split == "test" else f"p6:{track_name}"
    req_lines = "\n".join(f"- {k}" for k in req_subset)
    text = (f"Job Title: {track_name}\n{body}\n"
            f"Requirements:\n{req_lines}")
    return {"id": jd_id, "title": track_name, "text": text, "track": track_name}, kws


def main():
    rng = random.Random(SEED)
    df = pd.read_parquet(ATLAS_TECH)
    by_name = {t["track_name"]: t for t in _tracks}
    cats = sorted(CAT_TO_TRACKS.keys())

    train_cvs, test_cvs = [], []
    for c in cats:
        sub = df[df["Category"] == c]
        idxs = list(sub.index)
        rng.shuffle(idxs)
        take = min(N_CVS_PER_CAT, len(idxs))
        chosen = idxs[:take]
        n_test = max(1, int(round(take * TEST_FRAC)))
        test_cvs += chosen[:n_test]
        train_cvs += chosen[n_test:]
    rng.shuffle(train_cvs)
    rng.shuffle(test_cvs)

    pairs = []
    stats = Counter()
    tracks_in = Counter()
    tracks_te = Counter()

    # terms_of() runs the full matcher set over a text — cache per JD payload
    _jd_cache = {}

    def jd_terms_of(jd, kws):
        key = (jd["id"], jd["text"])
        if key not in _jd_cache:
            _jd_cache[key] = terms_of(jd["text"])
        return _jd_cache[key] | set(kws)

    def emit(cv_idx, cv_cat, cv_text, jd, kws, rule, label, split):
        jd_terms = jd_terms_of(jd, kws)
        key = ("cv", cv_idx)
        if key not in _jd_cache:
            _jd_cache[key] = terms_of(cv_text[:6000])
        cv_terms = _jd_cache[key]
        ov = round(jaccard(cv_terms, jd_terms), 4)
        pairs.append({
            "cv": {"id": f"m{cv_idx}", "text": cv_text},
            "jd": jd,
            "label": label,
            "provenance": f"p6_{rule}",
            "cv_category": cv_cat, "jd_track": jd["track"],
            "overlap": ov, "split_hint": split,
        })
        stats[rule] += 1
        if split == "test":
            tracks_te[jd["track"]] += 1
        else:
            tracks_in[jd["track"]] += 1

    for split, cv_list in (("train", train_cvs), ("test", test_cvs)):
        V = 2 if split == "train" else 1          # train variants 0/1, test variant 2
        t0 = time.time()
        for ci, cv_idx in enumerate(cv_list):
            if ci % 100 == 0:
                print(f"  [{split}] {ci}/{len(cv_list)} cv_idx={cv_idx} elapsed={time.time()-t0:.1f}s", flush=True)
            row = df.loc[cv_idx]
            cv_text, cv_cat = str(row["Text"]), row["Category"]
            fams, own_tracks = CAT_TO_TRACKS[cv_cat]
            cv_terms = terms_of(cv_text[:6000])
            variant = rng.randrange(V) if split == "train" else 2

            # POS — own official track (rotate among them)
            own = own_tracks[rng.randrange(len(own_tracks))]
            jd, kws = jd_payload(by_name, own, variant, split)
            emit(cv_idx, cv_cat, cv_text, jd, kws, "POS_own_track", 1, split)

            # HN-A — same family, different official track
            same_fam = [tn for f in fams for tn in FAM_TO_TRACKS.get(f, []) if tn not in own_tracks]
            if same_fam:
                tn = rng.choice(same_fam)
                jd, kws = jd_payload(by_name, tn, variant, split)
                emit(cv_idx, cv_cat, cv_text, jd, kws, "HN-A_same_family", 0, split)

            # HN-B — adjacent family
            adj_fams = [f for f in ADJACENT.get(fams[0], []) if f not in fams]
            adj_tracks = [tn for f in adj_fams for tn in FAM_TO_TRACKS.get(f, [])]
            if adj_tracks:
                tn = rng.choice(adj_tracks)
                jd, kws = jd_payload(by_name, tn, variant, split)
                emit(cv_idx, cv_cat, cv_text, jd, kws, "HN-B_adjacent_family", 0, split)

            # HN-C — max-overlap track OUTSIDE own+same-family
            pool = [tn for tn in FAM_TO_TRACKS["__all__"]
                    if tn not in own_tracks and tn not in same_fam]
            if pool:
                best_tn, best_ov = None, -1.0
                for tn in pool:
                    jd, kws = jd_payload(by_name, tn, 0, split)
                    ov = jaccard(cv_terms, jd_terms_of(jd, kws))
                    if ov > best_ov:
                        best_tn, best_ov = tn, ov
                jd, kws = jd_payload(by_name, best_tn, variant, split)
                emit(cv_idx, cv_cat, cv_text, jd, kws, "HN-C_max_overlap", 0, split)

    json.dump(pairs, open(OUT_PAIRS, "w", encoding="utf-8"), ensure_ascii=False)

    te = [p for p in pairs if p["split_hint"] == "test"]
    report = {
        "n_pairs": len(pairs),
        "n_train": len(pairs) - len(te),
        "n_test_frozen_v2": len(te),
        "rules": dict(stats),
        "labels": dict(Counter(p["label"] for p in pairs)),
        "cv_disjoint": True,
        "jd_text_disjoint": "test uses variant 2 only; train uses variants 0/1",
        "train_official_tracks": len(tracks_in),
        "test_official_tracks": len(tracks_te),
        "test_tracks_hist": dict(tracks_te),
        "seed": SEED,
        "provenance": "label-by-design (atlas_tech ground-truth CVs x official track JDs, P1 rule family)",
    }
    json.dump(report, open(OUT_REPORT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps({k: v for k, v in report.items() if k != "test_tracks_hist"},
                     indent=1, ensure_ascii=False))
    print("distinct tracks in frozen test v2:", len(tracks_te))


if __name__ == "__main__":
    main()
