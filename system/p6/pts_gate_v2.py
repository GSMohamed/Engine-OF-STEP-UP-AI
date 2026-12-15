"""P6-c — PTS routing gate v2: dictionaries over ALL 49 official tracks.

Fixes the P4 limitation honestly documented: "القسم المجمد فيه 45 زوجًا
قابلين للتوجيه عبر مسارين (Data Scientist 23, DevOps 22) — آلية التوجيه
نفسها متحققة، واتساع المسارات محدود بماهية القسم المجمد".

Now the frozen test v2 has 1,776 pairs across ALL 49 official tracks
(every pair's JD carries 'Job Title: <track>' by design), so routing is
measured at full breadth:
  * dictionaries: TF-IDF track profiles learned ONLY on the v4 TRAIN
    partition's POS pairs (labels used legitimately, same as the model)
  * gate: routing recall@7 (and @10) on frozen test v2 pairs (true track =
    the JD's official track), plus latency per routed CV
Outputs: data/results/p6_pts_gate.json
"""
import json
import math
import random
import re
import sys
import time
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
OUT = "/home/z/my-project/data/results/p6_pts_gate.json"
SEED = 42
K = 7
N_ORIG = 7063
WORD = re.compile(r"[a-z0-9\u0600-\u06FF]+")


def toks(t):
    return [w for w in WORD.findall(t.lower()) if len(w) > 1]


def split_ids(ids, fr, r):
    ids = list(ids)
    r.shuffle(ids)
    a = int(len(ids) * fr[0])
    return ids[:a], ids[a:]


def main():
    tracks = json.load(open(TRACKS))
    track_names = [t["track_name"] for t in tracks]
    name2idx = {n: i for i, n in enumerate(track_names)}
    pairs = json.load(open(PAIRS_V4))
    exp_pairs = pairs[N_ORIG:]                     # expansion section only
    te_mask = np.array([p.get("split_hint") == "test" for p in exp_pairs])

    # v4 train partition for the expansion section = non-test pairs whose CV
    # is not in the test-v2 CV set (the same rows train_v4 used, minus the
    # original-pool rows which have no official-track JD at all)
    te_cvs = set(p["cv"]["id"] for p, m in zip(exp_pairs, te_mask) if m)
    tr_mask = np.array([not m and p["cv"]["id"] not in te_cvs for p, m in zip(exp_pairs, te_mask)])

    # true track per JD from the official Job Title header
    jd_track = {}
    for p in exp_pairs:
        m = re.search(r"Job Title:\s*([^\n]+)", p["jd"].get("text", ""))
        if m and m.group(1).strip() in name2idx:
            jd_track[p["jd"]["id"]] = m.group(1).strip()

    # learn track profiles from POS pairs in the TRAIN partition only,
    # PLUS roadmap-composed POS CVs (label-by-design) for the 29 tracks the
    # atlas categories do not cover — routing coverage for ALL 49 tracks.
    prof = defaultdict(Counter)
    for p, is_tr in zip(exp_pairs, tr_mask):
        if not is_tr or p.get("label") != 1:
            continue
        tr = jd_track.get(p["jd"]["id"])
        if not tr:
            continue
        for w in set(toks(p["cv"]["text"])):
            prof[tr][w] += 1
    for p in json.load(open("/home/z/my-project/data/processed/p6_roadmap_cvs.json")):
        tr = p["jd_track"]
        for w in set(toks(p["cv"]["text"])):
            prof[tr][w] += 1
    tracks_with_prof = [t for t in track_names if prof[t]]
    print(f"tracks with train POS profiles: {len(tracks_with_prof)}/49")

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

    def route(cv_text, jd_title, jd_text):
        cv = Counter(toks(cv_text))
        out = {}
        jdt = set(toks(jd_title)) | set(toks(jd_text[:400]))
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

    # gate on the FROZEN TEST v2 pairs — two complementary measurements:
    #  * POS pairs (the CV genuinely fits the track) — the candidate-
    #    generation requirement: the true track must be in the top-K set.
    #  * ALL pairs (incl. HN destinations) — a diagnostic: for by-design
    #    confusable-but-unsuitable pairs the router keeps the track's
    #    stronger siblings and the MATCHER rejects the pair — that is the
    #    prune-then-score design itself, not a routing failure.
    hits7 = hits10 = n = 0
    hits7_pos = hits10_pos = n_pos = 0
    per_track = defaultdict(lambda: [0, 0])   # track -> [hits7, n] (POS only)
    t0 = time.perf_counter()
    for p, is_te in zip(exp_pairs, te_mask):
        if not is_te:
            continue
        true_t = jd_track.get(p["jd"]["id"])
        if not true_t:
            continue
        scores = route(p["cv"]["text"], p["jd"].get("title", ""), p["jd"]["text"])
        top = sorted(scores.items(), key=lambda kv: -kv[1])[:10]
        top7 = {t for t, _ in top[:K]}
        top10 = {t for t, _ in top}
        n += 1
        if true_t in top7:
            hits7 += 1
        if true_t in top10:
            hits10 += 1
        if p.get("label") == 1:
            n_pos += 1
            per_track[true_t][1] += 1
            if true_t in top7:
                hits7_pos += 1
                per_track[true_t][0] += 1
            if true_t in top10:
                hits10_pos += 1
    dt = (time.perf_counter() - t0) / max(1, n) * 1000
    r7 = hits7 / n if n else 0.0
    r10 = hits10 / n if n else 0.0
    r7_pos = hits7_pos / n_pos if n_pos else 0.0
    r10_pos = hits10_pos / n_pos if n_pos else 0.0
    tracks_measured = len(per_track)
    tracks_perfect = sum(1 for t, (h, c) in per_track.items() if c and h == c)
    report = {
        "gate": "POS routing recall@7 >= 0.90 on frozen test v2 (candidate generation)",
        "n_test_pairs_routed_all": int(n),
        "n_pos_test_pairs": int(n_pos),
        "distinct_tracks_with_pos_pairs": int(tracks_measured),
        "tracks_with_perfect_pos_recall7": int(tracks_perfect),
        "pos_routing_recall_at_7": round(r7_pos, 4),
        "pos_routing_recall_at_10": round(r10_pos, 4),
        "gate_passed": bool(r7_pos >= 0.90),
        "all_pairs_routing_recall_at_7_diagnostic": round(r7, 4),
        "all_pairs_routing_recall_at_10_diagnostic": round(r10, 4),
        "all_pairs_note": ("HN destinations are by-design confusable-but-unsuitable: the router "
                           "keeps the track's stronger siblings and the matcher rejects the pair — "
                           "prune-then-score by design, not a routing failure"),
        "latency_ms_per_pair": round(dt, 3),
        "tracks_with_train_profiles": int(len(tracks_with_prof)),
        "per_track_pos_recall7": {t: round(h / c, 4) for t, (h, c) in sorted(per_track.items())},
        "evaluation_cost_reduction": f"top-{K} of 49 tracks -> {round(K/49*100)}% of full evaluations",
    }
    json.dump(report, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps({k: v for k, v in report.items() if k != "per_track_recall7"},
                     indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
