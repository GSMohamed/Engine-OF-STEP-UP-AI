"""P6-d — EXPANDED Arabic gold v2 + a FROZEN Arabic test section.

The user-facing limitation (P5_REPORT §5): "سيرات عربية أكثر لتغطية تقييم
الطبقة الدلالية العربية على قسم مجمد". The P2 gold (210 pairs) was a
calibration set only — there was NO frozen Arabic test.

Design (extends system/p2/build_arabic_gold.py, same provenance):
  * 6 CV variants per Arabic-roadmap track (vs 3) — richer topic subsets,
    years, phrasing variety. Label-by-design (platform-authored roadmaps).
  * JDs in the P6 OFFICIAL format ("Job Title: {track}" + body + a
    deterministic requirement subset) — routable and family-assignable,
    consistent with the English expansion generator v2.1.
  * FROZEN SPLIT: per track, CV variants 0-3 -> calibration side,
    variants 4-5 -> frozen Arabic TEST (CV-disjoint by construction; the
    test CV texts never appear on the calibration side).
  * per CV: 2 POS (own track, JD variants 0/1) + 2 NEG (two confusable
    same-family tracks, JD variant 0).

Output: data/processed/p6_arabic_gold_v2.json + data/results/p6_arabic_gold_v2_report.json
Format: gold-format pairs with split_hint.
"""
import json
import random
import re
from collections import Counter

TRACKS = "/home/z/my-project/data/processed/tracks_data.json"
OUT = "/home/z/my-project/data/processed/p6_arabic_gold_v2.json"
REPORT = "/home/z/my-project/data/results/p6_arabic_gold_v2_report.json"

AR = re.compile(r"[\u0600-\u06FF]")
SEED = 2027
N_VARIANTS = 6            # 0-3 calibration side, 4-5 frozen test

AR_SECTIONS = {
    "summary": "ملخص مهني: {title} بخبرة عملية في {topics_short}. "
               "أعمل على بناء حلول تقنية عالية الجودة مع فريق متعدد التخصصات.",
    "skills": "المهارات التقنية: {skills}",
    "experience": "الخبرة العملية:\n{exp}",
    "education": "التعليم: بكالوريوس علوم حاسب من جامعة القاهرة (2016 - 2020).",
    "langs": "اللغات: العربية (اللغة الأم)، الإنجليزية (جيد جدًا).",
}


def arabic_ratio(text):
    letters = [c for c in text if c.isalpha()]
    return (sum(1 for c in letters if AR.match(c)) / len(letters)) if letters else 0.0


def split_arabic(topic):
    ar_part = " ".join(w for w in str(topic).split() if AR.search(w))
    latin = re.findall(r"[A-Za-z0-9.+#\-]{2,}", str(topic))
    return ar_part, latin


def main():
    rng = random.Random(SEED)
    tracks = json.load(open(TRACKS, encoding="utf-8"))
    ar_tracks = [t for t in tracks if AR.search(json.dumps(t["roadmaps"], ensure_ascii=False))]
    print(f"tracks with Arabic roadmaps: {len(ar_tracks)}/49")

    FAMS = {}
    for t in tracks:
        text = t["track_name"] + " " + " ".join(t.get("recommendation_keywords", []))
        if AR.search(text):
            pass
    # family proxy for confusability: reuse the engine family via keywords
    import sys
    sys.path.insert(0, "/home/z/my-project/system")
    from scope.tech_scope import TechScope
    scope = TechScope()
    fam_of_track = {}
    for t in tracks:
        d = scope.classify(t["track_name"] + " " + " ".join(t.get("recommendation_keywords", [])))
        fam_of_track[t["track_name"]] = d.family

    pairs = []
    n_pos = n_neg = n_test = 0
    for t in ar_tracks:
        name = t["track_name"]
        topics = []
        for level in ("beginner", "mid_level", "senior"):
            for block in (t["roadmaps"].get(level, []) or []):
                topics += [tp for tp in block.get("topics", [])]
        ar_parts, latin_terms = [], []
        for tp in topics:
            ar, lat = split_arabic(tp)
            if ar:
                ar_parts.append(ar)
            latin_terms += lat
        if not ar_parts:
            continue
        kws = t.get("recommendation_keywords", [])
        jds = t.get("job_descriptions", [])
        if not jds:
            continue

        # confusable same-family others
        fam = fam_of_track.get(name)
        others = [x for x in ar_tracks if x["track_name"] != name and fam_of_track.get(x["track_name"]) == fam]
        if not others:
            others = [x for x in ar_tracks if x["track_name"] != name]
        others = others[:2]

        cv_base = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
        for v in range(N_VARIANTS):
            split = "test" if v >= 4 else "calib"
            k = min(len(ar_parts), rng.randint(6, 10))
            chosen = rng.sample(ar_parts, k)
            skills_line = "، ".join(chosen[:6])
            exp_lines = [f"• {rng.choice(['عملت على', 'نفذت', 'طورت', 'صممت'])} {c} في مشروع إنتاجي."
                          for c in chosen]
            latin_str = " ".join(dict.fromkeys(rng.sample(latin_terms, min(len(latin_terms), 18))))
            yrs = rng.choice([2, 3, 4, 5, 6, 7, 8])
            cv_text = "\n".join([
                name,
                AR_SECTIONS["summary"].format(title=name, topics_short="، ".join(chosen[:2])),
                AR_SECTIONS["skills"].format(skills=skills_line),
                AR_SECTIONS["experience"].format(exp="\n".join(exp_lines)),
                latin_str,
                AR_SECTIONS["education"],
                AR_SECTIONS["langs"],
                f"سنوات الخبرة: {yrs} سنوات",
            ])
            cv_id = f"ar2_{cv_base}_v{v}"

            # POS — own track JD variants 0/1 (P6 official format)
            for variant in (0, 1):
                r = random.Random(f"{name}|{variant}|ar")
                n_req = min(len(kws), 10 + r.randrange(5))
                req_lines = "\n".join(f"- {k}" for k in sorted(r.sample(kws, n_req)))
                body = jds[variant % len(jds)]["text"]
                jd_text = f"Job Title: {name}\n{body}\nRequirements:\n{req_lines}"
                pairs.append({"cv": {"id": cv_id, "text": cv_text},
                              "jd": {"id": f"ar2p6:{cv_base}", "title": name, "text": jd_text,
                                     "track": name},
                              "label": 1, "provenance": "AR2-POS_own_track", "split_hint": split})
                n_pos += 1
                if split == "test":
                    n_test += 1

            # NEG — two confusable same-family tracks (JD variant 0)
            for o in others:
                oname = o["track_name"]
                okws = o.get("recommendation_keywords", [])
                ojds = o.get("job_descriptions", [])
                if not ojds or not okws:
                    continue
                r = random.Random(f"{oname}|0|ar")
                n_req = min(len(okws), 10 + r.randrange(5))
                req_lines = "\n".join(f"- {k}" for k in sorted(r.sample(okws, n_req)))
                body = ojds[0]["text"]
                jd_text = f"Job Title: {oname}\n{body}\nRequirements:\n{req_lines}"
                obase = re.sub(r"[^a-z0-9]+", "_", oname.lower()).strip("_")
                pairs.append({"cv": {"id": cv_id, "text": cv_text},
                              "jd": {"id": f"ar2p6:{obase}", "title": oname, "text": jd_text,
                                     "track": oname},
                              "label": 0, "provenance": "AR2-NEG_confusable", "split_hint": split})
                n_neg += 1
                if split == "test":
                    n_test += 1

    json.dump(pairs, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
    ratios = [arabic_ratio(p["cv"]["text"]) for p in pairs]
    report = {
        "n_pairs": len(pairs),
        "n_pos": n_pos,
        "n_neg": n_neg,
        "n_frozen_test": n_test,
        "n_calibration_side": len(pairs) - n_test,
        "tracks_used": len(set(p["jd"]["track"] for p in pairs if p["label"] == 1)),
        "cv_arabic_ratio_mean": round(sum(ratios) / len(ratios), 3),
        "source": "platform-authored Arabic roadmaps (19 tracks), label-by-design, P6 official-JD format",
        "caveat": "gold/calibration set with a frozen CV-disjoint test section — not external human-labeled data",
        "split_rule": f"CV variants 0-3 calibration side / 4-5 frozen test (per track); seed {SEED}",
    }
    json.dump(report, open(REPORT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps(report, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
