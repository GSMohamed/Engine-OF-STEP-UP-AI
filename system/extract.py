"""Document structuring service (entity extraction).

The paper's first microservice is a fine-tuned xlm-roberta-base NER model
producing a structured JSON with 6 semantic categories + offsets. We reproduce
its *output contract* with a deterministic dictionary+regex extractor (the
paper itself complements its NER annotations with exactly such domain
dictionaries and regular expressions, Section 6.1). This runs on CPU in
minutes and produces the same evidence-span JSON the ontology stage expects.

Output JSON per document:
{
  "programming_languages": [{"text", "start", "end", "confidence", "level"?}],
  "foreign_languages":  [... with "cefr_level"?],
  "certifications":     [{"text", "start", "end", "confidence"}],
  "soft_skills":        [{"text", "start", "end", "confidence", "level"?}],
  "education":          [{"text", "start", "end", "confidence"}],
  "work_experience":    [{"role", "start", "end", "confidence"}],
  "experience_years":   [{"value", "start", "end", "confidence"}],
}
"""
import re
import sys
import json

sys.path.insert(0, "/home/z/my-project/system")
from vocab.vocab import (
    PROGRAMMING_LANGUAGES, PROGRAMMING_FRAMEWORKS, PROGRAMMING_TOOLS,
    FOREIGN_LANGUAGES, LEVEL_MAP, CEFR_MAP, CERTIFICATIONS, SOFT_SKILLS,
    EDUCATION_TERMS, WORK_ROLES, EXPERIENCE_YEARS_RE, EXPERIENCE_ALT_RE,
    EXPERIENCE_JD_RE, EXPERIENCE_BARE_RE, MONTHS_EXP_RE, CEFR_RE, DEGREE_RE,
)

PREP_STOPWORDS = {
    "and", "or", "the", "in", "of", "to", "a", "an", "with", "for", "on",
    "at", "by", "from", "is", "are", "was", "were", "be", "been", "as",
}


def _norm(text):
    """Lowercase, strip punctuation — paper normalizes labels the same way."""
    return re.sub(r"[^\w\s#+.\-]", " ", text.lower()).strip()


def _build_term_list(terms):
    out = []
    for t in terms:
        t = t.strip()
        if t:
            out.append(t)
    return sorted(set(out), key=len, reverse=True)


ALL_PROG = _build_term_list(
    PROGRAMMING_LANGUAGES + PROGRAMMING_FRAMEWORKS + PROGRAMMING_TOOLS
)
ALL_CERTS = _build_term_list(CERTIFICATIONS)
ALL_SOFT = _build_term_list(SOFT_SKILLS)
ALL_EDU = _build_term_list(EDUCATION_TERMS)
ALL_ROLES = _build_term_list(WORK_ROLES)
ALL_LANGS = _build_term_list(FOREIGN_LANGUAGES)
ALL_LEVELS = _build_term_list(list(LEVEL_MAP.keys()))

# Patterns for word-boundary matching of multi-word / special-char terms
def _pattern_for(term):
    esc = re.escape(term)
    # allow flexible whitespace, keep + and . meaningful
    esc = esc.replace(r"\ ", r"[\s\-]+").replace(r"\.", r"\.")
    if esc.endswith(r"\+"):
        esc = esc + r"\+"
    return re.compile(r"(?<![\w/+#])" + esc + r"(?![\w/+#])", re.I)


COMPILED = {
    "programming": [(t, _pattern_for(t)) for t in ALL_PROG],
    "certification": [(t, _pattern_for(t)) for t in ALL_CERTS],
    "soft_skill": [(t, _pattern_for(t)) for t in ALL_SOFT],
    "education": [(t, _pattern_for(t)) for t in ALL_EDU],
    "work_role": [(t, _pattern_for(t)) for t in ALL_ROLES],
    "foreign_language": [(t, _pattern_for(t)) for t in ALL_LANGS],
    "level": [(t, _pattern_for(t)) for t in ALL_LEVELS],
}


def _find_all(text, term, pattern):
    """Yield (start, end) for every occurrence of term in text."""
    hits = []
    for m in pattern.finditer(text):
        s, e = m.start(), m.end()
        # skip matches inside longer tokens already covered
        hits.append((s, e))
    return hits


def _overlaps(a_start, a_end, taken):
    for s, e in taken:
        if a_start < e and s < a_end:
            return True
    return False


def _nearest_level_after(text, pos, window=80):
    """Look for a proficiency level declared right after a skill."""
    seg = text[pos:pos + window].lower()
    for lvl, val in LEVEL_MAP.items():
        m = re.search(r"(?<!\w)" + re.escape(lvl) + r"(?!\w)", seg)
        if m:
            return val, lvl
    m = CEFR_RE.search(seg)
    if m and m.group(1).lower() in CEFR_MAP:
        v = CEFR_MAP[m.group(1).lower()]
        return v, m.group(1)
    return None, None


def _nearest_level_before(text, pos, window=60):
    """Look for a level declared right before a skill ('advanced Python')."""
    seg = text[max(0, pos - window):pos].lower()
    for lvl, val in LEVEL_MAP.items():
        if re.search(re.escape(lvl) + r"[\s\-]*$", seg):
            return val, lvl
    m = re.search(r"\b([a-c][12])\b[\s\-]*$", seg)
    if m and m.group(1).lower() in CEFR_MAP:
        return CEFR_MAP[m.group(1).lower()], m.group(1)
    return None, None


def extract_entities(text):
    """Extract the six semantic categories with evidence offsets."""
    doc = {
        "programming_languages": [],
        "foreign_languages": [],
        "certifications": [],
        "soft_skills": [],
        "education": [],
        "work_experience": [],
        "experience_years": [],
    }
    if not isinstance(text, str) or not text.strip():
        return doc

    # --- experience years (regex) ------------------------------------
    for m in EXPERIENCE_YEARS_RE.finditer(text):
        val = float(m.group(1))
        if 0 < val <= 40:
            doc["experience_years"].append({
                "value": val, "start": m.start(), "end": m.end(),
                "confidence": 0.95, "text": m.group(0),
            })
    for m in EXPERIENCE_ALT_RE.finditer(text):
        val = float(m.group(1))
        if 0 < val <= 40 and not any(
            abs(s - m.start()) < 20 for s in [e["start"] for e in doc["experience_years"]]
        ):
            doc["experience_years"].append({
                "value": val, "start": m.start(), "end": m.end(),
                "confidence": 0.90, "text": m.group(0),
            })
    for m in EXPERIENCE_JD_RE.finditer(text):
        val = float(m.group(1))
        if 0 < val <= 40 and not any(
            abs(s - m.start()) < 20 for s in [e["start"] for e in doc["experience_years"]]
        ):
            doc["experience_years"].append({
                "value": val, "start": m.start(), "end": m.end(),
                "confidence": 0.90, "text": m.group(0),
            })
    for m in EXPERIENCE_BARE_RE.finditer(text):
        val = float(m.group(1))
        if 0 < val <= 40 and not any(
            abs(s - m.start()) < 20 for s in [e["start"] for e in doc["experience_years"]]
        ):
            doc["experience_years"].append({
                "value": val, "start": m.start(), "end": m.end(),
                "confidence": 0.70, "text": m.group(0),
            })
    for m in MONTHS_EXP_RE.finditer(text):
        val = round(float(m.group(1)) / 12.0, 2)
        if val > 0:
            doc["experience_years"].append({
                "value": val, "start": m.start(), "end": m.end(),
                "confidence": 0.85, "text": m.group(0),
            })

    # --- foreign languages + CEFR ------------------------------------
    taken_fl = []
    for term, pat in COMPILED["foreign_language"]:
        for s, e in _find_all(text, term, pat):
            if _overlaps(s, e, taken_fl):
                continue
            taken_fl.append((s, e))
            # CEFR level near the mention
            seg_after = text[e:e + 40].lower()
            m = re.match(r"\s*[\(\[]?\s*([a-c][12])\s*[\)\]]?\s", seg_after) or \
                re.search(r"\s*[\(\[]?\s*([a-c][12])\s*[\)\]]?", seg_after)
            cefr = None
            if m and m.group(1).lower() in CEFR_MAP:
                cefr = m.group(1).upper()
            lvl_val, lvl_txt = _nearest_level_after(text, e, 50)
            if cefr:
                level_val, level_txt = CEFR_MAP[cefr.lower()], cefr
            elif lvl_val is not None:
                level_val, level_txt, cefr = lvl_val, lvl_txt, None
            else:
                level_val, level_txt, cefr = None, None, None
            doc["foreign_languages"].append({
                "text": text[s:e], "start": s, "end": e,
                "confidence": 0.90, "concept": term,
                **({"cefr_level": cefr} if cefr else {}),
                **({"level": level_val} if level_val is not None else {}),
            })

    # --- programming languages + levels -------------------------------
    taken_pl = []
    for term, pat in COMPILED["programming"]:
        for s, e in _find_all(text, term, pat):
            if _overlaps(s, e, taken_pl):
                continue
            taken_pl.append((s, e))
            lvl_val, lvl_txt = _nearest_level_after(text, e, 60)
            if lvl_val is None:
                lvl_val, lvl_txt = _nearest_level_before(text, s, 40)
            doc["programming_languages"].append({
                "text": text[s:e], "start": s, "end": e,
                "confidence": 0.88, "concept": term,
                **({"level": lvl_val} if lvl_val is not None else {}),
            })

    # --- certifications ----------------------------------------------
    taken_c = []
    for term, pat in COMPILED["certification"]:
        for s, e in _find_all(text, term, pat):
            if _overlaps(s, e, taken_c):
                continue
            taken_c.append((s, e))
            doc["certifications"].append({
                "text": text[s:e], "start": s, "end": e,
                "confidence": 0.85, "concept": term,
            })

    # --- soft skills + levels ----------------------------------------
    taken_s = []
    for term, pat in COMPILED["soft_skill"]:
        for s, e in _find_all(text, term, pat):
            if _overlaps(s, e, taken_s):
                continue
            taken_s.append((s, e))
            lvl_val, _ = _nearest_level_after(text, e, 50)
            doc["soft_skills"].append({
                "text": text[s:e], "start": s, "end": e,
                "confidence": 0.80, "concept": term,
                **({"level": lvl_val} if lvl_val is not None else {}),
            })

    # --- education ---------------------------------------------------
    taken_e = []
    for term, pat in COMPILED["education"]:
        for s, e in _find_all(text, term, pat):
            if _overlaps(s, e, taken_e):
                continue
            taken_e.append((s, e))
            doc["education"].append({
                "text": text[s:e], "start": s, "end": e,
                "confidence": 0.82, "concept": term,
            })

    # --- work roles ---------------------------------------------------
    seen_roles = {}
    for term, pat in COMPILED["work_role"]:
        for s, e in _find_all(text, term, pat):
            key = term
            if key in seen_roles:
                continue  # one role claim per role term is enough
            seen_roles[key] = True
            doc["work_experience"].append({
                "role": text[s:e], "text": text[s:e], "start": s, "end": e,
                "confidence": 0.75, "concept": term,
            })

    return doc


if __name__ == "__main__":
    sample = """Experienced Java Developer with 5 years of experience in Spring Boot
    and SQL. AWS Certified Solutions Architect. Fluent English (C1) and advanced
    Python. Bachelor's degree in computer science. Strong communication and
    teamwork skills. DevOps Engineer with Docker and Kubernetes."""
    out = extract_entities(sample)
    print(json.dumps(out, indent=2)[:2000])
