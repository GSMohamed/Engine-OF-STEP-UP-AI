// P4 — SFD step 1: per-skill recency extraction for every pair's CV.
//
// For each skill the PRODUCTION extractor finds in the CV text, locate the
// LAST year it is mentioned near. Years come from explicit 4-digit years and
// from "2019 - 2021" style ranges (the same evidence estimateYears uses).
// Proximity rule (documented): the skill's mention position is a token span;
// a year within ±YEARS_WINDOW tokens belongs to that mention. All mentions
// are scanned; the freshest wins. Skills without any nearby year get
// years_since_mention = null (the honest "unknown" — features degrade
// gracefully via the has_dates flag).
//
// Output: data/processed/p4_skill_recency.jsonl
//   {cv_id, jd_id, label, skills: [{label, last_year, n_mentions}]}
import fs from 'node:fs';
import { SkillOntology } from './skill-ontology';

const PAIRS = "pairs_expansion.json";
const OUT = "/home/z/my-project/data/processed/p6_skill_recency.jsonl";
const YEARS_WINDOW = 12;          // tokens around a skill mention to bind a year

function normalizeTerm(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function findMentions(text: string, alias: string): number[] {
  // token-level positions (in normalized token space) where the alias starts
  const toks = normalizeTerm(text).split(' ').filter(Boolean);
  const needle = normalizeTerm(alias).split(' ');
  const n = needle.length;
  const at: number[] = [];
  for (let i = 0; i + n <= toks.length; i++) {
    let ok = true;
    for (let j = 0; j < n; j++) if (toks[i + j] !== needle[j]) { ok = false; break; }
    if (ok) at.push(i);
  }
  return at;
}

function yearsInTokenSpace(text: string): Map<number, number> {
  // token index -> year (explicit 4-digit years only; ranges share both)
  const toks = normalizeTerm(text).split(' ').filter(Boolean);
  const at = new Map<number, number>();
  for (let i = 0; i < toks.length; i++) {
    const m = toks[i].match(/^(19|20)\d{2}$/);
    if (m) {
      const y = Number(toks[i]);
      if (1950 <= y && y <= 2035) at.set(i, y);
    }
  }
  return at;
}

async function main() {
  const onto = new SkillOntology(JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')));
  const pairs = JSON.parse(fs.readFileSync(PAIRS, 'utf8')) as any[];
  const out = fs.createWriteStream(OUT);
  const nowYear = new Date().getFullYear();
  let nRows = 0, nWithYear = 0;
  const seen = new Set<string>();      // de-dup identical CV texts
  for (const p of pairs) {
    const cv = p.cv;
    if (seen.has(cv.id)) continue;     // one row per CV is enough for recency
    seen.add(cv.id);
    const { direct } = onto.extract(cv.text);
    if (direct.size === 0) continue;
    const yearAt = yearsInTokenSpace(cv.text);
    const hasYears = yearAt.size > 0;
    const toks = normalizeTerm(cv.text).split(' ').filter(Boolean);
    const skills: any[] = [];
    for (const nodeId of direct.keys()) {
      const label = onto.label(nodeId);
      // find the alias actually present (first alias that hits)
      let positions: number[] = [];
      // use the label itself as the alias source (aliases are normalized
      // the same way in the snapshot)
      positions = findMentions(cv.text, label);
      if (!positions.length) continue;
      let lastYear: number | null = null;
      for (const pos of positions) {
        for (let d = -YEARS_WINDOW; d <= YEARS_WINDOW; d++) {
          const y = yearAt.get(pos + d);
          if (y !== undefined) {
            if (lastYear === null || y > lastYear) lastYear = y;
          }
        }
      }
      skills.push({ label, last_year: lastYear, n_mentions: positions.length });
      if (lastYear !== null) nWithYear++;
    }
    out.write(JSON.stringify({
      cv_id: cv.id, jd_id: p.jd.id, label: p.label, provenance: p.provenance,
      has_dates: hasYears, skills,
    }) + '\n');
    nRows++;
  }
  out.end();
  console.log(`CVs: ${nRows}, skills with a bound year: ${nWithYear}`);
}

main().catch(e => { console.error(e); process.exit(1); });
