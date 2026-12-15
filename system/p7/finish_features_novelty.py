"""P7-c step 2 — finish the novelty calibration rows to the full 27-feature
schema: 19 TS features (evaluate-and-features.ts, just run) + 4 freshness
features (copied EXACTLY from the source pair's row: same CV, same JD
information content) + 4 routing features (RECOMPUTED on the paraphrased JD
text — the document order change alters the 400-char boost window, which
is precisely the document-novelty effect we want the quantiles to see).

Output: engine/features_novelty.jsonl (rows aligned with
engine/pairs_cal_novelty.json order).
"""
import json
import math
import re
from collections import Counter

WORD = re.compile(r"[a-z0-9\u0600-\u06FF]+")
FRESH = ["fresh_cov", "stale_cov", "fresh_missing", "has_dates"]
ROUTE = ["route_norm", "route_rank", "route_cos", "route_jdconf"]

FEATS19 = "/home/z/my-project/engine/features_novelty19.jsonl"
PAIRS_NOVEL = "/home/z/my-project/engine/pairs_cal_novelty.json"
FEATS_V4 = "/home/z/my-project/engine/features_v4.jsonl"
PROFILES = "/home/z/my-project/engine/p7-route-profiles.json"
OUT = "/home/z/my-project/engine/features_novelty.jsonl"


def toks(t):
    return [w for w in WORD.findall(t.lower()) if len(w) > 1]


def main():
    payload = json.load(open(PROFILES))
    vecs = {t: {w: x for w, x in prof.items()} for t, prof in payload["profiles"].items()}
    tracks = payload["tracks"]

    pairs = json.load(open(PAIRS_NOVEL))
    rows19 = [json.loads(l) for l in open(FEATS19, encoding="utf-8") if l.strip()]
    assert len(rows19) == len(pairs), f"{len(rows19)} vs {len(pairs)}"
    # source rows for freshness copy (indexed by row number in features_v4)
    src_rows = [json.loads(l) for l in open(FEATS_V4, encoding="utf-8") if l.strip()]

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

    def conf_of(sc):
        best = sorted(sc.values(), reverse=True)
        return best[0] / best[1] if len(best) > 1 and best[1] > 0 else (1.0 if best and best[0] > 0 else 0.0)

    name2idx = {n: i for i, n in enumerate(tracks)}
    cv_cache, jd_self_cache, pair_track_cache = {}, {}, {}
    out = open(OUT, "w", encoding="utf-8")
    n = 0
    for row19, p in zip(rows19, pairs):
        f = dict(row19["features"])
        src = src_rows[p["source_row"]]
        for k in FRESH:
            f[k] = src["features"][k]

        cvt, jdt, jti = p["cv"]["text"], p["jd"]["text"], p["jd"].get("title", "")
        key = (cvt[:100], jti, jdt[:200])
        if key not in pair_track_cache:
            m = re.search(r"Job Title:\s*([^\n]+)", jdt)
            if m and m.group(1).strip() in name2idx:
                pair_track_cache[key] = m.group(1).strip()
            else:
                sc = route_scores(jdt, jti, jdt)
                best = sorted(sc.items(), key=lambda kv: (-kv[1], kv[0]))
                pair_track_cache[key] = best[0][0]
        t_jd = pair_track_cache[key]

        cvk = (cvt, jti, jdt[:400])
        if cvk not in cv_cache:
            cv_cache[cvk] = route_scores(cvt, jti, jdt)
        scores = cv_cache[cvk]
        jdk = (jdt, jti)
        if jdk not in jd_self_cache:
            jd_self_cache[jdk] = route_scores(jdt, jti, jdt)
        jself = jd_self_cache[jdk]

        if t_jd is None or t_jd not in scores:
            rn, rr = 0.0, float(len(scores))
        else:
            st = scores[t_jd]
            mx = max(scores.values()) or 1.0
            rn = st / mx if mx > 0 else 0.0
            rr = 1.0 + sum(1 for s in scores.values() if s > st)
        num = 0.0
        a2 = sum(v * v for v in scores.values()) or 1.0
        b2 = sum(v * v for v in jself.values()) or 1.0
        for t in scores:
            if t in jself:
                num += scores[t] * jself[t]
        rcos = num / math.sqrt(a2 * b2)

        f["route_norm"] = round(float(rn), 4)
        f["route_rank"] = float(rr)
        f["route_cos"] = round(float(rcos), 4)
        f["route_jdconf"] = round(float(conf_of(jself)), 4)
        out.write(json.dumps({"cv_id": row19["cv_id"], "jd_id": row19["jd_id"],
                              "label": row19["label"], "features": f}, ensure_ascii=False) + "\n")
        n += 1
    out.close()
    print(f"features_novelty: {n} rows with {len(f)} features")


if __name__ == "__main__":
    main()
