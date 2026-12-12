"""P0 — Full ESCO snapshot builder (offline, no Postgres).

Builds a single JSON snapshot from the six ESCO CSVs already in the repo:
  skills_en.csv                -> skills + alt/hidden labels  (~104k)
  occupations_en.csv           -> occupations (~3k, with iscoGroup)
  broaderRelationsSkillPillar  -> skill -> broader-skill edges
  skillsHierarchy_en.csv       -> skill group tree levels
  digitalSkillsCollection_en   -> digital skills subset
  occupationSkillRelations     -> occupation -> skill (essential/optional)

Output: data/processed/esco_snapshot.json
  labels:     normalized label/alias -> skill uri
  skills:     uri -> {label, type, alt}
  occ_labels: normalized occupation label/alias -> occupation uri
  occupations: uri -> {label, isco}
  occ_skills: occupation uri -> [(skill uri, relation, skill type)]
  broader:    skill uri -> parent uri
This snapshot is the *referential anchor universe* for the whole engine:
no skill claim is verified unless its id comes from here.
"""
import csv
import json
import os
import re
import sys
import time

ESCO_DIR = "/home/z/my-project/data/raw/esco"
OUT = "/home/z/my-project/data/processed/esco_snapshot.json"

_norm_re = re.compile(r"[^\w\s#+.\-]")

def norm(s: str) -> str:
    """Snapshot-wide normalization (must match the extractor's norm exactly)."""
    s = _norm_re.sub(" ", (s or "").lower())
    return re.sub(r"\s+", " ", s).strip()

def rows(path):
    with open(path, encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            yield r

def split_labels(blob: str):
    for alt in re.split(r"[\n\r]+", blob or ""):
        alt = alt.strip().strip(",").strip()
        if alt and len(alt) > 1:
            yield alt

def main():
    t0 = time.time()
    labels, skills = {}, {}
    n_pref = n_alt = 0
    for r in rows(f"{ESCO_DIR}/skills_en.csv"):
        uri = r.get("conceptUri") or ""
        if not uri:
            continue
        pref = (r.get("preferredLabel") or "").strip()
        skills[uri] = {"label": pref, "type": r.get("skillType") or ""}
        if pref:
            labels.setdefault(norm(pref), uri)
            n_pref += 1
        for alt in split_labels(r.get("altLabels")):
            labels.setdefault(norm(alt), uri)
            n_alt += 1
    # digital skills collection adds more alt labels
    n_dig = 0
    for r in rows(f"{ESCO_DIR}/digitalSkillsCollection_en.csv"):
        uri = r.get("conceptUri") or ""
        pref = (r.get("preferredLabel") or "").strip()
        if uri and pref and uri not in skills:
            skills[uri] = {"label": pref, "type": "skill"}
            labels.setdefault(norm(pref), uri)
            n_dig += 1
        for alt in split_labels(r.get("altLabels")):
            if alt:
                labels.setdefault(norm(alt), uri)
                n_dig += 1

    # occupations
    occ_labels, occupations = {}, {}
    for r in rows(f"{ESCO_DIR}/occupations_en.csv"):
        uri = r.get("conceptUri") or ""
        if not uri:
            continue
        pref = (r.get("preferredLabel") or "").strip()
        occupations[uri] = {"label": pref, "isco": r.get("iscoGroup") or ""}
        if pref:
            occ_labels.setdefault(norm(pref), uri)
        for alt in split_labels(r.get("altLabels")):
            occ_labels.setdefault(norm(alt), uri)

    # broader relations (skill -> parent skill)
    broader = {}
    for r in rows(f"{ESCO_DIR}/broaderRelationsSkillPillar_en.csv"):
        child, parent = r.get("conceptUri") or "", r.get("broaderUri") or ""
        if child and parent and child != parent:
            broader.setdefault(child, set()).add(parent)
    broader = {k: sorted(v) for k, v in broader.items()}

    # occupation -> skill relations
    occ_skills = {}
    n_rel = 0
    for r in rows(f"{ESCO_DIR}/occupationSkillRelations_en.csv"):
        occ, rel = r.get("occupationUri") or "", r.get("relationType") or ""
        skill = r.get("skillUri") or ""
        stype = r.get("skillType") or ""
        if occ and skill:
            occ_skills.setdefault(occ, []).append([skill, rel, stype])
            n_rel += 1

    snap = {
        "version": "P0-full-1.0",
        "built_at": time.strftime("%Y-%m-%d"),
        "counts": {
            "skills": len(skills), "labels": len(labels),
            "preferred": n_pref, "alt": n_alt, "digital_extra": n_dig,
            "occupations": len(occupations), "occ_labels": len(occ_labels),
            "broader_edges": sum(len(v) for v in broader.values()),
            "occ_skill_relations": n_rel,
        },
        "labels": labels, "skills": skills,
        "occ_labels": occ_labels, "occupations": occupations,
        "occ_skills": occ_skills, "broader": broader,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, separators=(",", ":"))
    print(f"snapshot built in {time.time()-t0:.1f}s -> {OUT}")
    print(json.dumps(snap["counts"], indent=2))
    # sanity: a few lookups must succeed
    for probe in ["java", "spring boot", "kubernetes", "docker", "sql"]:
        hit = labels.get(norm(probe))
        print(f"probe {probe!r:16} -> {hit}")

if __name__ == "__main__":
    main()
