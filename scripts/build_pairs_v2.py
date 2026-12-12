"""Materialize the P1 pairs pool (features v2 input) — tech scope only.

Components (provenance-tagged):
  gold274          — the engine's original gold set (kept as-is)
  benchmark_tech   — 2,126 labeled pairs, JD side in tech scope
  mined_hard       — 4,663 mined pairs (POS + HN-A/B/C) from atlas_tech CVs
                     x official track JDs (tracks_data.json)

Output: /home/z/my-project/engine/pairs_v2.json  (gold format for
evaluate-and-features.ts: [{cv:{id,text}, jd:{id,title,text}, label, ...}])
"""
import json
import re
import sys

import pandas as pd

sys.path.insert(0, "/home/z/my-project/system")

GOLD = "/home/z/my-project/engine/gold-sample.json"
BENCH = "/home/z/my-project/data/processed/benchmark_tech.parquet"
ATLAS = "/home/z/my-project/data/processed/atlas_tech.parquet"
TRACKS = "/home/z/my-project/data/processed/tracks_data.json"
MINED = "/home/z/my-project/data/processed/p1_mined_pairs.jsonl"
OUT = "/home/z/my-project/engine/pairs_v2.json"

TITLE_PAT = re.compile(
    r"(?:position title|job title|title|position|role)\s*[:\-#]\s*([^\n\r|]{4,80})",
    re.I,
)


def jd_title(text):
    m = TITLE_PAT.search(text[:400])
    if m:
        return m.group(1).strip()[:70]
    first = text.strip().split("\n")[0][:70]
    return first if 4 <= len(first) <= 70 else ""


def main():
    pairs = []

    # 1) gold 274 (as-is)
    gold = json.load(open(GOLD, encoding="utf-8"))
    for g in gold:
        pairs.append({
            "cv": {"id": str(g["cv"]["id"]), "text": g["cv"]["text"]},
            "jd": {"id": str(g["jd"]["id"]), "title": g["jd"].get("title", ""),
                   "text": g["jd"]["text"]},
            "label": int(g["label"]), "provenance": "gold274",
        })

    # 2) benchmark_tech
    b = pd.read_parquet(BENCH)
    for i, row in b.iterrows():
        pairs.append({
            "cv": {"id": f"bt{i}", "text": str(row["cv"])},
            "jd": {"id": f"bt{i}", "title": jd_title(str(row["jd"])),
                   "text": str(row["jd"])},
            "label": int(row["label"]), "provenance": "benchmark_tech",
            "label3": str(row["label3"]),
        })

    # 3) mined hard pairs (need CV text + JD text materialized)
    at = pd.read_parquet(ATLAS)
    tracks = {t["track_name"]: t for t in json.load(open(TRACKS, encoding="utf-8"))}
    n_missing_jd = 0
    for line in open(MINED, encoding="utf-8"):
        p = json.loads(line)
        cv_row = at.loc[p["cv_id"]]
        tr = tracks.get(p["jd_track"])
        if tr is None:
            n_missing_jd += 1
            continue
        jds = tr.get("job_descriptions", [])
        kws = " ".join(tr.get("recommendation_keywords", []))
        # deterministic JD body from the track (same track => same JD text for
        # POS and its negatives — the pair's signal comes from the CV side)
        body = " ".join(j.get("text", "") for j in jds) if jds else kws
        pairs.append({
            "cv": {"id": f"m{p['cv_id']}", "text": str(cv_row["Text"])},
            "jd": {"id": f"trk:{p['jd_track']}", "title": p["jd_track"],
                   "text": f"{p['jd_track']}. Required: {kws}. {body}"},
            "label": int(p["label"]), "provenance": p["rule"],
            "cv_category": p["cv_category"], "jd_track": p["jd_track"],
            "overlap": p.get("overlap"),
        })

    json.dump(pairs, open(OUT, "w", encoding="utf-8"))
    from collections import Counter
    print("total pairs:", len(pairs))
    print("provenance:", dict(Counter(p["provenance"] for p in pairs)))
    print("labels:", dict(Counter(p["label"] for p in pairs)))
    if n_missing_jd:
        print("skipped (no track jd):", n_missing_jd)


if __name__ == "__main__":
    main()
