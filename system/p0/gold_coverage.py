"""P0 — Gold-span coverage: how many HUMAN-annotated skills have anchors?

This is the honest stress test of the anchor universe: not what OUR extractor
finds (that is 0 by construction since its vocab is fully anchored), but what
humans actually label as skills in real resumes. Every gold span that misses
an anchor is a true coverage gap -> feeds the auto-alias review queue.

Caveat discovered on inspection: the mehyaar export labels EVERY span 'SKILL'
including resume section headers ('Passport', 'marital status', 'GMail',
'Nationality') — i.e. the tagger marked CV sections, not only skills. We
therefore also report a FILTERED coverage: single tokens that are known
section/header noise are excluded; multiword and clearly-technical spans keep
counting. Both numbers are reported (raw + filtered) to stay honest.
"""
import json
import os
import re
import sys
from collections import Counter

ANCHORS = "/home/z/my-project/data/processed/anchors.json"
MEHYAAR = "/home/z/my-project/data/raw/mehyaar_ner/ResumesJsonAnnotated"
OUT = "/home/z/my-project/data/processed/p0_gold_coverage.json"

# section/header noise seen in the top misses (from a first run). These are
# resume SKELETON words, not skills: a skill universe should NOT anchor them.
NOISE = {
    "skills", "work", "com", "knowledge", "personal", "gmail", "company",
    "project", "professional", "information", "management", "team", "office",
    "technical", "nationality", "is", "education", "system", "organization",
    "training", "marital status", "ltd", "college", "activities", "languages",
    "ms", "qualification", "projects", "m", "engineer", "technology", "time",
    "power", "development", "maintenance", "passport", "software", "quality",
    "academic", "mobile", "experience", "v", "s", "no", "date of birth",
    "sex", "religion", "address", "contact", "email", "phone", "name",
    "curriculum vitae", "resume", "profile", "summary", "objective",
    "declaration", "place", "signature", "reference", "hobbies", "interest",
    "personal data", "father", "date", "status", "male", "female", "indian",
    "account", "hindi", "english", "middle", "east", "west", " Pvt",
}

_norm_re = re.compile(r"[^\w\s#+.\-]")

def norm(s):
    s = _norm_re.sub(" ", (s or "").lower())
    return re.sub(r"\s+", " ", s).strip()

def is_noise(label):
    n = norm(label)
    if not n:
        return True
    if n in NOISE:
        return True
    # single generic token used as section header
    if len(n.split()) == 1 and n in {w for w in NOISE if " " not in w}:
        return True
    return False


def main():
    labels = json.load(open(ANCHORS, encoding="utf-8"))["labels"]
    files = sorted(os.listdir(MEHYAAR))
    n_spans = n_hit = 0            # raw
    f_spans = f_hit = 0            # filtered (noise removed)
    misses = Counter()
    miss_filtered = Counter()
    for fn in files:
        d = json.load(open(os.path.join(MEHYAAR, fn), encoding="utf-8"))
        for ann in d.get("annotations", []):
            if len(ann) < 3:
                continue
            s, e, tag = ann[0], ann[1], ann[2]
            label = tag.split(":", 1)[-1].strip() if ":" in tag else tag
            if not label:
                continue
            n_spans += 1
            hit = norm(label) in labels
            if hit:
                n_hit += 1
            if is_noise(label):
                continue
            f_spans += 1
            if hit:
                f_hit += 1
            else:
                miss_filtered[label] += 1

    res = {
        "files": len(files),
        "human_gold_spans_raw": n_spans,
        "raw_coverage": round(n_hit / n_spans, 4) if n_spans else 0.0,
        "human_gold_spans_filtered": f_spans,
        "filtered_coverage": round(f_hit / f_spans, 4) if f_spans else 0.0,
        "unique_misses": len(miss_filtered),
        "top_misses": [{"term": t, "count": c}
                       for t, c in miss_filtered.most_common(40)],
    }
    json.dump(res, open(OUT, "w", encoding="utf-8"),
              ensure_ascii=False, indent=2)
    print(json.dumps({k: v for k, v in res.items() if k != "top_misses"},
                     indent=2, ensure_ascii=False))
    print("\ntop uncovered human-labeled terms (auto-alias queue):")
    for t, c in miss_filtered.most_common(40):
        print(f"  {t:36} x{c}")


if __name__ == "__main__":
    main()
