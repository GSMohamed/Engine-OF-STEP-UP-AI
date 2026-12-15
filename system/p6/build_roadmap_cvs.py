"""P6-c (support) — roadmap-composed English CVs for FULL 49-track routing
coverage.

Problem measured: only 20/49 official tracks have POS training profiles (the
16 atlas categories map to ~20 own tracks), so PTS routing can never recall
the other 29 tracks (measured recall@7 = 0.364).

Fix (label-by-design, same provenance logic as P1 mining and P2 Arabic gold):
for each UNCOVERED track, compose deterministic English CVs from the track's
own keywords + roadmap topics — a CV authored FOR the track is a POS example
for that track's routing profile BY DESIGN.

Scope honesty: these CVs are for ROUTING PROFILE LEARNING ONLY (PTS
prune-then-score); they are NOT added to the match-model pool (model_v4's
match training stays anchored on real atlas CVs).
Output: data/processed/p6_roadmap_cvs.json  (gold-format pairs)
"""
import json
import random
import re

TRACKS = "/home/z/my-project/data/processed/tracks_data.json"
OUT = "/home/z/my-project/data/processed/p6_roadmap_cvs.json"
ATLAS_MAP = {
    "Java Developer", "Python Developer", "DotNet Developer", "React Developer",
    "Web Designing", "Blockchain", "Data Science", "ETL Developer",
    "SQL Developer", "Database", "DevOps", "Network Security Engineer",
    "SAP Developer", "Testing", "Information Technology", "Business Analyst",
}
# own tracks covered by the atlas categories (CAT_TO_TRACKS of the P1 miner)
COVERED = {
    "Backend Developer", "Full Stack Developer", "Machine Learning Engineer",
    "Frontend Developer", "UI/UX Designer", "Blockchain Developer",
    "Data Scientist", "Data Analyst", "Data Engineer",
    "Database Administrator (DBA)", "DevOps Engineer", "Site Reliability Engineer (SRE)",
    "Cybersecurity Engineer", "SOC Analyst", "Network Engineer",
    "ERP / Salesforce Developer", "QA / Automation Engineer",
    "IT Support / Helpdesk Specialist", "System Administrator",
    "Business Analyst",
}
SEED = 2027
N_CVS_PER_TRACK = 12


def compose_cv(track, kws, roadmap_topics, rng, idx):
    years = 2 + rng.randrange(7)
    seniority = ["Junior", "Mid-Level", "Senior"][rng.randrange(3)]
    skills = kws[: min(len(kws), 18 + rng.randrange(10))]
    topics = roadmap_topics[: min(len(roadmap_topics), 6 + rng.randrange(6))]
    bullets = []
    for t in topics[:6]:
        t = re.sub(r"\s+", " ", str(t)).strip()
        bullets.append(f"- Delivered production work involving {t} with measurable impact.")
    for k in skills[4:10]:
        bullets.append(f"- Built and maintained {k}-based components in team projects.")
    summary = (f"{seniority} {track} with {years} years of hands-on experience "
               f"across {', '.join(skills[:6])}.")
    return (f"Job Title: {seniority} {track}\n"
            f"SUMMARY\n{summary}\n"
            f"TECHNICAL SKILLS\n{', '.join(skills)}\n"
            f"EXPERIENCE\n" + "\n".join(bullets) + "\n"
            f"2017 - 2023: {track} at a technology company.\n"
            f"EDUCATION\nB.Sc. Computer Science, Cairo University (2013 - 2017).\n"
            f"LANGUAGES\nArabic (native), English (fluent).\n")


def main():
    rng = random.Random(SEED)
    tracks = json.load(open(TRACKS))
    pairs = []
    for t in tracks:
        name = t["track_name"]
        if name in COVERED:
            continue
        kws = t.get("recommendation_keywords", [])
        topics = []
        for level in ("beginner", "mid_level", "senior"):
            for block in (t.get("roadmaps", {}) or {}).get(level, []):
                topics += [tp for tp in block.get("topics", [])]
        for i in range(N_CVS_PER_TRACK):
            cv_text = compose_cv(name, kws, topics, rng, i)
            variant = i % 2
            jds = t.get("job_descriptions", [])
            body = jds[variant % len(jds)]["text"] if jds else ""
            r = random.Random(f"{name}|{variant}")
            n_req = min(len(kws), 10 + r.randrange(5))
            req_lines = "\n".join(f"- {k}" for k in sorted(r.sample(kws, n_req)))
            jd_text = f"Job Title: {name}\n{body}\nRequirements:\n{req_lines}"
            pairs.append({
                "cv": {"id": f"rmc:{name}#{i}", "text": cv_text},
                "jd": {"id": f"p6:{name}", "title": name, "text": jd_text, "track": name},
                "label": 1,
                "provenance": "p6_roadmap_cv",
                "jd_track": name,
            })
    json.dump(pairs, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
    uncovered = [t["track_name"] for t in tracks if t["track_name"] not in COVERED]
    print(f"roadmap CVs: {len(pairs)} POS pairs covering {len(set(p['jd_track'] for p in pairs))} tracks")
    print("covered before:", len(COVERED), "| newly covered:", len(uncovered))


if __name__ == "__main__":
    main()
