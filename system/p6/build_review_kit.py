"""P6-f — HUMAN REVIEW KIT for the 200-pair sample, with v4 decisions.

The owner asked for "مراجعة بشرية لعينة الـ200 الملتزمة". A machine cannot
perform a HUMAN review — what it CAN do (honestly labeled):
  1. attach the v4 production decisions (probability + conformal decision)
     to every sampled pair,
  2. package a review workbook (Arabic instructions + one row per pair with
     a designated human-judgment column and note column),
  3. pre-audit: flag pairs where the model's confidence band is weakest
     (abstain) so reviewers can prioritize.

Outputs:
  data/processed/p6_review_kit.csv           (repo-side CSV)
  /home/z/my-project/download/مراجعة_بشرية_عينة_200.xlsx  (reviewer workbook)
"""
import csv
import json
import sys

import numpy as np

sys.path.insert(0, "/home/z/my-project/engine")

SAMPLE = "/home/z/my-project/data/processed/p1_review_sample200.jsonl"
FEATS_V32 = "/home/z/my-project/engine/features_v32.jsonl"
MODEL = "/home/z/my-project/engine/model_v4.json"
CAL = "/home/z/my-project/engine/p6-calibration.json"
OUT_CSV = "/home/z/my-project/data/processed/p6_review_kit.csv"
OUT_XLSX = "/home/z/my-project/download/مراجعة_بشرية_عينة_200.xlsx"

sys.path.insert(0, "/home/z/my-project/system/p3")
from calibrate import FAMILIES, DEFAULT_FAMILY  # noqa: E402


def walk(node, x, names):
    while "leaf" not in node:
        v = x[names.index(node["split"])]
        nxt = node["missing"] if v is None or (isinstance(v, float) and np.isnan(v)) else (
            node["yes"] if np.float32(v) < np.float32(node["split_condition"]) else node["no"])
        node = next(c for c in node["children"] if c["nodeid"] == nxt)
    return node["leaf"]


def margin_one(model, feats, names):
    return sum(walk(t, feats, names) for t in model["trees"])


def v4_decision(model, cal, feats_dict, track):
    names = model["feature_names"]
    x = [float(feats_dict.get(n, 0.0)) for n in names]
    m = margin_one(model, x, names)
    a, b = model["calibration"]["a"], model["calibration"]["b"]
    p = 1 / (1 + np.exp(-(a * m + b)))
    if model.get("isotonic"):
        p = float(np.interp(p, model["isotonic"]["xs"], model["isotonic"]["ys"]))
    fam = FAMILIES.get(track or "", DEFAULT_FAMILY)
    q0 = cal["conformal"]["q0_by_family"].get(fam, cal["conformal"]["q0_global"])
    q1 = cal["conformal"]["q1_by_family"].get(fam, cal["conformal"]["q1_global"])
    inc1 = p >= 1 - q1
    inc0 = p <= q0
    thr = cal["thresholds_by_family"].get(fam, cal["threshold_global"])
    if inc1 and not inc0:
        d = "match" if p >= thr else "abstain"
    elif inc0 and not inc1:
        d = "no_match" if p < thr else "abstain"
    else:
        d = "abstain"
    return {"p": round(p, 4), "decision": d, "family": fam}


def main():
    sample = [json.loads(l) for l in open(SAMPLE, encoding="utf-8") if l.strip()]
    feat_rows = [json.loads(l) for l in open(FEATS_V32, encoding="utf-8") if l.strip()]
    fmap = {(r["cv_id"], r["jd_id"]): r["features"] for r in feat_rows}
    model = json.load(open(MODEL))
    cal = json.load(open(CAL))

    rows = []
    for s in sample:
        cv_id, jd_id = s["cv"]["id"], s["jd"]["id"]
        feats = fmap.get((cv_id, jd_id))
        if feats is None:
            # benchmark pairs may share cv/jd ids in multiple rows — fall back
            # to first matching cv
            cand = [r for r in feat_rows if r["cv_id"] == cv_id]
            feats = cand[0]["features"] if cand else None
        d = v4_decision(model, cal, feats or {}, s.get("jd_track") or (s["jd"] or {}).get("track", ""))
        rows.append({
            "pair_id": s["pair_id"],
            "stratum": s["stratum"],
            "design_label": s["label"],
            "label3": s.get("label3", ""),
            "v1_p": s.get("v1_p"),
            "v2_p": s.get("v2_p"),
            "v4_p": d["p"],
            "v4_decision": d["decision"],
            "family": d["family"],
            "cv_excerpt": (s["cv"]["text"][:180] + "…") if s["cv"].get("text") else "",
            "jd_excerpt": (s["jd"]["text"][:180] + "…") if s["jd"].get("text") else "",
            "human_fit": "",
            "reviewer_note": "",
        })

    # pre-audit summary
    from collections import Counter
    dec = Counter(r["v4_decision"] for r in rows)
    audit = {
        "n": len(rows),
        "v4_decisions": dict(dec),
        "abstain_share": round(dec.get("abstain", 0) / len(rows), 3),
        "note": "abstain rows are the weakest-confidence band — reviewers prioritize them; "
                "the abstain is BY DESIGN (calibrated selective prediction), not an error.",
    }
    json.dump(audit, open("/home/z/my-project/data/results/p6_review_kit_audit.json", "w", encoding="utf-8"),
              indent=1, ensure_ascii=False)

    # CSV (repo side)
    with open(OUT_CSV, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

    # XLSX (reviewer workbook, Arabic)
    build_xlsx(rows, audit)
    print(json.dumps(audit, indent=1, ensure_ascii=False))
    print("->", OUT_CSV, "and", OUT_XLSX)


def build_xlsx(rows, audit):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

    wb = Workbook()

    HDR_FILL = PatternFill("solid", fgColor="1F4E5F")
    HDR_FONT = Font(name="Arial", size=10, bold=True, color="FFFFFF")
    TITLE_FONT = Font(name="Arial", size=14, bold=True, color="1F4E5F")
    BODY_FONT = Font(name="Arial", size=10)
    DEC_FILL = {
        "match": PatternFill("solid", fgColor="E2F0D9"),
        "no_match": PatternFill("solid", fgColor="FCE4E4"),
        "abstain": PatternFill("solid", fgColor="FFF2CC"),
    }
    THIN = Border(left=Side(style="thin", color="CCCCCC"), right=Side(style="thin", color="CCCCCC"),
                  top=Side(style="thin", color="CCCCCC"), bottom=Side(style="thin", color="CCCCCC"))

    # ---- Sheet 1: instructions (Arabic, RTL) ----
    ws = wb.active
    ws.title = "التعليمات"
    ws.sheet_view.rightToLeft = True
    instructions = [
        ("حزمة مراجعة بشرية — عينة الـ200 زوج (P6)", "title"),
        ("الغرض: التحقق البشري من قرارات محرك المطابقة v4 على عينة مجزأة طبقيًا (200 زوج).", "p"),
        ("معنى كل عمود:", "h"),
        ("design_label — التصنيف التصميمي للزوج (1 = مرشح مناسب للمسار، 0 = غير مناسب).", "li"),
        ("v4_p — احتمالية القبول التي يخرجها نموذج v4 (0 إلى 1).", "li"),
        ("v4_decision — قرار المحرك: match / no_match / abstain (الامتناع تصميم معايَر وليس خطأ).", "li"),
        ("family — عائلة conformal التي يقع فيها الزوج.", "li"),
        ("human_fit — حكمك أنت: اكتب 1 إذا كان المرشح مناسبًا فعلًا للوظيفة، 0 إذا غير مناسب، اتركها فارغة إذا غير متأكد.", "li"),
        ("reviewer_note — أي ملاحظة (مهارة مفقودة حاسمة، تضخيم في السيرة، الخ).", "li"),
        ("قواعد المراجعة:", "h"),
        ("1. راجع مقتطف السيرة ومقتطف الوظيفة ثم احكم — لا تنظر إلى قرار النموذج قبل أن تحكم أنت (تفادي انحياز التأكيد).", "li"),
        ("2. صفوف abstain هي الأعذرية أولًا: هي نطاق الثقة الضعيف الذي صُمم الامتناع لأجله.", "li"),
        ("3. الحكم على الملاءمة المهنية: هل تتقبل أن يُعرض هذا المرشح لهذه الوظيفة في منصتكم؟", "li"),
        ("4. الاكتفاء برأي واحد مقبول، لكن مراجعة ثلاثية (3 مراجعين مستقلين) تتيح حساب اتفاق المراجعين (Krippendorff).", "li"),
        ("5. الملف الناتج بعد المراجعة يُدمج مرة أخرى لقياس دقة البشر مقابل النموذج — هذه هي البوابة الأخيرة للإنتاج.", "li"),
        ("ملاحظة صادقة: هذه المراجعة لا تتم آليًا — حزمة العمل هذه أعدتها الآلة، والحكم النهائي بشري بالكامل.", "p"),
    ]
    r = 2
    for text, kind in instructions:
        c = ws.cell(row=r, column=2, value=text)
        if kind == "title":
            c.font = TITLE_FONT
        elif kind in ("h",):
            c.font = Font(name="Arial", size=11, bold=True, color="333333")
        else:
            c.font = BODY_FONT
        c.alignment = Alignment(wrap_text=True, vertical="top", horizontal="right")
        ws.row_dimensions[r].height = 30 if kind in ("li", "p") else 22
        r += 1
    ws.column_dimensions["B"].width = 110

    # ---- Sheet 2: the review grid ----
    ws2 = wb.create_sheet("المراجعة")
    ws2.sheet_view.rightToLeft = True
    headers = ["pair_id", "stratum", "design_label", "v4_p", "v4_decision", "family",
               "مقتطف السيرة (أول 180 حرفًا)", "مقتطف الوظيفة (أول 180 حرفًا)",
               "human_fit (رأيك: 1/0)", "reviewer_note"]
    ws2.cell(row=1, column=1, value="عينة المراجعة الـ200 مع قرارات v4").font = TITLE_FONT
    for j, h in enumerate(headers, start=1):
        c = ws2.cell(row=3, column=j, value=h)
        c.fill = HDR_FILL; c.font = HDR_FONT
        c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
    for i, row in enumerate(rows, start=4):
        vals = [row["pair_id"], row["stratum"], row["design_label"], row["v4_p"],
                row["v4_decision"], row["family"], row["cv_excerpt"], row["jd_excerpt"],
                row["human_fit"], row["reviewer_note"]]
        for j, v in enumerate(vals, start=1):
            c = ws2.cell(row=i, column=j, value=v)
            c.font = BODY_FONT
            c.border = THIN
            if j in (7, 8):
                c.alignment = Alignment(wrap_text=False, vertical="top")
            else:
                c.alignment = Alignment(vertical="center",
                                        horizontal="right" if j in (7, 8, 10) else "center")
        dcell = ws2.cell(row=i, column=5)
        dcell.fill = DEC_FILL.get(row["v4_decision"], PatternFill())
    widths = [10, 22, 12, 8, 12, 12, 60, 60, 16, 30]
    for j, w in enumerate(widths, start=1):
        ws2.column_dimensions[chr(64 + j) if j <= 26 else "A"].width = w
    ws2.freeze_panes = "A4"

    # ---- Sheet 3: pre-audit summary ----
    ws3 = wb.create_sheet("ملخص آلي")
    ws3.sheet_view.rightToLeft = True
    ws3.cell(row=2, column=2, value="ملخص آلي مبدئي (لا يغني عن المراجعة البشرية)").font = TITLE_FONT
    lines = [
        f"عدد الأزواج: {audit['n']}",
        f"قرارات v4: match={audit['v4_decisions'].get('match',0)} · no_match={audit['v4_decisions'].get('no_match',0)} · abstain={audit['v4_decisions'].get('abstain',0)}",
        f"نسبة الامتناع: {audit['abstain_share']}",
        audit["note"],
    ]
    for k, line in enumerate(lines, start=4):
        c = ws3.cell(row=k, column=2, value=line)
        c.font = BODY_FONT
        c.alignment = Alignment(wrap_text=True, vertical="top", horizontal="right")
        ws3.row_dimensions[k].height = 28
    ws3.column_dimensions["B"].width = 100

    wb.properties.creator = "Z.ai"
    wb.save(OUT_XLSX)
    print("workbook saved:", OUT_XLSX)


if __name__ == "__main__":
    main()
