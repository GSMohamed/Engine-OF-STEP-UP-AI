"""P0 — Gate runner: measure the P0 gate on REAL data.

Gate (from ROADMAP 4.1):
  unverified_ratio  0.76  ->  < 0.30
  hallucinations on the audit path -> 0
  injection test -> zero leaks
Measures on:
  - a real annotated CV sample from mehyaar_ner (human gold spans)
  - the deterministic extractor's own output on full CV texts
  - the injection suite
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
OUT = "/home/z/my-project/data/processed/p0_gate_results.json"


def main():
    random.seed(42)
    universe = AnchorUniverse()
    extractor = AnchoredExtractor(universe, extract_entities)
    audit = HallucinationAudit(universe)
    print(f"anchor universe: {len(universe):,} labels")

    files = sorted(os.listdir(MEHYAAR))
    sample = random.sample(files, min(500, len(files)))
    ratios, halluc_total, claims_total = [], 0, 0
    worst = []
    for fn in sample:
        d = json.load(open(os.path.join(MEHYAAR, fn), encoding="utf-8"))
        text = d["text"]
        doc = extractor.extract(text)
        cov = doc["coverage"]
        claims_total += cov["claims"]
        ratios.append(cov["unverified_ratio"])
        aud = audit.audit(text, doc)
        halluc_total += aud["hallucinations"]
        worst.append((cov["unverified_ratio"], fn))
        if aud["hallucinations"]:
            print(f"  !! hallucination in {fn}: {aud['details'][:3]}")

    ratios.sort()
    n = len(ratios)
    mean_ratio = sum(ratios) / n
    med = ratios[n // 2]
    p90 = ratios[int(n * 0.9) - 1]
    inj = run_injection_test(extractor, audit)

    results = {
        "sample": n,
        "claims_total": claims_total,
        "unverified_ratio_mean": round(mean_ratio, 4),
        "unverified_ratio_median": med,
        "unverified_ratio_p90": p90,
        "unverified_ratio_max": ratios[-1],
        "hallucinations_total": halluc_total,
        "injection": inj,
        "worst_files": sorted(worst, reverse=True)[:8],
        "gate": {
            "target_ratio": 0.30,
            "passed_ratio": mean_ratio < 0.30,
            "target_halluc": 0,
            "passed_halluc": halluc_total == 0,
            "passed_injection": inj["passed"],
        },
    }
    json.dump(results, open(OUT, "w", encoding="utf-8"),
              ensure_ascii=False, indent=2)
    print(json.dumps(results, indent=2, ensure_ascii=False))

    # ---- what are the top unverified terms? (feeds the auto-alias queue) ----
    from collections import Counter
    ctr = Counter()
    for fn in sample:
        d = json.load(open(os.path.join(MEHYAAR, fn), encoding="utf-8"))
        doc = extractor.extract(d["text"])
        ctr.update(doc["unverifiedTerms"])
    print("\ntop unverified terms (auto-alias queue):")
    for term, c in ctr.most_common(25):
        print(f"  {term:32} x{c}")


if __name__ == "__main__":
    main()
