#!/usr/bin/env python3
"""P9 — append the 4 routing features + 4 freshness features to the REAL-DATA
features, EXACTLY mirroring the frozen training pipeline:

  routing  : system/p7/build_features_v5.py (route_scores/jd_track_of over
             engine/p7-route-profiles.json — the SAME shipped profiles)
  freshness: system/p4/sfd_gate.py semantics — per-CV skill->last_year map
             from the same recency extraction used to train (window ±12
             tokens, HALF_LIFE=5, NOW_YEAR=2026), applied over the JD's
             ontology-extracted skills.

Reads : engine/features_real_23.jsonl (from p9-extract-features-real.ts)
        engine/pairs_real_train.json    (row order matches)
Writes: engine/features_real_v5.jsonl  (27 feats, same schema as features_v5)
"""
import json
import math
import re
import sys
from collections import Counter, defaultdict

sys.path.insert(0, "/home/z/my-project/system/p3")
from calibrate import FAMILIES, DEFAULT_FAMILY  # noqa: E402

FEATS_IN = "/home/z/my-project/engine/features_real_23.jsonl"
PAIRS = "/home/z/my-project/engine/pairs_real_train.json"
PROFILES = "/home/z/my-project/engine/p7-route-profiles.json"
ONTOLOGY = "/home/z/my-project/engine/ontology.snapshot.json"
OUT = "/home/z/my-project/engine/features_real_v5.jsonl"

HALF_LIFE = 5.0
NOW_YEAR = 2026
YEARS_WINDOW = 12
WORD = re.compile(r"[a-z0-9\u0600-\u06FF]+")


def toks(t):
    return [w for w in WORD.findall(t.lower()) if len(w) > 1]


def main():
    prof = json.load(open(PROFILES))["profiles"]
    tracks_with_prof = list(prof.keys())
    vecs = {t: dict(v) for t, v in prof.items()}

    # ---- ontology for requirement extraction (freshness) ------------------
    snap = json.load(open(ONTOLOGY))
    id2label = {nd["id"]: nd["label"] for nd in snap["nodes"] if nd.get("kind") != "category"}
    norm = lambda s: re.sub(r"[^a-z0-9\u0600-\u06FF ]+", " ", s.lower()).strip()
    alias_index = defaultdict(set)
    for nd in snap["nodes"]:
        if nd.get("kind") == "category":
            continue
        for a in [nd.get("label", "")]:
            if a:
                alias_index[norm(a)].add(nd["id"])
    for al in snap.get("aliases", []):
        if id2label.get(al["node_id"]) is not None:
            alias_index[al["alias_norm"]].add(al["node_id"])

    def extract_labels(text):
        """Coarse mirror of ont.extract(text).direct — label-level, for recency."""
        tnorm = " " + norm(text) + " "
        found = set()
        for alias, ids in alias_index.items():
            if len(alias) >= 3 and f" {alias} " in tnorm:
                for nid in ids:
                    lab = id2label.get(nid)
                    if lab:
                        found.add(lab)
        return found

    def route_scores(text, jd_title="", jd_text=""):
        cv = Counter(toks(text))
        jdt = set(toks(jd_title)) | set(toks(jd_text[:400]))
        out = {}
        for t, v in vecs.items():
            s = 0.0
            for w, x in v.items():
                c = cv.get(w)
                if c:
                    s += x * (1.0 + 0.1 * min(1.0, math.log1p(c)))
            if t in jdt:
                s += 0.15
            out[t] = s
        return out

    def jd_track_of(jd_text, jd_title=""):
        m = re.search(r"Job Title:\s*([^\n]+)", jd_text)
        if m and m.group(1).strip() in vecs:
            return m.group(1).strip()
        sc = route_scores(jd_text, jd_title, jd_text)
        best = sorted(sc.items(), key=lambda kv: (-kv[1], kv[0]))
        return best[0][0] if best else None

    def conf_of(sc):
        best = sorted(sc.values(), reverse=True)
        return best[0] / best[1] if len(best) > 1 and best[1] > 0 else (1.0 if best and best[0] > 0 else 0.0)

    # ---- freshness per CV (skill label -> last year) ------------------------
    def recency_map(cv_text, cv_labels=None):
        cvtoks = toks(cv_text)
        year_at = {}
        for i, w in enumerate(cvtoks):
            if re.fullmatch(r"(19|20)\d{2}", w):
                y = int(w)
                if 1950 <= y <= 2035:
                    year_at[i] = y
        out = {}
        for lab in (cv_labels if cv_labels is not None else extract_labels(cv_text)):
            needle = toks(lab)
            if not needle:
                continue
            last = None
            for i in range(len(cvtoks) - len(needle) + 1):
                if cvtoks[i:i + len(needle)] == needle:
                    for d in range(-YEARS_WINDOW, YEARS_WINDOW + 1):
                        y = year_at.get(i + d)
                        if y is not None and (last is None or y > last):
                            last = y
            if last is not None:
                out[lab] = last
        return out

    pairs = json.load(open(PAIRS))["rows"]
    out_f = open(OUT, "w", encoding="utf-8")
    n = 0
    for line, p in zip(open(FEATS_IN, encoding="utf-8"), pairs):
        if not line.strip():
            continue
        row = json.loads(line)
        f = dict(row["features"])
        cvt, jdt = p["cv"]["text"], p["jd"]["text"]
        jti = p["jd"].get("title", "")

        # ---- routing (mirror of build_features_v5) ----
        t_jd = jd_track_of(jdt, jti)
        scores = route_scores(cvt, jti, jdt)
        jself = route_scores(jdt, jti, jdt)
        if t_jd is None or t_jd not in scores:
            rn, rr = 0.0, float(len(scores))
        else:
            st = scores[t_jd]
            mx = max(scores.values()) or 1.0
            rn = st / mx if mx > 0 else 0.0
            rr = 1.0 + sum(1 for s in scores.values() if s > st)
        num = sum(scores[t] * jself.get(t, 0.0) for t in scores)
        a2 = sum(v * v for v in scores.values()) or 1.0
        b2 = sum(v * v for v in jself.values()) or 1.0
        rcos = num / math.sqrt(a2 * b2)
        rconf = conf_of(jself)
        f["route_norm"] = round(float(rn), 4)
        f["route_rank"] = float(rr)
        f["route_cos"] = round(float(rcos), 4)
        f["route_jdconf"] = round(float(rconf), 4)

        # ---- freshness (mirror of sfd_gate over JD-required skills) ----
        cv_labels = extract_labels(cvt)   # computed ONCE per row (was per-label: quadratic)
        rec = recency_map(cvt, cv_labels)
        req_labels = extract_labels(jdt)
        if req_labels:
            covered, missing = [], 0
            for lab in req_labels:
                y = rec.get(lab)
                if y is None:
                    if lab not in cv_labels:
                        missing += 1
                    continue
                covered.append(0.5 ** (max(0, NOW_YEAR - y) / HALF_LIFE))
            avg = sum(covered) / len(covered) if covered else 0.0
            f["fresh_cov"] = round(avg, 4)
            f["stale_cov"] = round(sum(1 - c for c in covered) / len(covered) if covered else 0.0, 4)
            f["fresh_missing"] = round(missing / max(1, len(req_labels)), 4)
        else:
            f["fresh_cov"], f["stale_cov"], f["fresh_missing"] = 0.0, 0.0, 0.0
        f["has_dates"] = 1.0 if re.search(r"\b(19|20)\d{2}\b", cvt) else 0.0

        out_f.write(json.dumps({
            "cv_id": row["cv_id"], "jd_id": row["jd_id"], "label": row["label"],
            "slice": row.get("slice", ""), "features": f,
        }, ensure_ascii=False) + "\n")
        n += 1
    out_f.close()
    print(f"wrote {n} rows -> {OUT}")


if __name__ == "__main__":
    main()
