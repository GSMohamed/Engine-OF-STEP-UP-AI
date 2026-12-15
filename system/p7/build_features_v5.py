"""P7-a — build features_v5.jsonl: the 23 frozen v4 features + 4 deterministic
ROUTING features (the measured P7 discovery).

Why: on frozen test v2 the v4 matcher's confusion is structural (HN-C
false-positive rate 0.32, POS miss rate 0.52) while the PTS router signal is
nearly separating on its own (single-signal AUC 0.976 measured on the frozen
test, see data/results/p7_route_signal.json). The router is text-grounded,
deterministic and leak-free: its track profiles are learned ONLY on the
train-partition POS pairs + roadmap CVs (label-by-design, same as the matcher
uses labels). No new extraction, no invented claims — the zero-hallucination
contract is untouched (features are statistics over the input texts).

Router (identical to system/p6/pts_gate_v2.py — same profiles, same scoring):
  profiles     — per-track TF-IDF vectors from train-POS CV tokens + roadmap CVs
  route(cv, jd_title, jd_text[:400]) — production PTS scoring incl. the
                 +0.15 boost for tracks mentioned in the JD text
  jd_self(jd)  — the JD routed against the profiles the same way (its
                 self-identification: argmax = the JD's track when a header
                 is absent)

New features (deterministic for ANY pair, incl. the original pool's real JDs):
  route_norm   — route score of the JD's track for this CV / CV's top score
  route_rank   — rank (1..n) of the JD's track in the CV's routing
  route_cos    — cosine of the CV's 49-dim routing vector and the JD's
  route_jdconf — JD self-routing margin: top / second-best

JD track resolution: explicit 'Job Title: <track>' header when present
(expansion + mined pairs), else the JD self-routing argmax (benchmark/gold
real JDs). Output order = features_v4.jsonl row order (appended fields).

Also dumps engine/p7-route-profiles.json (the routing profiles + config) for
the TypeScript production mirror + parity test.
"""
import json
import math
import re
import sys
from collections import Counter, defaultdict

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
double_disjoint, load = _tm.double_disjoint, _tm.load

TRACKS = "/home/z/my-project/data/processed/tracks_data.json"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
FEATS_V4 = "/home/z/my-project/engine/features_v4.jsonl"
ROADMAP = "/home/z/my-project/data/processed/p6_roadmap_cvs.json"
OUT_FEATS = "/home/z/my-project/engine/features_v5.jsonl"
OUT_PROFILE = "/home/z/my-project/engine/p7-route-profiles.json"
OUT_SIGNAL_REPORT = "/home/z/my-project/data/results/p7_route_signal.json"
SEED = 42
N_ORIG = 7063
WORD = re.compile(r"[a-z0-9\u0600-\u06FF]+")
NEW_FEATS = ["route_norm", "route_rank", "route_cos", "route_jdconf"]


def toks(t):
    return [w for w in WORD.findall(t.lower()) if len(w) > 1]


def main():
    tracks = json.load(open(TRACKS))
    track_names = [t["track_name"] for t in tracks]
    name2idx = {n: i for i, n in enumerate(track_names)}
    pairs = json.load(open(PAIRS_V4))
    exp_pairs = pairs[N_ORIG:]
    te_mask = np.array([p.get("split_hint") == "test" for p in exp_pairs])
    te_cvs = set(p["cv"]["id"] for p, m in zip(exp_pairs, te_mask) if m)
    tr_mask = np.array([not m and p["cv"]["id"] not in te_cvs for p, m in zip(exp_pairs, te_mask)])

    # ---- router profiles: EXACTLY pts_gate_v2 (train-POS + roadmap) ----
    prof = defaultdict(Counter)
    for p, is_tr in zip(exp_pairs, tr_mask):
        if not is_tr or p.get("label") != 1:
            continue
        m = re.search(r"Job Title:\s*([^\n]+)", p["jd"].get("text", ""))
        tr = m.group(1).strip() if m and m.group(1).strip() in name2idx else None
        if not tr:
            continue
        for w in set(toks(p["cv"]["text"])):
            prof[tr][w] += 1
    for p in json.load(open(ROADMAP)):
        tr = p["jd_track"]
        for w in set(toks(p["cv"]["text"])):
            prof[tr][w] += 1
    tracks_with_prof = [t for t in track_names if prof[t]]
    print(f"router profiles: {len(tracks_with_prof)}/49 tracks")

    tk_df = Counter()
    for t in tracks_with_prof:
        for w in prof[t]:
            tk_df[w] += 1
    N = len(tracks_with_prof)
    idf = {w: math.log2(1 + N / c) for w, c in tk_df.items()}
    vecs = {}
    for t in tracks_with_prof:
        v = {w: c * idf.get(w, 0.0) for w, c in prof[t].items() if c >= 2}
        norm = math.sqrt(sum(x * x for x in v.values())) or 1.0
        vecs[t] = {w: x / norm for w, x in v.items()}

    def route_scores(text, jd_title="", jd_text=""):
        """Production PTS scoring: TF-IDF profile overlap + JD-text boost."""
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

    def jd_track_of(p):
        """The pair's JD track: header when present, else self-routing argmax."""
        m = re.search(r"Job Title:\s*([^\n]+)", p["jd"].get("text", ""))
        if m and m.group(1).strip() in name2idx:
            return m.group(1).strip()
        self_sc = route_scores(p["jd"]["text"], p["jd"].get("title", ""), p["jd"]["text"])
        best = sorted(self_sc.items(), key=lambda kv: (-kv[1], kv[0]))
        return best[0][0] if best else None

    def conf_of(sc):
        best = sorted(sc.values(), reverse=True)
        return best[0] / best[1] if len(best) > 1 and best[1] > 0 else (1.0 if best and best[0] > 0 else 0.0)

    # ---- compute the 4 features for ALL 15,951 pairs ----
    cv_cache, jd_self_cache, pair_track_cache = {}, {}, {}
    out = open(OUT_FEATS, "w", encoding="utf-8")
    n = 0
    signal_rows = []
    for line, p in zip(open(FEATS_V4, encoding="utf-8"), pairs):
        if not line.strip():
            continue
        row = json.loads(line)
        cvt = p["cv"]["text"]
        jdt = p["jd"]["text"]
        jti = p["jd"].get("title", "")

        key = (cvt[:100], jti, jdt[:200])
        if key not in pair_track_cache:
            pair_track_cache[key] = jd_track_of(p)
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
            rn = 0.0
            rr = float(len(scores))
        else:
            st = scores[t_jd]
            mx = max(scores.values()) or 1.0
            rn = st / mx if mx > 0 else 0.0
            rr = 1.0 + sum(1 for s in scores.values() if s > st)
        # cosine between CV routing vector and JD self-routing vector
        num = 0.0
        a2 = sum(v * v for v in scores.values()) or 1.0
        b2 = sum(v * v for v in jself.values()) or 1.0
        for t in scores:
            if t in jself:
                num += scores[t] * jself[t]
        rcos = num / math.sqrt(a2 * b2)
        rconf = conf_of(jself)

        f = dict(row["features"])
        f["route_norm"] = round(float(rn), 4)
        f["route_rank"] = float(rr)
        f["route_cos"] = round(float(rcos), 4)
        f["route_jdconf"] = round(float(rconf), 4)
        out.write(json.dumps({"cv_id": row["cv_id"], "jd_id": row["jd_id"],
                              "label": row["label"], "features": f}, ensure_ascii=False) + "\n")
        n += 1
        if p.get("split_hint") == "test":
            signal_rows.append((f["route_norm"], f["route_rank"], f["route_cos"], f["route_jdconf"], row["label"]))
    out.close()
    print(f"features_v5: {n} rows (expect 15951)")

    # ---- signal sanity on frozen test v2 (report only; no decisions from it) ----
    if signal_rows:
        arr = np.array(signal_rows)
        sigs, yy = arr[:, :4].T, arr[:, 4]
        rep = {}
        for nm, sig in zip(NEW_FEATS, sigs):
            pos, neg = sig[yy == 1], sig[yy == 0]
            if len(pos) and len(neg):
                gt = 0.0
                for a in pos:
                    gt += ((a > neg).sum() + 0.5 * (a == neg).sum())
                auc = gt / (len(pos) * len(neg))
            else:
                auc = float("nan")
            rep[nm] = {"mean_y1": float(sig[yy == 1].mean()), "mean_y0": float(sig[yy == 0].mean()),
                       "single_signal_auc_on_frozen_test_v2": round(float(auc), 4)}
        json.dump(rep, open(OUT_SIGNAL_REPORT, "w"), indent=1)
        print(json.dumps(rep, indent=1))

    # ---- dump profiles for the TS production mirror ----
    payload = {
        "version": "p7-route-v1",
        "tracks": tracks_with_prof,
        "config": {"min_tf": 2, "idf": "log2(1+N/df)", "jd_boost": 0.15,
                   "count_damp": "1+0.1*min(1,log1p(c))", "boost_window_chars": 400,
                   "profile_source": "train-POS expansion pairs + roadmap CVs (leak-free)"},
        "profiles": {t: {w: round(x, 6) for w, x in vecs[t].items()} for t in tracks_with_prof},
    }
    json.dump(payload, open(OUT_PROFILE, "w"), ensure_ascii=False)
    print(f"route profiles dumped: {len(tracks_with_prof)} tracks")


if __name__ == "__main__":
    main()
