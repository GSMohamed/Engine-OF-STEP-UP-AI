"""P7-c step 1 — build the DOCUMENT-NOVELTY calibration slice.

The P6 diagnosis (p6_conformal_v4.json / P6_REPORT §4): label-in-set coverage
sits below nominal (0.843 / 0.833 vs 0.90) because the calibration slices only
ever contain JD texts the fit slice has seen (variant 0/1), while the frozen
test v2 uses variant-2 texts — a DOCUMENT NOVELTY gap ("نصوص المتغير 2 لم
تُرَ في أي شريحة معايرة").

Fix (leak-free, decided BEFORE any test measurement): every pair in
calA ∪ calB gets ONE additional calibration pair whose JD document is a
DETERMINISTIC PARAPHRASE of the source JD — same information content, same
label, same CV, genuinely NEW document text (never seen in fit, distinct
from variant 2). Paraphrase transformations (all deterministic, seeded by
the JD id — no model, no randomness beyond the seeded rng):
  * the 'Job Title:' line is kept verbatim (track identity preserved)
  * requirement bullet lists are ROTATED (same set, different order)
  * prose sentences inside each paragraph run are SHUFFLED
  * section headers are reworded among 4 fixed variants
The novelty rows are CALIBRATION-ONLY (never fit, never test).

Output: engine/pairs_cal_novelty.json  (gold format for the TS pipeline)
        data/processed/p7_novelty_map.json (novel jd_id -> source row index)
"""
import hashlib
import json
import random
import re
import sys
from collections import defaultdict

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("train_model", "/home/z/my-project/engine/train-model.py")
_tm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tm)
load, double_disjoint = _tm.load, _tm.double_disjoint

sys.path.insert(0, "/home/z/my-project/system/p3")
from train_v31 import double_disjoint_inner  # noqa: E402

FEATS_V32 = "/home/z/my-project/engine/features_v32.jsonl"
FEATS_V5 = "/home/z/my-project/engine/features_v5.jsonl"
PAIRS_V4 = "/home/z/my-project/engine/pairs_v4.json"
OUT_PAIRS = "/home/z/my-project/engine/pairs_cal_novelty.json"
OUT_MAP = "/home/z/my-project/data/processed/p7_novelty_map.json"
SEED = 42
N_ORIG = 7063

HEADER_VARIANTS = ["Requirements:", "What you'll need:", "Required skills:", "You should have:"]
TITLE_RE = re.compile(r"^Job Title:\s*(.+)$", re.M)
REQHDR_RE = re.compile(r"^(requirements|required skills|qualifications)\s*:\s*$", re.I)


def paraphrase(jd_text, rng):
    lines = jd_text.splitlines()
    title_lines, bullets, prose_runs, cur_prose = [], [], [], []
    for ln in lines:
        s = ln.strip()
        if s.startswith("Job Title:"):
            title_lines.append(ln)
        elif s.startswith("- ") or s.startswith("* "):
            bullets.append(ln)
        elif REQHDR_RE.match(s):
            prose_runs.append(("REQHDR", len(cur_prose), cur_prose))
            cur_prose = []
            prose_runs.append(("REQHDR_MARKER", 0, [ln]))
        else:
            cur_prose.append(ln)
    prose_runs.append(("TAIL", 0, cur_prose)) if cur_prose else None

    out = list(title_lines)
    for kind, _, run in prose_runs:
        if kind == "REQHDR_MARKER":
            continue
        if kind == "REQHDR":
            pass
        # shuffle sentences within the prose run (keep the run as a block)
        if run:
            sents = []
            for ln in run:
                parts = re.split(r"(?<=[.!?])\s+", ln)
                sents.extend([p for p in parts if p.strip()])
            if sents and len(sents) > 1:
                rng.shuffle(sents)
            out.extend(sents)
    # reword the first requirements-like header
    text_so_far = "\n".join(out)
    m = re.search(r"^(requirements|required skills|qualifications)\s*:\s*$", text_so_far, re.M | re.I)
    if m:
        variant = HEADER_VARIANTS[rng.randrange(len(HEADER_VARIANTS))]
        text_so_far = text_so_far[:m.start()] + variant + text_so_far[m.end():]
    # rotate the bullet block as a whole (same set, new order)
    if bullets:
        k = rng.randrange(1, max(2, len(bullets)))
        bullets = bullets[k:] + bullets[:k]
        text_so_far = text_so_far.rstrip() + "\n" + "\n".join(bullets)
    return text_so_far


def main():
    # reproduce the v4/v5 slices EXACTLY (same code path as train_v5.py)
    rows32, _, _, _ = load(FEATS_V32)
    rng = random.Random(SEED)
    _, te32 = double_disjoint(rows32, rng)
    te_orig = np.array(te32)
    rows, names, X, y = load(FEATS_V5)
    pairs = json.load(open(PAIRS_V4))
    hints = [p.get("split_hint") for p in pairs[N_ORIG:]]
    te_v2 = np.array(N_ORIG + np.array([i for i, h in enumerate(hints) if h == "test"]))
    tr_exp = np.array(N_ORIG + np.array([i for i, h in enumerate(hints) if h != "test"]))
    te2_cvs = set(rows[i]["cv_id"] for i in te_v2)
    train_part = np.array([i for i in sorted(list(set(range(N_ORIG)) - set(te_orig.tolist())) + tr_exp.tolist())
                           if rows[i]["cv_id"] not in te2_cvs])
    fit, calA, calB = double_disjoint_inner(rows, train_part, random.Random(SEED))
    cal_all = sorted(list(calA) + list(calB))
    print(f"calibration pairs: {len(cal_all)} (calA={len(calA)} calB={len(calB)})")

    novel_pairs, novel_map = [], {}
    n = 0
    for i in cal_all:
        p = pairs[i]
        jd = p["jd"]
        key = jd["id"]
        seed_hex = hashlib.md5(f"{key}|{p['cv']['id']}|p7novel".encode()).hexdigest()
        r = random.Random(seed_hex)
        new_text = paraphrase(jd["text"], r)
        if new_text == jd["text"]:
            # fallback: reverse the non-title prose order (still deterministic)
            lines = jd["text"].splitlines()
            title = [l for l in lines if l.strip().startswith("Job Title:")]
            rest = [l for l in lines if not l.strip().startswith("Job Title:")]
            r2 = random.Random(seed_hex + "b")
            bullets = [l for l in rest if l.strip().startswith(("- ", "* "))]
            prose = [l for l in rest if not l.strip().startswith(("- ", "* "))]
            prose.reverse()
            if bullets:
                k = r2.randrange(1, max(2, len(bullets)))
                bullets = bullets[k:] + bullets[:k]
            new_text = "\n".join(title + prose + bullets)
        if new_text == jd["text"]:
            # no paraphrasable structure (e.g. single line) — no novelty value
            continue
        novel_id = f"{key}-nov{n}"
        novel_jd = {"id": novel_id, "title": jd.get("title", ""), "text": new_text,
                    "track": jd.get("track")}
        novel_pairs.append({"cv": p["cv"], "jd": novel_jd, "label": p["label"],
                            "provenance": f"{p.get('provenance', '')}|novelty",
                            "cv_category": p.get("cv_category"), "jd_track": p.get("jd_track"),
                            "source_row": int(i)})
        novel_map[novel_id] = int(i)
        n += 1

    json.dump(novel_pairs, open(OUT_PAIRS, "w", encoding="utf-8"), ensure_ascii=False)
    json.dump(novel_map, open(OUT_MAP, "w", encoding="utf-8"), indent=1)
    # sanity: every novel pair's paraphrase actually differs from the source
    diffs = sum(1 for np_ in novel_pairs if np_["jd"]["text"] != pairs[np_["source_row"]]["jd"]["text"])
    print(f"novelty pairs: {len(novel_pairs)} (unique JDs), text differs in {diffs}")
    assert diffs == len(novel_pairs), "paraphrase produced identical text — abort"
    print("->", OUT_PAIRS)


if __name__ == "__main__":
    main()
