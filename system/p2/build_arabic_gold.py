"""P2 — Arabic TECH gold set (MENA pairs, label-by-design).

Why label-by-design (same provenance logic as P1): no Arabic CV corpus exists
locally (checked: atlas 0 Arabic, mehyaar 0 Arabic, jd_kaggle 0 Arabic).
The only REAL Arabic tech content in the platform is tracks_data.json
roadmaps (19/49 tracks) — official platform-authored curriculum topics.
A JD is in-track BY DESIGN (official JDs exist for all 49 tracks); a CV is
built as a plausible candidate FOR that track by composing the roadmap
topics into an Arabic CV skeleton, so:
  POS  — CV composed from track T's roadmap  x  JD of track T   (label 1)
  NEG  — CV composed from track T's roadmap  x  JD of a confusable
         other track (same family or max overlap)              (label 0)

This is a CALIBRATION gold set for the Arabic gate (maxArabicRatio):
it measures whether the pipeline (ontology Arabic aliases + e5 cross-lingual)
scores Arabic CVs sanely; it is NOT counted as external human-labeled data.
Fully honest labeling source: platform-authored track curriculum.

Output: data/processed/p2_arabic_gold.json  (+ report dict printed)
Format matches pairs_v2 (gold format): [{cv:{id,text}, jd:{id,title,text}, label, provenance}]
"""
import json
import random
import re
import sys
from collections import Counter

import pandas as pd

TRACKS = "/home/z/my-project/data/processed/tracks_data.json"
OUT = "/home/z/my-project/data/processed/p2_arabic_gold.json"
REPORT = "/home/z/my-project/data/results/p2_arabic_gold_report.json"

AR = re.compile(r"[\u0600-\u06FF]")

# Arabic CV skeleton sections — realistic MENA CV structure
AR_SECTIONS = {
    "summary": "ملخص مهني: مهندس {title} بخبرة عملية في {topics_short}. "
               "أعمل على بناء حلول تقنية عالية الجودة مع فريق متعدد التخصصات.",
    "skills": "المهارات التقنية: {skills}",
    "experience": "الخبرة العملية:\n{exp}",
    "education": "التعليم: بكالوريوس علوم حاسب من جامعة القاهرة (2016 - 2020).",
    "langs": "اللغات: العربية (اللغة الأم)، الإنجليزية (جيد جدًا).",
}


def arabic_ratio(text: str) -> float:
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return 0.0
    return sum(1 for c in letters if AR.match(c)) / len(letters)


def main():
    rng = random.Random(42)
    tracks = json.load(open(TRACKS, encoding="utf-8"))
    ar_tracks = [t for t in tracks
                 if AR.search(json.dumps(t["roadmaps"], ensure_ascii=False))]
    print(f"tracks with Arabic roadmaps: {len(ar_tracks)}/49")

    # candidate topics per track: roadmap topics (arabic parts) + latin tech terms
    def track_topics(t):
        topics = []
        for level in ("beginner", "mid_level", "senior"):
            for block in t["roadmaps"].get(level, []):
                for tp in block.get("topics", []):
                    topics.append(tp)
        return topics

    def split_arabic(topic):
        """Return (arabic_part, latin_part) of a roadmap topic like 'CSS: Flexbox و Grid'."""
        ar_part = " ".join(w for w in topic.split() if AR.search(w))
        latin = re.findall(r"[A-Za-z0-9.+#\-]{2,}", topic)
        return ar_part, latin

    pairs = []
    # 1) build Arabic CVs from roadmap topics (POS vs own track; NEG vs confusable)
    #    3 CV variants per track (different topic subsets) x up to 2 JDs each side
    n_pos = n_neg = 0
    for t in ar_tracks:
        name = t["track_name"]
        topics = track_topics(t)
        if not topics:
            continue
        ar_parts = []
        latin_terms = []
        for tp in topics:
            ar, lat = split_arabic(tp)
            if ar:
                ar_parts.append(ar)
            latin_terms += lat
        if not ar_parts:
            continue
        jds = t["job_descriptions"]
        if not jds:
            continue
        cv_id_base = f"ar_{re.sub(r'[^a-z0-9]+', '_', name.lower()).strip('_')}"
        # confusable other track for NEG
        family = None
        for fam, members in FAMILY.items():
            if name in members:
                family = fam
                break
        other = None
        if family:
            others = [m for m in FAMILY[family] if m != name and any(x["track_name"] == m for x in tracks)]
            if others:
                other_name = rng.choice(others)
                other = next(x for x in tracks if x["track_name"] == other_name)
        for v in range(3):                     # 3 CV variants per track
            # compose CV: 6-10 roadmap topics phrased into sections
            k = min(len(ar_parts), rng.randint(6, 10))
            chosen = rng.sample(ar_parts, k)
            skills_line = "، ".join(chosen[:5])
            exp_lines = [
                f"• {rng.choice(['عملت على', 'نفذت', 'طورت', 'صممت'])} {c} في مشروع إنتاجي."
                for c in chosen
            ]
            latin_str = " ".join(dict.fromkeys(rng.sample(latin_terms, min(len(latin_terms), 15))))
            yrs = rng.choice([2, 3, 4, 5, 6])
            cv_text = "\n".join([
                name,                   # explicit title line (real MENA CVs carry the role title, usually in English)
                AR_SECTIONS["summary"].format(title=name, topics_short="، ".join(chosen[:2])),
                AR_SECTIONS["skills"].format(skills=skills_line),
                AR_SECTIONS["experience"].format(exp="\n".join(exp_lines)),
                latin_str,
                AR_SECTIONS["education"],
                AR_SECTIONS["langs"],
                f"سنوات الخبرة: {yrs} سنوات",
            ])
            cv_id = f"{cv_id_base}_v{v}"
            # POS: own-track JDs (up to 2)
            for jd in jds[:2]:
                jd_text = f"{jd['title']}. {jd['text']}"
                pairs.append({
                    "cv": {"id": cv_id, "text": cv_text},
                    "jd": {"id": f"jd_ar_{cv_id_base}", "title": jd["title"], "text": jd_text},
                    "label": 1,
                    "provenance": "AR-POS_own_track",
                })
                n_pos += 1
            # NEG: confusable-track JDs (up to 2)
            if other and other.get("job_descriptions"):
                for ojd in other["job_descriptions"][:2]:
                    pairs.append({
                        "cv": {"id": cv_id, "text": cv_text},
                        "jd": {"id": f"jd_ar_{re.sub(r'[^a-z0-9]+', '_', other['track_name'].lower()).strip('_')}",
                               "title": ojd["title"], "text": ojd["text"]},
                        "label": 0,
                        "provenance": "AR-NEG_confusable",
                    })
                    n_neg += 1

    # dedupe cv ids that may collide across tracks (they don't: name is unique)
    print(f"pairs: {len(pairs)}  pos={n_pos} neg={n_neg}")
    ratios = [arabic_ratio(p["cv"]["text"]) for p in pairs]
    print(f"cv arabic ratio: min={min(ratios):.2f} mean={sum(ratios)/len(ratios):.2f} max={max(ratios):.2f}")
    json.dump(pairs, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
    report = {
        "n_pairs": len(pairs),
        "n_pos": n_pos,
        "n_neg": n_neg,
        "tracks_used": len({p['cv']['id'] for p in pairs}),
        "cv_arabic_ratio_mean": round(sum(ratios) / len(ratios), 3),
        "source": "platform-authored Arabic roadmaps (19 tracks), label-by-design",
        "caveat": "calibration set for the Arabic gate, not external human-labeled data",
    }
    json.dump(report, open(REPORT, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    print("->", OUT)


# family map (same as P1 mining; duplicated here to stay self-contained)
FAMILY = {
    "software_dev": ["Frontend Developer", "Backend Developer", "Full Stack Developer",
                     "Mobile Developer", "Blockchain Developer", "AI / Generative AI Engineer",
                     "Computer Vision Engineer", "Prompt Engineer", "AR/VR Developer",
                     "Embedded Systems Engineer", "Game Developer", "RPA Developer",
                     "IAM Engineer", "Developer Advocate (DevRel)"],
    "web_frontend": ["Frontend Developer", "UI/UX Designer", "Web Designing"],
    "data": ["Data Engineer", "Data Scientist", "Machine Learning Engineer",
             "Data Analyst", "Business Analyst", "Business Intelligence (BI) Developer",
             "Product Manager", "Database Administrator (DBA)"],
    "database_admin": ["Database Administrator (DBA)"],
    "infra_devops": ["DevOps Engineer", "Site Reliability Engineer (SRE)",
                     "Cloud Architect", "System Administrator"],
    "security": ["Cybersecurity Engineer", "SOC Analyst", "Network Engineer",
                 "Network Security Engineer", "IoT Engineer"],
    "it_support_network": ["IT Support / Helpdesk Specialist", "System Administrator",
                           "Network Engineer"],
    "qa_testing": ["QA / Automation Engineer", "Testing"],
    "sap_enterprise": ["ERP / Salesforce Developer", "SAP Developer"],
}


if __name__ == "__main__":
    main()
