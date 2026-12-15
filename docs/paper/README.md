# Research Paper — Submission Package

**Manuscript:** *An Anchored, Abstaining, Freshness-Aware Local Matching Engine for Technology-Domain Resumes and Job Descriptions* — Mohamed Shaban, Step Up AI (Research), December 2026.

Preprint v1.0: 12 pages (cover + 11 body), ~5,400 words, 4 tables, 1 architecture figure, 4 numbered equations, 23 verified references, natbib numeric style.

## Contents

| File | Role |
|---|---|
| `paper.tex` | Complete single-file LaTeX source (flattened, self-contained; compiles with Tectonic ≥ 2 passes) |
| `refs.bib` | Bibliography — every entry verified against the source PDF (title, authors, venue, year) or an established methods paper |
| `cover.html` | Cover page source (arXiv-style dark template, rendered via Playwright and merged as page 0) |

## Build

```bash
# body
tectonic paper.tex    # or: python3 pdf.py convert.latex paper.tex --runs 2
# cover (Playwright → vector PDF), then merge as page 0 with pypdf
node html2poster.js cover.html --output cover.pdf --width 794px
python3 - <<'EOF'
from pypdf import PdfReader, PdfWriter
w = PdfWriter()
for p in PdfReader('cover.pdf').pages: w.add_page(p)
for p in PdfReader('paper.pdf').pages: w.add_page(p)
with open('final.pdf','wb') as f: w.write(f)
EOF
```

## Provenance of every number

All reported figures are measured outputs of committed scripts in `system/p0` … `system/p5` on the frozen double-disjoint test partition (seed 42) — see `docs/P5_REPORT.md` and `docs/P5_PAPER_DRAFT.md`. The deployment-validation numbers in §5.6 come from the live HTTP smoke suite run against `model-engine/cv-analyzer-engine-v2/serve-p5.ts` (parity 0.00e+0, 20/20 set parity, 0.71 ms avg over HTTP, 9/9 checks).

## Suggested submission targets (WoS / Scopus)

Applied-AI and information-systems Q1 journals are the natural fit, e.g. *Expert Systems With Applications*, *Knowledge-Based Systems*, *Information Processing & Management*. The manuscript is a preprint; the owner decides venue and submission.
