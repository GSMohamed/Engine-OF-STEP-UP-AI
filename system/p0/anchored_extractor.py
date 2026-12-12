"""P0 — The Referential Anchoring contract + AnchoredExtractor.

THE CONTRACT (this is the paper's structural anti-hallucination mechanism):
  Every skill claim the engine emits is one of exactly two states:
    1. ANCHORED   -> has an anchor id from anchors.json (ESCO uri / local:*)
                     plus its evidence span (start, end) in the source text.
  There is no third state. A claim with no anchor id is emitted with
  verified=False, flagged unverified, and routed to the review queue;
  it can NEVER be used in an asserted output (match reasons, skill lists).

Why this kills hallucination by construction:
  the engine never *generates* a skill; it only *grounds* what the text says
  into the anchor universe, or marks it unverified. LPReKL's
  generate-then-retrieve pattern, tightened: there is no generator at all.
"""
import json
import re
import sys

sys.path.insert(0, "/home/z/my-project/system")

ANCHORS = "/home/z/my-project/data/processed/anchors.json"

_norm_re = re.compile(r"[^\w\s#+.\-]")

def norm(s: str) -> str:
    s = _norm_re.sub(" ", (s or "").lower())
    return re.sub(r"\s+", " ", s).strip()

# ------------------------------------------------------------------ contract
class AnchoredClaim:
    """One extracted claim, carrying its anchor or its unverified flag."""

    __slots__ = ("text", "start", "end", "confidence", "anchor_id",
                 "anchor_source", "anchor_label", "verified", "category")

    def __init__(self, text, start, end, confidence, anchor_id, anchor_source,
                 anchor_label, verified, category):
        self.text = text
        self.start = start
        self.end = end
        self.confidence = confidence
        self.anchor_id = anchor_id
        self.anchor_source = anchor_source
        self.anchor_label = anchor_label
        self.verified = verified
        self.category = category

    def as_dict(self):
        return {
            "text": self.text, "start": self.start, "end": self.end,
            "confidence": round(self.confidence, 3),
            "anchorId": self.anchor_id,           # null when unverified
            "anchorSource": self.anchor_source,   # null when unverified
            "anchorLabel": self.anchor_label,
            "verified": self.verified,            # False -> review queue
            "category": self.category,
        }


class AnchorUniverse:
    """Immutable label->id universe loaded once, queried in O(1)."""

    def __init__(self, path=ANCHORS):
        d = json.load(open(path, encoding="utf-8"))
        self.labels = d["labels"]
        self.anchors = d["anchors"]

    def anchor_for(self, raw_text: str):
        """Return (id, source, label) or (None, None, None)."""
        key = norm(raw_text)
        aid = self.labels.get(key)
        if aid is None:
            return (None, None, None)
        meta = self.anchors.get(aid)
        return (aid, meta["source"] if meta else "?", meta["label"] if meta else "?")

    def __len__(self):
        return len(self.labels)


class AnchoredExtractor:
    """Wraps ANY extractor (dict+regex today, NER later) behind the contract.

    It accepts the extractor's raw span output and re-emits every claim with
    an anchor id or an explicit unverified flag. It never invents spans, and
    it never maps an unanchored term to a 'similar' anchor: similarity-based
    fuzz is forbidden in P0 (that is what produced ambiguous claims before).
    """

    def __init__(self, universe: AnchorUniverse, raw_extractor):
        self.u = universe
        self.raw = raw_extractor

    def extract(self, text: str) -> dict:
        doc = self.raw(text)   # same 7-category JSON the pipeline expects
        anchored = {}
        unverified_terms = []
        for category, items in doc.items():
            out = []
            for ent in items:
                if category == "experience_years":
                    # structural fact (duration), not a skill claim: gets the
                    # fixed structural anchor, mirroring ontology.py's
                    # aboutConcept=local:work-experience. Evidence span kept.
                    out.append(AnchoredClaim(
                        text=ent.get("text") or "",
                        start=ent.get("start", -1), end=ent.get("end", -1),
                        confidence=ent.get("confidence", 0.9),
                        anchor_id="local:work-experience",
                        anchor_source="structural",
                        anchor_label="work experience",
                        verified=True, category=category,
                    ).as_dict())
                    continue
                concept = ent.get("concept") or ent.get("text") or ent.get("role") or ""
                aid, src, alabel = self.u.anchor_for(concept)
                verified = aid is not None
                out.append(AnchoredClaim(
                    text=ent.get("text") or concept,
                    start=ent.get("start", -1), end=ent.get("end", -1),
                    confidence=ent.get("confidence", 0.5),
                    anchor_id=aid, anchor_source=src, anchor_label=alabel,
                    verified=verified, category=category,
                ).as_dict())
                if not verified:
                    unverified_terms.append(concept)
            anchored[category] = out
        doc["anchored"] = anchored
        doc["unverifiedTerms"] = unverified_terms
        # P0 headline metric
        n_all = sum(len(v) for v in anchored.values())
        n_ver = sum(1 for v in anchored.values() for c in v if c["verified"])
        doc["coverage"] = {
            "claims": n_all,
            "verified": n_ver,
            "unverified_ratio": round(1 - (n_ver / n_all), 4) if n_all else 0.0,
        }
        return doc


# ------------------------------------------------------------ hallucination audit
class HallucinationAudit:
    """Verifies the contract holds on real outputs.

    A hallucination is any of:
      (a) an asserted (verified) skill whose evidence span is out of range,
      (b) an asserted skill whose span text does not contain the claim text,
      (c) an anchor id not present in the anchor universe.
    Unverified claims are NOT hallucinations; they are honest ignorance.
    """

    def __init__(self, universe: AnchorUniverse):
        self.u = universe

    def audit(self, text: str, doc: dict) -> dict:
        n_bad_span = n_bad_text = n_bad_anchor = 0
        bad = []
        for category, claims in doc.get("anchored", {}).items():
            for c in claims:
                if not c["verified"]:
                    continue
                if c["anchorId"] not in self.u.anchors:
                    n_bad_anchor += 1
                    bad.append(("bad_anchor", c["anchorId"]))
                    continue
                s, e = c["start"], c["end"]
                if not (0 <= s < e <= len(text)):
                    n_bad_span = n_bad_span + 1
                    bad.append(("bad_span", c["text"], s, e))
                    continue
                seg = text[s:e]
                if norm(c["text"]) not in norm(seg):
                    n_bad_text += 1
                    bad.append(("bad_text", c["text"], seg))
        hallucinations = n_bad_span + n_bad_text + n_bad_anchor
        total = sum(len(v) for v in doc.get("anchored", {}).values())
        return {
            "claims_total": total,
            "hallucinations": hallucinations,
            "details": bad,
            "hallucination_rate": round(hallucinations / total, 4) if total else 0.0,
        }


# ---------------------------------------------------------------- injection test
def injection_probes():
    """Fabricated terms that must ALL come out unverified (never anchored)."""
    return [
        "fluvixcore", "quantum-like flutterbinding", "hypervector sql",
        "neurodocker-mesh", "chrono-kubernetes", "pythonesque runtime",
        "javanex framework", "dockerblade", "kubernetix", "sqlwave",
    ]


def run_injection_test(extractor: AnchoredExtractor, audit: HallucinationAudit):
    """Synthetic CVs sprinkled with invented terms; assert zero anchors."""
    fake = injection_probes()
    cv = ("Senior engineer with " + ", ".join(fake) +
          " and java, docker, sql. 5 years experience.")
    doc = extractor.extract(cv)
    ver = [c for v in doc["anchored"].values() for c in v if c["verified"]]
    ver_texts = {norm(c["text"]) for c in ver}
    leaked = [t for t in map(norm, fake) if t in ver_texts]
    aud = audit.audit(cv, doc)
    return {
        "fabricated_terms": len(fake),
        "leaked_to_verified": leaked,
        "hallucinations": aud["hallucinations"],
        "real_terms_anchored": sorted(
            t for t in ("java", "docker", "sql") if t in ver_texts),
        "unverified_ratio": doc["coverage"]["unverified_ratio"],
        "passed": (len(leaked) == 0 and aud["hallucinations"] == 0),
    }
