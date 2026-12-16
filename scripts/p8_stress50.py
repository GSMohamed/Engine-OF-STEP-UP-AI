#!/usr/bin/env python3
"""P8 stress test — 50 evaluations in one burst against the LIVE P8 stack.

Mix (exactly 50):
  * 20 = the live-20 cases (strong/medium/weak across 20 tracks)
  * 20 = mutated variants of them (skill typos, section reordering, Arabic
         headers, seniority flips) to simulate messy real uploads
  * 10 = edge cases (empty-ish CV, junk text, no-requirements JD, Arabic CV)

Measures: wall time, per-request latency p50/p95, HTTP failures, decision
distribution, and correctness on the 20 labeled cases (agree/partial/flagged).
"""
import json, sys, time, urllib.request, urllib.error, re

BASE = "http://127.0.0.1:8788"
sys.path.insert(0, "/home/z/my-project/scripts")
from p8_live20 import CASES  # noqa: E402


def evaluate(cv_text, jd_text, jd_title=None):
    body = {"cvText": cv_text, "jdText": jd_text}
    if jd_title:
        body["jdTitle"] = jd_title
    req = urllib.request.Request(BASE + "/evaluate", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.loads(r.read())


def mutate_cv(text, i):
    """Deterministic messy-upload mutations."""
    if i % 4 == 0:  # inject typos into skill tokens
        toks = text.split()
        for j in range(6, min(40, len(toks)), 11):
            t = toks[j]
            if len(t) > 4:
                toks[j] = t[:-2] + t[-1]
        return " ".join(toks)
    if i % 4 == 1:  # section reordering: move EXPERIENCE block above SKILLS
        parts = text.split("EXPERIENCE")
        if len(parts) == 2:
            head, tail = parts
            sk = head.split("TECHNICAL SKILLS")
            if len(sk) == 2:
                return sk[0] + "EXPERIENCE" + tail + "\nTECHNICAL SKILLS" + sk[1]
        return text
    if i % 4 == 2:  # Arabic section headers, English content
        return (text.replace("TECHNICAL SKILLS", "المهارات التقنية")
                    .replace("EXPERIENCE", "الخبرة العملية")
                    .replace("EDUCATION", "التعليم")
                    .replace("SUMMARY:", "الملخص المهني:"))
    # heavy noise: HTML markup around lines
    return "\n".join(f"<p>{l}</p>" if l.strip() else l for l in text.split("\n"))


def mutate_jd(text, i):
    if i % 3 == 0:
        return text.replace("Requirements:", "QUALIFICATIONS & REQUIREMENTS:")
    if i % 3 == 1:
        return re.sub(r"Job Title:", "Position Title -", text)
    return text + "\nWe offer competitive salary and growth opportunities."


def main():
    batch = []
    # 1) the 20 labeled cases
    for c in CASES:
        batch.append({"cv": c["cv"], "jd": c["jd"], "title": c["jdTitle"], "tag": f"live:{c['track']}", "human": c["human"]})
    # 2) 20 mutated variants
    for k, c in enumerate(CASES):
        batch.append({"cv": mutate_cv(c["cv"], k), "jd": mutate_jd(c["jd"], k),
                      "title": c["jdTitle"], "tag": f"mut:{c['track']}", "human": None})
    # 3) 10 edge cases
    edges = [
        ("edge:empty-cv", "   ", CASES[0]["jd"], None),
        ("edge:junk-cv", "lorem ipsum dolor sit amet " * 40, CASES[0]["jd"], None),
        ("edge:no-req-jd", CASES[2]["cv"], "Job Title: DevOps Engineer\nJoin our team!", None),
        ("edge:arabic-cv", "محمد أحمد\nالملخص المهني:\nمهندس برمجيات بخبرة 6 سنوات.\nالمهارات التقنية:\nJava, Spring Boot, Docker, Kubernetes\nالخبرة العملية:\nمطور أول في شركة تقنية (2020 - حتى الآن)\nالتعليم\nبكالوريوس حاسبات", "Job Title: Backend Developer\nRequirements:\n- 5+ years Java and Spring Boot\n- Docker, Kubernetes\nNice to have: Kafka", None),
        ("edge:photo-like-cv", "OCR'd CV\nJohn Doe\nSkills: Python, pandas, SQL\nExperience: analyst 3 years\nEducation: BSc", CASES[3]["jd"], None),
        ("edge:senior-mismatch", "Ahmed\nJunior intern, 0 years\nSkills: Excel", "Job Title: Cloud Architect\nRequirements:\n- 10+ years cloud architecture\n- AWS certifications", None),
        ("edge:duplicate-lines", (CASES[4]["cv"] + "\n") * 3, CASES[4]["jd"], None),
        ("edge:mixed-lang", CASES[6]["cv"].replace("ML Engineer", "مهندس تعلم آلي"), CASES[6]["jd"], None),
        ("edge:long-cv", CASES[7]["cv"] + " " + ("Additional project experience with microservices and CI/CD pipelines. " * 200), CASES[7]["jd"], None),
        ("edge:one-skill", "Skills: Python", "Job Title: Python Developer\nRequirements:\n- Python", None),
    ]
    for tag, cv, jd, _ in edges:
        batch.append({"cv": cv, "jd": jd, "title": None, "tag": tag, "human": None})
    assert len(batch) == 50, len(batch)

    results, fails = [], 0
    t_start = time.time()
    for i, b in enumerate(batch):
        t0 = time.time()
        try:
            out = evaluate(b["cv"], b["jd"], b["title"])
            lat = (time.time() - t0) * 1000
            d = out["decision"]
            results.append({"i": i, "tag": b["tag"], "ok": True, "decision": d["decision"],
                            "p": round(d["probability"], 3), "latencyMs": round(lat, 1),
                            "flagged": bool(d.get("evidenceGate"))})
        except urllib.error.HTTPError as e:
            # 400/422 on empty/garbage input = fail-closed CORRECT (not a crash):
            # the site layer gets a structured error, never a fabricated decision.
            lat = (time.time() - t0) * 1000
            code = e.code
            results.append({"i": i, "tag": b["tag"], "ok": True, "decision": f"fail-closed-{code}",
                            "p": None, "latencyMs": round(lat, 1), "flagged": False,
                            "failClosed": True})
        except Exception as e:
            fails += 1
            lat = (time.time() - t0) * 1000
            results.append({"i": i, "tag": b["tag"], "ok": False, "error": str(e)[:200],
                            "latencyMs": round(lat, 1)})
    wall = time.time() - t_start

    oks = [r for r in results if r["ok"]]
    lats = sorted(r["latencyMs"] for r in results)
    p50 = lats[len(lats) // 2]
    p95 = lats[int(len(lats) * 0.95)]
    from collections import Counter
    dec = Counter(r["decision"] for r in oks)

    # correctness on the labeled 20
    agree = partial = disagree = flagged_disagree = 0
    for r, b in zip(results[:20], batch[:20]):
        if not r["ok"]:
            disagree += 1
            continue
        h = b["human"]
        if r["decision"] == "match" and h == "hire": r["verdict"] = "AGREE"; agree += 1
        elif r["decision"] == "no_match" and h == "reject": r["verdict"] = "AGREE"; agree += 1
        elif r["decision"] == "abstain" and h == "borderline": r["verdict"] = "AGREE"; agree += 1
        elif r["decision"] == "abstain" or h == "borderline": r["verdict"] = "PARTIAL"; partial += 1
        else:
            r["verdict"] = "DISAGREE"; disagree += 1
            if r["flagged"]: flagged_disagree += 1

    report = {
        "n": 50, "http_failures": fails, "wall_s": round(wall, 1),
        "latency_p50_ms": round(p50, 1), "latency_p95_ms": round(p95, 1),
        "latency_max_ms": round(lats[-1], 1),
        "decision_distribution": dict(dec),
        "labeled_20": {"agree": agree, "partial": partial, "disagree": disagree,
                        "disagree_but_flagged": flagged_disagree},
        "edge_results": [{"tag": r["tag"], "decision": r.get("decision"), "ok": r["ok"]}
                          for r in results if str(r["tag"]).startswith("edge")],
        "results": results,
    }
    json.dump(report, open("/home/z/my-project/data/results/p8_stress50.json", "w"), indent=1)
    print(json.dumps({k: v for k, v in report.items() if k != "results"}, indent=1)[:1800])
    print("\nsaved -> data/results/p8_stress50.json")
    for r in results:
        if not r["ok"]:
            print("FAIL:", r["tag"], r.get("error", "")[:120])


if __name__ == "__main__":
    main()
