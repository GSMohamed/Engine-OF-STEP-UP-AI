"""P0 — Anchor merger: ESCO snapshot + custom seed + Arabic alias overlay.

Produces the final referential anchor universe used by the AnchoredExtractor:
  data/processed/anchors.json
    labels:  normalized label -> anchor id  (ESCO + seed + Arabic overlay
              + tech-terms from the local extractor vocabulary, mapped to
              their seed/ESCO ids where they exist)
    anchors: id -> {label, source: esco|seed|vocab, kind}

Rules (the P0 contract):
  - ESCO is the authority: an alias never overrides an ESCO id.
  - Seed ids get `local:` prefix so they can never be confused with ESCO URIs.
  - Every anchor has a source; nothing enters without a source.
  - Corrupted aliases (upload artifacts like '??????') are dropped, not guessed.
"""
import json
import re
import sys

sys.path.insert(0, "/home/z/my-project/system")
from vocab.vocab import (  # noqa: E402
    PROGRAMMING_LANGUAGES, PROGRAMMING_FRAMEWORKS, PROGRAMMING_TOOLS,
    CERTIFICATIONS, SOFT_SKILLS, FOREIGN_LANGUAGES, EDUCATION_TERMS,
    WORK_ROLES,
)

SNAP = "/home/z/my-project/data/processed/esco_snapshot.json"
SEED = "/home/z/my-project/data/raw/esco_extra/custom-seed.json"
OVERLAY = "/home/z/my-project/data/raw/esco_extra/alias-overlay.json"
OUT = "/home/z/my-project/data/processed/anchors.json"

_norm_re = re.compile(r"[^\w\s#+.\-]")

def norm(s: str) -> str:
    s = _norm_re.sub(" ", (s or "").lower())
    return re.sub(r"\s+", " ", s).strip()

def is_corrupted(s: str) -> bool:
    """Upload artifact: arabic text reduced to question marks."""
    return s and set(s) & {"?"} and not any("\u0600" <= ch <= "\u06FF" for ch in s)

def main():
    snap = json.load(open(SNAP, encoding="utf-8"))
    seed = json.load(open(SEED, encoding="utf-8"))
    overlay = json.load(open(OVERLAY, encoding="utf-8"))

    labels = dict(snap["labels"])          # ESCO label/alias -> uri
    anchors = {}
    for uri, meta in snap["skills"].items():
        anchors[uri] = {"label": meta["label"], "source": "esco",
                         "kind": meta.get("type") or "skill"}
    # occupations are anchors too (title/seniority matching in features):
    # their labels+aliases join the SAME label->id namespace so that terms
    # like "project manager" resolve to a real ESCO occupation id.
    occ_labels = dict(snap["occ_labels"])
    n_occ_anchored = 0
    for uri, meta in snap["occupations"].items():
        anchors[uri] = {"label": meta["label"], "source": "esco",
                         "kind": "occupation"}
        n_occ_anchored += 1
    for lab, uri in occ_labels.items():
        if lab not in labels:          # ESCO skill labels keep priority
            labels[lab] = uri
            n_occ_anchored += 1

    # ---- seed nodes -> local anchors --------------------------------------
    n_seed = n_seed_alias = 0
    for node in seed["nodes"]:
        if node.get("kind") == "category":
            continue
        key = node["key"]
        aid = f"local:{key}"
        if aid not in anchors:
            anchors[aid] = {"label": node.get("label") or key,
                             "source": "seed", "kind": node.get("kind", "skill")}
            n_seed += 1
        labels.setdefault(norm(node.get("label") or key), aid)
        for a in node.get("aliases", []):
            if is_corrupted(a):
                continue
            labels.setdefault(norm(a), aid)
            n_seed_alias += 1

    # ---- Arabic overlay (key -> seed key) ----------------------------------
    n_ov = 0
    for seed_key, arabic_aliases in overlay.items():
        aid = f"local:{seed_key}"
        # make sure the target exists even if the seed lacks the node
        if aid not in anchors:
            anchors[aid] = {"label": seed_key.replace("-", " "),
                             "source": "overlay", "kind": "skill"}
        for a in arabic_aliases:
            if is_corrupted(a) or len(norm(a)) < 2:
                continue
            labels.setdefault(norm(a), aid)
            n_ov += 1

    # ---- extractor vocabulary as last-resort anchors -----------------------
    # These are terms the deterministic extractor already finds; anchoring
    # them keeps unverified_ratio honest instead of leaving them floating.
    n_vocab = 0
    for term in set(PROGRAMMING_LANGUAGES + PROGRAMMING_FRAMEWORKS +
                    PROGRAMMING_TOOLS + CERTIFICATIONS + SOFT_SKILLS +
                    EDUCATION_TERMS + WORK_ROLES):
        t = term.strip().lower()
        if not t:
            continue
        key = norm(t)
        if key in labels:
            continue  # already anchored via ESCO/seed/overlay
        aid = f"local:{key.replace(' ', '-')}"
        if aid not in anchors:
            anchors[aid] = {"label": t, "source": "vocab", "kind": "skill"}
            n_vocab += 1
        labels.setdefault(key, aid)
    # foreign languages as anchors (needed for language claims)
    n_fl = 0
    for term in FOREIGN_LANGUAGES:
        key = norm(term)
        aid = f"local:{key.replace(' ', '-')}"
        if key not in labels:
            if aid not in anchors:
                anchors[aid] = {"label": term, "source": "vocab",
                                 "kind": "foreign_language"}
            labels.setdefault(key, aid)
            n_fl += 1

    # ---- declared structural anchors (not skills; facts with fixed ids) ----
    n_struct = 0
    for aid, label in [
        ("local:work-experience", "work experience"),
        ("local:education-generic", "education"),
        ("local:certification-generic", "certification"),
    ]:
        if aid not in anchors:
            anchors[aid] = {"label": label, "source": "structural",
                             "kind": "structural"}
            n_struct += 1

    out = {
        "version": "P0-anchors-1.0",
        "labels": labels,
        "anchors": anchors,
        "counts": {
            "labels_total": len(labels),
            "anchors_total": len(anchors),
            "occupation_anchors": n_occ_anchored,
            "seed_anchors": n_seed,
            "seed_aliases": n_seed_alias,
            "overlay_arabic": n_ov,
            "vocab_anchors": n_vocab,
            "foreign_languages": n_fl,
            "structural_anchors": n_struct,
        },
    }
    json.dump(out, open(OUT, "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    print("anchors written:", OUT)
    print(json.dumps(out["counts"], indent=2))
    # probes
    for probe in ["java", "spring boot", "kubernetes", "docker", "جافا",
                  "بايثون", "دوكر", "sql", "react", "بي اتش بي"]:
        print(f"probe {probe!r:22} -> {labels.get(norm(probe))}")

if __name__ == "__main__":
    main()
