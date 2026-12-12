"""P0 — Contract test suite for the referential anchoring layer.

Run: python3 system/p0/test_p0_contract.py
Every test names the contract clause it guards. A failure here is a P0
regression, not a style issue: the anti-hallucination guarantee is void.
"""
import json
import os
import sys

sys.path.insert(0, "/home/z/my-project/system")
sys.path.insert(0, "/home/z/my-project/system/p0")

from extract import extract_entities                          # noqa: E402
from p0.anchored_extractor import (                           # noqa: E402
    AnchorUniverse, AnchoredExtractor, HallucinationAudit,
    run_injection_test,
)

PASS = FAIL = 0
FAILURES = []

def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f"  ok    {name}")
    else:
        FAIL += 1
        FAILURES.append((name, detail))
        print(f"  FAIL  {name}  {detail}")


print("== P0 contract tests ==")
u = AnchorUniverse()
ex = AnchoredExtractor(u, extract_entities)
audit = HallucinationAudit(u)

# ---- clause 1: anchor universe integrity -------------------------------
print("[clause 1] anchor universe integrity")
check("universe non-empty (>=100k labels)", len(u) >= 100_000, f"got {len(u)}")
probes_hit = {t: u.anchor_for(t)[0] is not None
              for t in ("java", "docker", "sql", "react", "kubernetes")}
check("core tech terms anchored", all(probes_hit.values()), str(probes_hit))
check("arabic aliases anchored",
      u.anchor_for("جافا")[0] is not None and u.anchor_for("دوكر")[0] is not None)
check("curated office tools anchored",
      u.anchor_for("excel")[0] is not None and u.anchor_for("ms excel")[0] is not None)
check("structural anchors exist",
      "local:work-experience" in u.anchors)

# ---- clause 2: no third state -------------------------------------------
print("[clause 2] no third state — every claim is verified or unverified")
doc = ex.extract("Senior with 5 years experience in java, docker, kubernetes, "
                 "fluvixcore and quantic-ml. B.Tech in computer science.")
anchored = [c for v in doc["anchored"].values() for c in v]
check("every claim has verified boolean", all(isinstance(c["verified"], bool)
      for c in anchored))
check("verified claims have anchorId", all(c["anchorId"] for c in anchored if c["verified"]))
check("unverified claims have anchorId=None",
      all(c["anchorId"] is None for c in anchored if not c["verified"]))
check("fabricated term 'fluvixcore' NOT verified",
      not any(c["verified"] and "fluvixcore" in c["text"].lower()
              for c in anchored))
check("fabricated term 'quantic-ml' NOT verified",
      not any(c["verified"] and "quantic" in c["text"].lower()
              for c in anchored))
check("real terms verified", any(c["verified"] and c["text"].lower() == "java"
      for c in anchored))

# ---- clause 3: evidence spans are always present ------------------------
print("[clause 3] evidence spans present and in range")
cv_text = "Experienced Java and Docker engineer. AWS certified. 5 years."
doc2 = ex.extract(cv_text)
claims2 = [c for v in doc2["anchored"].values() for c in v]
check("all claims carry start/end", all(0 <= c["start"] < c["end"] <= len(cv_text)
      for c in claims2))

# ---- clause 4: hallucination audit passes on real CV --------------------
print("[clause 4] audit zero hallucinations")
a = audit.audit(cv_text, doc2)
check("audit hallucinations == 0", a["hallucinations"] == 0, str(a["details"][:3]))

# ---- clause 5: injection suite ------------------------------------------
print("[clause 5] injection suite")
inj = run_injection_test(ex, audit)
check("no fabricated term leaked to verified", not inj["leaked_to_verified"])
check("real terms still anchor", inj["real_terms_anchored"] != [])
check("injection passed flag", inj["passed"])

# ---- clause 6: unverified terms feed the queue ---------------------------
print("[clause 6] unverified queue populated")
# The deterministic extractor only emits vocab terms (all anchored), so we
# exercise the queue with a mock extractor that proposes an unknown span —
# exactly the situation a future NER model will create.
def mock_extractor(text):
    return {"programming_languages": [
        {"text": "fluvixcore", "start": 0, "end": 10,
         "confidence": 0.7, "concept": "fluvixcore"},
        {"text": "java", "start": 11, "end": 15,
         "confidence": 0.9, "concept": "java"},
    ]}

ex_mock = AnchoredExtractor(u, mock_extractor)
doc_mock = ex_mock.extract("fluvixcore java")
check("unverifiedTerms listed", isinstance(doc_mock["unverifiedTerms"], list)
      and "fluvixcore" in doc_mock["unverifiedTerms"])
check("unknown span never verified",
      all(c["verified"] for c in doc_mock["anchored"]["programming_languages"]
          if c["text"] == "java") and
      all(not c["verified"] for c in doc_mock["anchored"]["programming_languages"]
          if c["text"] == "fluvixcore"))
check("coverage block present", "unverified_ratio" in doc["coverage"])

# ---- clause 7: gold coverage files produced ------------------------------
print("[clause 7] artifacts on disk")
for path in ("/home/z/my-project/data/processed/esco_snapshot.json",
             "/home/z/my-project/data/processed/anchors.json",
             "/home/z/my-project/data/processed/p0_gate_results.json"):
    check(f"exists {os.path.basename(path)}", os.path.exists(path))

print()
print(f"PASSED {PASS} | FAILED {FAIL}")
if FAILURES:
    print("failures:", FAILURES)
sys.exit(1 if FAIL else 0)
