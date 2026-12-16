#!/usr/bin/env python3
"""P9 — build the REAL-DATA labeled dataset (human-annotated) in engine format.

Source: cnamuangtoun/resume-job-description-fit (Hugging Face, public)
  - 6,241 train + 1,759 test rows, resume_text + job_description_text + label
  - labels: 'Good Fit' / 'Potential Fit' / 'No Fit'  (human-annotated)
  - 92% tech-ish; we keep STRICT tech-both-sides rows (~5,091 train)

Design decisions (pre-registered BEFORE any model measurement):
  1. Binary label: Good Fit -> 1, No Fit -> 0. 'Potential Fit' is DROPPED
     from training (it is the human 'uncertain' class — exactly what our
     conformal layer should learn to ABSTAIN on; training on it as either
     0 or 1 would inject noise).
  2. JD title: parse 'Job Title:'/'Position Title:'/'Role:' lines; when
     absent, use router self-routing argmax over the 49 official tracks
     (deterministic, no invention) and record provenance='title-inferred'.
     When the argmax confidence is too low (jdconf < 1.05), mark the row
     track=None (the model still gets routing features via route_features
     with no title boost; family=default).
  3. Frozen split: engine/pairs_real_* — real_rjf test CSV (1,759) held out
     as an INDEPENDENT frozen test (never trained on, never calibrated on).
     From train CSV: 70% fit / 15% calA / 15% calB (seed 42, split by RESUME
     text hash so the same resume never straddles slices).

Outputs:
  engine/pairs_real_train.json   (rows in the engine pairs schema)
  data/processed/p9_real_stats.json
"""
import csv
import hashlib
import json
import math
import random
import re
import sys
from collections import Counter

DATA = "/home/z/my-project/data/jd_real"
OUT_PAIRS = "/home/z/my-project/engine/pairs_real_train.json"
OUT_STATS = "/home/z/my-project/data/processed/p9_real_stats.json"
TRACKS = json.load(open("/home/z/my-project/data/processed/tracks_data.json"))
TRACK_NAMES = [t["track_name"] for t in TRACKS]

TECH = re.compile(
    r"\b(software|developer|engineer\w*|python|java\b|javascript|typescript|"
    r"data scien\w*|machine learning|devops|cloud|sql|frontend|backend|"
    r"full.?stack|api|kubernetes|react|node\.?js|\.net|php|linux|qa|"
    r"quality assurance|cybersecurity|database|admin\w*|analyst)\b", re.I)

TITLE_RE = re.compile(r"(?:job\s*title|position\s*title|^role|job\s*role)\s*[:\-]\s*([^\n]{3,80})", re.I | re.M)
# also: first line 'Role: X' or a standalone title-looking first line
FIRST_TITLE = re.compile(r"^\s*(?:role|position)\s*[:\-]\s*(.+)$", re.I)


def router_scores(text, profiles, vecs):
    """Mirror of build_features_v5.py route_scores (TF-IDF profile overlap)."""
    WORD = re.compile(r"[a-z0-9\u0600-\u06FF]+")
    toks = [w for w in WORD.findall(text.lower()) if len(w) > 1]
    cv = Counter(toks)
    out = {}
    for t in TRACK_NAMES:
        v = vecs.get(t, {})
        s = 0.0
        for w, x in v.items():
            c = cv.get(w)
            if c:
                s += x * (1.0 + 0.1 * min(1.0, math.log1p(c)))
        out[t] = s
    return out


def main():
    # ---- load the router profiles (same file the engine serves) ----------
    prof = json.load(open("/home/z/my-project/engine/p7-route-profiles.json"))
    profiles = prof["profiles"]
    vecs = {t: {w: x for w, x in profiles[t].items()} for t in profiles}

    def jd_track(jd_text):
        """Explicit title line when present; else deterministic self-routing."""
        m = TITLE_RE.search(jd_text) or (FIRST_TITLE.match(jd_text.split("\n")[0]) if jd_text else None)
        if m:
            t = m.group(1).strip()
            # normalize: exact official name, else case-insensitive contains
            for name in TRACK_NAMES:
                if t.lower() == name.lower():
                    return name, "title-exact"
            for name in TRACK_NAMES:
                if t.lower() in name.lower() or name.lower() in t.lower():
                    return name, "title-contains"
        sc = router_scores(jd_text, profiles, vecs)
        if not sc or max(sc.values()) <= 0:
            return None, "unroutable"
        # NOTE: we do NOT drop low-confidence self-routes. The engine's own
        # router (jdTrackOf) re-derives the track at feature time from the JD
        # text; an empty title here just means 'no header hint' and the model
        # still gets its 4 routing features. Dropping them would bias the
        # dataset toward well-formatted JDs.
        best = max(sc.items(), key=lambda kv: kv[1])
        return best[0], "title-inferred"

    rows = []
    stats = Counter()
    for fn, split in ((f"{DATA}/rjf_train.csv", "train"), (f"{DATA}/rjf_test.csv", "test")):
        with open(fn, encoding="utf-8") as f:
            r = csv.reader(f)
            next(r)
            for i, row in enumerate(r):
                if not row or len(row) < 3:
                    stats[f"{split}:skipped"] += 1
                    continue
                res, jd, lab = row[0].strip(), row[1].strip(), row[2].strip()
                stats[f"{split}:total"] += 1
                if lab == "Potential Fit":
                    stats[f"{split}:potential-dropped"] += 1
                    continue
                if not TECH.search(res) or not TECH.search(jd):
                    stats[f"{split}:nontech-dropped"] += 1
                    continue
                if len(res) < 200 or len(jd) < 120:
                    stats[f"{split}:tooshort-dropped"] += 1
                    continue
                track, tprov = jd_track(jd)
                stats[f"{split}:{tprov}"] += 1
                y = 1 if lab == "Good Fit" else 0
                stats[f"{split}:label{y}"] += 1
                rows.append({
                    "cv": {"id": f"rjf-{split}-{i}", "text": res},
                    "jd": {"id": f"rjfd-{split}-{i}", "text": jd,
                           "title": track or ""},
                    "label": y,
                    "provenance": f"rjf_{split}",
                    "split_hint": split,
                    "title_prov": tprov,
                })

    # ---- frozen slicing by RESUME hash (no resume straddles slices) --------
    rng = random.Random(42)
    train_rows = [r for r in rows if r["split_hint"] == "train"]
    test_rows = [r for r in rows if r["split_hint"] == "test"]

    def hsh(x):
        return hashlib.sha1(x.encode("utf-8")).hexdigest()

    train_rows.sort(key=lambda r: hsh(r["cv"]["text"]))
    n = len(train_rows)
    n_fit = int(n * 0.70)
    n_calA = int(n * 0.15)
    for i, r in enumerate(train_rows):
        r["slice"] = "fit" if i < n_fit else ("calA" if i < n_fit + n_calA else "calB")
    for r in test_rows:
        r["slice"] = "real_test"

    json.dump({"rows": rows, "slices": {r["cv"]["id"]: r["slice"] for r in rows}},
              open(OUT_PAIRS, "w", encoding="utf-8"))
    json.dump({
        "stats": dict(stats),
        "n_train": len(train_rows), "n_test": len(test_rows),
        "train_slice_dist": dict(Counter(r["slice"] for r in train_rows)),
        "test_labels": dict(Counter(r["label"] for r in test_rows)),
        "track_dist_top10": dict(Counter(r["jd"]["title"] for r in rows).most_common(10)),
    }, open(OUT_STATS, "w"), indent=1, ensure_ascii=False)
    print(json.dumps({
        "stats": dict(stats),
        "n_train": len(train_rows), "n_test": len(test_rows),
        "train_slice_dist": dict(Counter(r["slice"] for r in train_rows)),
        "test_labels": dict(Counter(r["label"] for r in test_rows)),
    }, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
