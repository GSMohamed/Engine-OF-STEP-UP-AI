"""P6-b — assemble features_v4.jsonl + pairs_v4.json.

features_v4 = features_v32 (7,063 rows, 23 feats, UNTOUCHED byte-for-byte)
            + expansion rows (19 feats from the production TS pipeline with e5
              + 4 freshness features computed with the SAME code path as
              system/p4/sfd_gate.py, over p6_skill_recency + p6_jd_skills).

pairs_v4   = pairs_v2 (7,063, untouched) + pairs_expansion (8,888).
Row order for the first 7,063 lines is IDENTICAL to features_v32/pairs_v2 so
the original frozen test (seed 42) can be reproduced index-exactly.
"""
import json

FEATS_V32 = "/home/z/my-project/engine/features_v32.jsonl"
FEATS_EXP = "/home/z/my-project/engine/features_expansion.jsonl"
RECENCY_P6 = "/home/z/my-project/data/processed/p6_skill_recency.jsonl"
JD_SKILLS_P6 = "/home/z/my-project/data/processed/p6_jd_skills.jsonl"
PAIRS_V2 = "/home/z/my-project/engine/pairs_v2.json"
PAIRS_EXP = "/home/z/my-project/engine/pairs_expansion.json"
OUT_FEATS = "/home/z/my-project/engine/features_v4.jsonl"
OUT_PAIRS = "/home/z/my-project/engine/pairs_v4.json"

HALF_LIFE = 5.0
NOW_YEAR = 2026
FRESH = ["fresh_cov", "stale_cov", "fresh_missing", "has_dates"]


def main():
    cv_rec = {}
    for l in open(RECENCY_P6, encoding="utf-8"):
        if not l.strip():
            continue
        r = json.loads(l)
        cv_rec[r["cv_id"]] = {s["label"]: s["last_year"] for s in r["skills"] if s["last_year"]}

    jd_skills = {}
    for l in open(JD_SKILLS_P6, encoding="utf-8"):
        if not l.strip():
            continue
        r = json.loads(l)
        jd_skills[r["jd_id"]] = set(r["skills"])

    # 1) copy the original 7,063 rows byte-for-byte
    n_orig = 0
    with open(OUT_FEATS, "w", encoding="utf-8") as out:
        for l in open(FEATS_V32, encoding="utf-8"):
            if not l.strip():
                continue
            out.write(l if l.endswith("\n") else l + "\n")
            n_orig += 1

        # 2) expansion rows: 19 feats + 4 freshness (same code as sfd_gate.py)
        n_exp = 0
        for l in open(FEATS_EXP, encoding="utf-8"):
            if not l.strip():
                continue
            row = json.loads(l)
            f = dict(row["features"])
            cv_id, jd_id = row["cv_id"], row["jd_id"]
            rec = cv_rec.get(cv_id, {})
            req = jd_skills.get(jd_id, set())
            if req:
                covered_decays = []
                for lab in req:
                    y = rec.get(lab)
                    if y is not None:
                        covered_decays.append(0.5 ** (max(0.0, NOW_YEAR - y) / HALF_LIFE))
                missing = [lab for lab in req if lab not in rec]
                f["fresh_cov"] = round(sum(covered_decays) / len(covered_decays), 4) if covered_decays else 0.0
                f["stale_cov"] = round(sum(1 - d for d in covered_decays) / len(covered_decays), 4) if covered_decays else 0.0
                f["fresh_missing"] = round(len(missing) / max(1, len(req)), 4)
            else:
                f["fresh_cov"] = f["stale_cov"] = f["fresh_missing"] = 0.0
            f["has_dates"] = 1.0 if rec else 0.0
            for k in FRESH:
                f.setdefault(k, 0.0)
            out.write(json.dumps({"cv_id": cv_id, "jd_id": jd_id, "label": row["label"],
                                  "features": f}, ensure_ascii=False) + "\n")
            n_exp += 1

    pairs = json.load(open(PAIRS_V2, encoding="utf-8")) + json.load(open(PAIRS_EXP, encoding="utf-8"))
    json.dump(pairs, open(OUT_PAIRS, "w", encoding="utf-8"), ensure_ascii=False)
    print(f"features_v4: {n_orig} original + {n_exp} expansion = {n_orig + n_exp} rows")
    print(f"pairs_v4:   {len(pairs)} pairs")
    assert n_orig == 7063 and n_exp == 8888, "unexpected counts"
    print("OK")


if __name__ == "__main__":
    main()
