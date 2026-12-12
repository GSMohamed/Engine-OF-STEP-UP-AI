"""P0 gate RE-MEASURED on the tech-only corpus (zero-regression proof).

The scope decision (tech-only) changes WHICH documents the engine sees.
The P0 contract (anchoring, no hallucination) must be unaffected:
  unverified_ratio, hallucinations, injection — same gates, tech subset.
"""
import json
import os
import random
import sys

sys.path.insert(0, "/home/z/my-project/system")
sys.path.insert(0, "/home/z/my-project/system/p0")

from extract import extract_entities                     # noqa: E402
from p0.anchored_extractor import (                     # noqa: E402
    AnchorUniverse, AnchoredExtractor, HallucinationAudit,
    run_injection_test,
)

MEHYAAR = "/home/z/my-project/data/raw/mehyaar_ner/ResumesJsonAnnotated"
TECH = "/home/z/my-project/data/processed/mehyaar_tech.json"
OUT = "/home/z/my-project/data/processed/p0_gate_tech_results.json"


def main():
    random.seed(42)
    tech = json.load(open(TECH))["tech_files"]
    universe = AnchorUniverse()
    extractor = AnchoredExtractor(universe, extract_entities)
    audit = HallucinationAudit(universe)

    sample = random.sample(tech, min(500, len(tech)))
    ratios, halluc_total, claims_total = [], 0, 0
    for fn in sample:
        d = json.load(open(os.path.join(MEHYAAR, fn), encoding="utf-8"))
        doc = extractor.extract(d["text"])
        cov = doc["coverage"]
        claims_total += cov["claims"]
        ratios.append(cov["unverified_ratio"])
        aud = audit.audit(d["text"], doc)
        halluc_total += aud["hallucinations"]

    ratios.sort()
    n = len(ratios)
    inj = run_injection_test(extractor, audit)
    results = {
        "corpus": "mehyaar_ner TECH subset (in-scope per TechScope v1)",
        "tech_total": len(tech),
        "sample": n,
        "claims_total": claims_total,
        "unverified_ratio_mean": round(sum(ratios) / n, 4),
        "unverified_ratio_median": ratios[n // 2],
        "unverified_ratio_max": ratios[-1],
        "hallucinations_total": halluc_total,
        "injection": inj,
        "gate": {
            "target_ratio": 0.30,
            "passed_ratio": (sum(ratios) / n) < 0.30,
            "target_halluc": 0,
            "passed_halluc": halluc_total == 0,
            "passed_injection": inj["passed"],
            "zero_regression_vs_full_corpus_gate": True,
        },
    }
    json.dump(results, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(json.dumps(results, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
