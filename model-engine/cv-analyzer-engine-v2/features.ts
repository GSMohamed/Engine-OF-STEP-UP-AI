// =====================================================================
// features.ts — CV x JD -> numeric features for XGBoost.
// The SAME function runs offline (evaluate-and-features.ts) and online
// (decision.ts). Never duplicate this logic: train/serve skew is the #1
// reason a good offline model fails in production.
// =====================================================================
import { SkillOntology, normalizeTerm, type Requirement } from './skill-ontology';
import type { SemanticMatcher } from './semantic-matcher';

export interface CvInput { id: string; text: string; title?: string; years?: number }
export interface JdInput { id: string; title: string; text: string; required?: string[]; preferred?: string[]; minYears?: number }

export const FEATURE_NAMES = [
  'req_cov', 'req_direct_cov', 'req_count', 'req_missing_count', 'pref_cov', 'pref_count',
  'sem_missing_mean', 'sem_missing_max', 'sem_frac_above',
  'title_sim', 'seniority_gap',
  'years_cv', 'years_req', 'years_gap', 'years_known',
  'cv_skill_count', 'cv_tech_ratio', 'unverified_ratio', 'listed_count',
] as const;
export type Features = Record<(typeof FEATURE_NAMES)[number], number>;

export interface Explain {
  covered: { label: string; credit: number; via: string }[];
  missing: string[];
  semanticEvidence: { skill: string; sim: number; segment: string }[];
  unknownTerms: string[];          // feed the unknown_terms review queue
  jdRequiredFound: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ---------- JD side ----------
function splitJd(text: string): [string, string] {
  const i = text.search(/nice to have|preferred|bonus|good to have|is a plus|مفضل|ميزة إضافية/i);
  return i > 0 ? [text.slice(0, i), text.slice(i)] : [text, ''];
}
function skillIds(ont: SkillOntology, items: string[] | undefined, fallbackText: string): number[] {
  const ids = new Set<number>();
  for (const s of items ?? [fallbackText]) for (const id of ont.extract(s).direct.keys()) if (ont.kindOf(id) !== 'category') ids.add(id);
  return [...ids];
}
const jdYears = (t: string): number => {
  const m = t.match(/(\d{1,2})\s*\+?\s*(?:years|yrs|سنوات|سنة|سنين)/i);
  return m ? Number(m[1]) : 0;
};

// ---------- CV side ----------
const EDU_LINE = /university|college|bachelor|master|b\.?sc|m\.?sc|faculty|school|جامعة|كلية|بكالوريوس/i;
const RANGE = /\b((?:19|20)\d{2})\s*(?:-|–|—|to|until|till|إلى|الى)\s*((?:19|20)\d{2}|present|current|now|ongoing|حتى الآن|الآن|الان)/gi;
// month-anchored ranges: "Jan 2024 - Mar 2025", "March 2024 – Present"
const RANGE_MONTH = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+((?:19|20)\d{2})\s*(?:-|–|—|to|until|till|إلى|الى)\s*(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?((?:19|20)\d{2}|present|current|now|ongoing|حتى الآن|الآن|الان)/gi;
// single years mentioned inside an EXPERIENCE-type section (v8 fix): a CV that
// lists training/internship entries by year ("ITI 2024", "Digital Egypt 2026")
// carries real, dated experience even without a from-to range.
const SINGLE_YEAR = /\b((?:19|20)\d{2})\b/g;

const SECTION_HEAD = /^\s*(?:EXPERIENCE|EXPERIENCE\s*&\s*TRAINING|WORK\s+EXPERIENCE|PROFESSIONAL\s+EXPERIENCE|INTERNSHIPS?|TRAININGS?|EMPLOYMENT|PRACTICAL\s+EXPERIENCE|الخبرات?|الخبرة\s*العملية|التدريب(?:ات)?)\b/i;
const SECTION_END = /^(experience|work experience|professional experience|education|education details|company details|achievements|tasks|projects|certifications?|summary|profile|languages|الخبرات|الخبرة العملية|التعليم|المشاريع|الشهادات|اللغات|ملخص مهني)\b/i;

/** Union of year ranges (overlaps counted once). Education lines are skipped.
 * v8: also counts month-anchored ranges and single-year experience entries
 * (merged by the same interval-union, so a year already inside a range adds 0). */
export function estimateYears(text: string, nowYear = new Date().getFullYear()): { years: number; known: boolean } {
  const iv: [number, number][] = [];
  const lines = text.split(/\r?\n/);
  let expActive = false;
  for (const line of lines) {
    if (SECTION_HEAD.test(line)) expActive = true;
    else if (SECTION_END.test(line.trim())) expActive = false;
    if (EDU_LINE.test(line)) continue;
    for (const m of line.matchAll(RANGE)) {
      const s = Number(m[1]);
      const e = /^\d/.test(m[2]) ? Number(m[2]) : nowYear;
      if (s <= e && e <= nowYear + 1 && e - s <= 45) iv.push([s, e]);
    }
    RANGE_MONTH.lastIndex = 0;
    for (const m of line.matchAll(RANGE_MONTH)) {
      const s = Number(m[2]);
      const e = /^\d/.test(m[4]) ? Number(m[4]) : nowYear;
      if (s <= e && e <= nowYear + 1 && e - s <= 45) iv.push([s, e]);
    }
    // single years inside experience sections -> point-in-time activity markers.
    // A lone year is NOT a 0-year gap: it evidences work IN that year. Two
    // markers 2+ years apart evidence a professional SPAN (report case 4:
    // "ITI 2024" + "Digital Egypt 2026" = at least ~2y of dated activity).
    if (expActive && !EDU_LINE.test(line)) {
      for (const m of line.matchAll(SINGLE_YEAR)) {
        const y = Number(m[1]);
        if (y <= nowYear + 1) iv.push([y, y]);
      }
    }
  }
  if (iv.length) {
    iv.sort((a, b) => a[0] - b[0]);
    // widen each single-year marker to a [y, y+1) activity year so the union
    // counts time, then merge (classic ranges already span their full width)
    let total = 0, [cs, ce] = [iv[0][0], iv[0][0] === iv[0][1] ? iv[0][0] + 1 : iv[0][1]];
    for (const [s, e] of iv.slice(1)) {
      const ee = s === e ? s + 1 : e;                       // marker -> 1y
      if (s <= ce) ce = Math.max(ce, ee);
      else { total += ce - cs; cs = s; ce = ee; }
    }
    return { years: total + (ce - cs), known: true };
  }
  const m = text.match(/(\d{1,2})\s*\+?\s*(?:years|yrs|سنوات|سنة|سنين)/i);       // stated claim, weaker evidence
  return m ? { years: Number(m[1]), known: true } : { years: 0, known: false };
}

/** Terms the candidate LISTS in a skills section (used for the unverified ratio). English + Arabic headers (P2).
 * v8: headers may be COMPOSITE ("CORE & TECHNICAL SKILLS", "SKILLS & TOOLS",
 * "TECHNICAL & SOFT SKILLS") and may mix '&' with '_'; the list continues
 * over Category: skill, skill lines under the header, not just comma runs. */
export function listedTerms(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const head = /^\s*(?:technical\s*(?:&|and)?\s*(core\s*)?skills?|core\s*(?:&|and)?\s*technical\s*skills?|core\s+skills|skills(?:\s*(?:&|and)\s*(?:tools|abilities|expertise)?)?|tech\s+stack|technologies|المهارات التقنية|المهارات|الخبرات التقنية)\s*[:\-–]?\s*(.*)$/i;
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(head) || lines[i].match(AR_SKILLS_HEAD);
    if (!m) continue;
    const chunk = [m[2]];
    for (let j = i + 1; j < lines.length && j < i + 12; j++) {
      const l = lines[j].trim();
      if (!l || SECTION_END.test(l) || head.test(lines[j])) break;   // next header starts a new list
      chunk.push(l);
    }
    const rawString = chunk.join(',');
    // a real skills list has separators OR several "Category: skill, skill" lines;
    // a prose sentence (no separators) is not a list
    const seps = (rawString.match(/[,،|;]/g) ?? []).length;
    if (seps < 2) {
      const catLines = chunk.filter(c => /^[^,،]{0,30}:/.test(c.trim()) && c.includes(',')).length;
      if (catLines < 2) continue;
    }
    for (const piece of rawString.split(/[,،|;]+/)) {          // Arabic comma too
      // strip a leading "Category:" prefix before the term test (v8)
      // v9: balanced-paren cleanup — a list fragment may keep a trailing
      // ')' ("Power BI (DAX)" -> "Power BI", "Power Pivot)") or split
      // "Analysis: Cash Flow, IRR)" mid-paren; drop orphan ')' pieces and
      // strip the paren-group when it is not closed on the piece.
      let t = piece.replace(/^[\s\-*•]+/, '').replace(/^[^:]{1,28}:\s*/, '').trim();
      if (t.endsWith(')') && !t.includes('(')) continue;      // orphan closer: "IRR)"
      if (t.endsWith(')')) t = t.replace(/\s*\([^()]*\)\s*$/, '').trim();  // "Power BI (DAX)"
      if (!t) continue;
      const stopwords = /^(and|or|with|using|for|in|the|a|an|of|to|is|on|في|مع|و|على)$/i;
      const isJunk = /university|institute|college|school|company|maharashtra|جامعة|كلية/i.test(t);
      if (!isJunk && t.length >= 2 && t.length <= 40 && t.split(/\s+/).length <= 3 && !stopwords.test(t)) {
        out.push(t);
      }
    }
  }
  return out;
}

// ---------- titles ----------
const SYN: [RegExp, string][] = [[/full\s*-?\s*stack/g, 'fullstack'], [/\b(engineer|programmer|swe|coder)\b/g, 'developer'], [/\b(front\s*-?\s*end)\b/g, 'frontend'], [/\b(back\s*-?\s*end)\b/g, 'backend']];
const DROP = new Set(['senior', 'sr', 'junior', 'jr', 'lead', 'principal', 'staff', 'intern', 'trainee', 'and', 'of', 'the', 'a', 'in']);
function titleTokens(t: string): Set<string> {
  let s = normalizeTerm(t);
  for (const [re, to] of SYN) s = s.replace(re, to);
  return new Set(s.split(' ').filter(x => x && !DROP.has(x)));
}
function titleSim(a: string, b: string): number {
  const A = titleTokens(a), B = titleTokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0; for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}
const seniority = (t: string) => (/\b(intern|trainee|junior|jr)\b/i.test(t) ? 0 : /\b(senior|sr|lead|principal|staff|head|architect)\b/i.test(t) ? 2 : 1);
const ROLE_LINE = /(developer|engineer|analyst|scientist|devops|designer|architect|tester|\bqa\b|مهندس|مطور|محلل بيانات|مطور ويب)/i;
/** Arabic section header for a skills list (P2): المهارات التقنية: ... */
const AR_SKILLS_HEAD = /^\s*(المهارات التقنية|المهارات|مهاراتي|الخبرات التقنية)\s*[:\-–]?\s*(.*)$/;
const cvTitle = (cv: CvInput) => cv.title ?? cv.text.split(/\r?\n/).slice(0, 10).find(l => ROLE_LINE.test(l) && l.length < 80) ?? '';

// ---------- main ----------
export async function buildFeatures(
  cv: CvInput, jd: JdInput, ont: SkillOntology, matcher?: SemanticMatcher,
): Promise<{ features: Features; explain: Explain }> {
  // 1) skills on both sides (ontology: aliases + inheritance + sibling credit)
  const { direct } = ont.extract(cv.text);
  const expanded = ont.expand(direct);
  const [reqText, prefText] = splitJd(jd.text);
  const reqIds = skillIds(ont, jd.required, reqText);
  const prefIds = skillIds(ont, jd.preferred, prefText).filter(id => !reqIds.includes(id));
  const toReq = (ids: number[]): Requirement[] => ids.map(nodeId => ({ nodeId, weight: 1 }));
  const reqCov = ont.coverage(toReq(reqIds), direct, expanded);
  const prefCov = ont.coverage(toReq(prefIds), direct, expanded);

  // 2) semantic recall for what the text matcher missed
  const missing = reqCov.items.filter(i => i.credit < 0.5);
  const sem = matcher
    ? await matcher.scoreMissing(missing.map(m => ({ id: m.nodeId, label: m.label })), cv.text)
    : { meanMax: 0, maxMax: 0, fracAbove: 0, evidence: [] };

  // 3) experience (union of date ranges, not a naive sum) + seniority
  const yrs = cv.years != null ? { years: cv.years, known: true } : estimateYears(cv.text);
  const yReq = jd.minYears ?? jdYears(jd.text);

  // 4) CV quality: share of LISTED terms the ontology cannot resolve (unverified ratio)
  const listed = listedTerms(cv.text);
  const unknown = listed.filter(t => ont.extract(t).direct.size === 0);

  const cvSkills = [...direct.keys()].filter(id => ont.kindOf(id) !== 'category');
  const techCount = cvSkills.filter(id => ont.domainOf(id) === 'tech').length;
  const tt = cvTitle(cv);

  const features: Features = {
    req_cov: reqCov.score,
    req_direct_cov: reqIds.length ? reqCov.items.filter(i => i.via === 'direct').length / reqIds.length : 0,
    req_count: reqIds.length,
    req_missing_count: missing.length,
    // v10 fix: when the JD lists NO preferred skills (pref_count === 0) the
    // candidate must NOT be punished (old value 0.0 cost -0.19..-0.25 to every
    // pair with an unpreferring JD). v10 semantics: NaN ("no signal" — the
    // spec's first choice) so the +1 monotone constraint stays causally valid:
    // when no prefs are asked, the feature carries no information; xgboost
    // routes it to the learned missing branch. Identical in training
    // extraction and serving (GSM_V10_FINAL_RETRAIN_PLAN step 2.1).
    pref_cov: prefIds.length ? prefCov.score : NaN,
    pref_count: prefIds.length,
    sem_missing_mean: sem.meanMax,
    sem_missing_max: sem.maxMax,
    sem_frac_above: sem.fracAbove,
    title_sim: titleSim(tt, jd.title),
    seniority_gap: seniority(tt || cv.text.slice(0, 200)) - seniority(jd.title),
    years_cv: Math.min(yrs.years, 40),
    years_req: yReq,
    years_gap: clamp(yrs.years - yReq, -10, 10),
    years_known: yrs.known ? 1 : 0,
    cv_skill_count: cvSkills.length,
    cv_tech_ratio: cvSkills.length ? techCount / cvSkills.length : 0,
    unverified_ratio: listed.length ? unknown.length / listed.length : 0,
    listed_count: listed.length,
  };
  return {
    features,
    explain: {
      covered: reqCov.items.filter(i => i.credit >= 0.5).map(i => ({ label: i.label, credit: Number(i.credit.toFixed(2)), via: i.via })),
      missing: missing.map(m => m.label),
      semanticEvidence: sem.evidence,
      unknownTerms: unknown,
      jdRequiredFound: reqIds.length,
    },
  };
}
