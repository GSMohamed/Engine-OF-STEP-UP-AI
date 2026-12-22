// =====================================================================
// p7-route-features.ts — the P7 routing feature layer (production mirror).
//
// Computes the 4 deterministic routing features over the 49-track
// TF-IDF profiles (engine/p7-route-profiles.json, built by
// system/p7/build_features_v5.py from train-POS pairs + roadmap CVs only —
// leak-free, no labels at inference). This is the EXACT mirror of the
// Python router (build_features_v5.py / finish_features_novelty.py):
//   route_norm   — score of the JD's track / CV's best track score
//   route_rank   — rank (1..n) of the JD's track in the CV's routing
//   route_cos    — cosine of the CV's routing vector and the JD's
//   route_jdconf — JD self-routing margin: top / second-best
//
// JD track resolution (v8 fix for the live-test routing failures):
//   1. explicit header (Job Title: / Position Title: / Role: / Job Role:)
//      with decoration stripping — the raw header line almost never equals
//      an official track verbatim ("Data Analyst (Remote — Immediate Start)",
//      "Junior Data Scientist — Predictive Analytics");
//   2. token-subset containment ("Business Intelligence Developer" ⊂
//      "Business Intelligence (BI) Developer") when unambiguous;
//   3. JD self-routing argmax (works for real-world JDs with no header).
// The SAME ladder runs in the Python training pipeline, so parity holds.
// Pure deterministic text statistics — nothing is extracted, nothing is
// invented: the zero-hallucination contract is untouched.
// =====================================================================
import fs from 'node:fs';

export interface RouteProfiles {
  version: string;
  tracks: string[];
  config: Record<string, unknown>;
  profiles: Record<string, Record<string, number>>;
}

const WORD = /[a-z0-9\u0600-\u06FF]+/g;
const HDR_RE = /(?:job\s*title|position\s*title|^role|job\s*role)\s*[:\-]\s*([^\n]{3,80})/im;
const SENIOR_WORDS = new Set(['junior', 'senior', 'sr', 'jr', 'lead', 'principal', 'staff', 'associate', 'entry', 'level']);
const STOP = new Set(['the', 'a', 'of', 'and', 'in', 'i']);

export function toks(t: string): string[] {
  const out: string[] = [];
  for (const m of t.toLowerCase().matchAll(WORD)) if (m[0].length > 1) out.push(m[0]);
  return out;
}

/** Content tokens of a title (lowercased, punctuation/parentheticals/seniority dropped). */
function titleTokenSet(t: string): Set<string> {
  const bare = t.toLowerCase().replace(/\s*[\(\[\-–—].*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  return new Set(bare.split(/\s+/).filter(w => w && !STOP.has(w) && !SENIOR_WORDS.has(w)));
}

export class RouteRouter {
  private tracks: string[];
  private profiles: Record<string, Map<string, number>>;
  private trackTokSets: Map<string, Set<string>> = new Map();
  readonly nTracks: number;

  constructor(payload: RouteProfiles) {
    this.tracks = payload.tracks;
    this.profiles = {};
    for (const t of this.tracks) {
      this.profiles[t] = new Map(Object.entries(payload.profiles[t] ?? {}));
      this.trackTokSets.set(t, titleTokenSet(t));
    }
    this.nTracks = this.tracks.length;
  }

  static load(path = 'p7-route-profiles.json'): RouteRouter {
    return new RouteRouter(JSON.parse(fs.readFileSync(path, 'utf8')) as RouteProfiles);
  }

  /** Production PTS scoring: TF-IDF profile overlap + JD-text boost (+0.15). */
  routeScores(text: string, jdTitle = '', jdText = ''): Map<string, number> {
    const cv = new Map<string, number>();
    for (const w of toks(text)) cv.set(w, (cv.get(w) ?? 0) + 1);
    const jdt = new Set<string>([...toks(jdTitle), ...toks(jdText.slice(0, 400))]);
    const out = new Map<string, number>();
    for (const [t, prof] of Object.entries(this.profiles) as [string, Map<string, number>][]) {
      let s = 0.0;
      for (const [w, x] of prof) {
        const c = cv.get(w);
        if (c) s += x * (1.0 + 0.1 * Math.min(1.0, Math.log1p(c)));
      }
      // v8 fix: the boost used to test `jdt.has(t)` — tokenized JD text against
      // the FULL track name ('Data Analyst') — which can never match. Compare
      // in the same token space instead.
      if (this.trackTokSets.get(t) && [...this.trackTokSets.get(t)!].every(w => jdt.has(w))) s += 0.15;
      out.set(t, s);
    }
    return out;
  }

  /**
   * Title -> official track resolution ladder (v8 fix; the frozen protocol):
   *   1. header candidates (Job Title:/Position Title:/Role:/Job Role:, the
   *      jdTitle argument, or a short colon-free first line),
   *      decorations stripped, matched EXACTLY on content tokens;
   *   2. unambiguous token-SUBSET containment either way;
   *   3. null (caller falls back to self-routing argmax).
   * `firstLine` default ON mirrors the Python pipeline; serving passes the
   * site's job title through jdTitle, which takes precedence over it.
   */
  resolveTitleTrack(jdText: string, jdTitle = '', useFirstLine = true): string | null {
    const cands: string[] = [];
    const m = jdText.match(HDR_RE);
    if (m) cands.push(m[1].trim());
    if (jdTitle.trim()) cands.push(jdTitle.trim());
    if (useFirstLine) {
      const first = jdText.split(/\r?\n/)[0]?.trim() ?? '';
      // a plausible title line: short, no colon (else it's a header/label), no trailing period
      if (first && first.length <= 80 && !first.includes(':') && !/[.!?]$/.test(first)) cands.push(first);
    }
    for (const c of cands) {
      const ct = this.trackTokSets.get(this.tracks[0]) !== undefined ? titleTokenSet(c) : titleTokenSet(c);
      if (!ct.size) continue;
      for (const name of this.tracks) {
        const nt = this.trackTokSets.get(name)!;
        if (nt.size === ct.size && [...ct].every(w => nt.has(w))) return name;
      }
      const sub = this.tracks.filter(name => {
        const nt = this.trackTokSets.get(name)!;
        const aSub = [...ct].every(w => nt.has(w)) && nt.size > ct.size;
        const bSub = [...nt].every(w => ct.has(w)) && ct.size > nt.size;
        return aSub || bSub;
      });
      if (sub.length === 1) return sub[0];
    }
    return null;
  }

  /** The pair's JD track: title ladder when it resolves, else self-routing argmax. */
  jdTrackOf(jdText: string, jdTitle = ''): string | null {
    const byTitle = this.resolveTitleTrack(jdText, jdTitle);
    if (byTitle) return byTitle;
    const sc = this.routeScores(jdText, jdTitle, jdText);
    let best: string | null = null; let bestV = -Infinity;
    for (const [t, v] of sc) {
      if (best === null || v > bestV + 1e-12 || (Math.abs(v - bestV) <= 1e-12 && t < best)) {
        best = t; bestV = v;
      }
    }
    return best;
  }

  /** Family map for family-aware routing (track -> conformal family). */
  setFamilyMap(familyOfTrack: Record<string, string>): void {
    this.familyOfTrack = familyOfTrack ?? {};
  }
  private familyOfTrack: Record<string, string> = {};

  /**
   * Best CV-supported track WITHIN the JD track's family (P8 fix).
   *
   * Real-world JDs sometimes carry a header naming a different track than
   * the one their requirements describe (e.g. a 'Machine Learning Engineer'
   * header whose body asks for LangChain/RAG). Exact-name routing then
   * punishes a perfectly matching candidate. Family-level routing measures
   * support for the JD's track FAMILY — the same unit the conformal layer
   * calibrates over — which is robust to title-vs-body naming drift.
   * With no family map set, behavior is unchanged (exact semantics).
   */
  familyBestTrack(cvText: string, jdTrack: string): string {
    const fam = this.familyOfTrack[jdTrack];
    if (!fam) return jdTrack;
    const scores = this.routeScores(cvText);
    let best: string = jdTrack; let bestV = -Infinity;
    for (const [t, v] of scores) {
      if (this.familyOfTrack[t] !== fam) continue;
      if (v > bestV + 1e-12) { best = t; bestV = v; }
    }
    return best;
  }

  /** The 4 routing features for a (CV, JD) pair.
   *  Track resolution uses the v8 title ladder (header decorations, subset
   *  containment, first line) with a family-level fallback for the
   *  route_norm/rank measurements: when the JD's resolved track has zero
   *  CV support but its FAMILY has a best track that does, the norm/rank
   *  are measured on the family-best track — the unit the conformal layer
   *  calibrates over. A candidate with req_cov=1.0 inside the same family
   *  can no longer be crushed to route_norm≈0 by a title-vs-body naming
   *  drift alone. The Python training pipeline mirrors this exactly. */
  routeFeatures(cvText: string, jdTitle: string, jdText: string): {
    route_norm: number; route_rank: number; route_cos: number; route_jdconf: number;
  } {
    const scores = this.routeScores(cvText, jdTitle, jdText);
    const jself = this.routeScores(jdText, jdTitle, jdText);
    let tJd = this.resolveTitleTrack(jdText, jdTitle);
    if (tJd === null) {
      let best: string | null = null; let bestV = -Infinity;
      for (const [t, v] of jself) {
        if (best === null || v > bestV + 1e-12 || (Math.abs(v - bestV) <= 1e-12 && t < best)) { best = t; bestV = v; }
      }
      tJd = best;
    }
    // family fallback when the resolved track has no CV signal at all
    if (tJd !== null && (scores.get(tJd) ?? 0) <= 0) {
      const famBest = this.familyBestTrack(cvText, tJd);
      if (famBest !== tJd && (scores.get(famBest) ?? 0) > 0) tJd = famBest;
    }

    let rn = 0.0, rr = this.nTracks;
    if (tJd !== null && scores.has(tJd)) {
      const st = scores.get(tJd)!;
      const mx = Math.max(...scores.values()) || 1.0;
      rn = mx > 0 ? st / mx : 0.0;
      rr = 1;
      for (const v of scores.values()) if (v > st) rr += 1;
    }
    let num = 0.0, a2 = 0.0, b2 = 0.0;
    for (const v of scores.values()) a2 += v * v;
    for (const v of jself.values()) b2 += v * v;
    for (const [t, v] of scores) { const j = jself.get(t); if (j) num += v * j; }
    a2 = a2 || 1.0; b2 = b2 || 1.0;
    const rcos = num / Math.sqrt(a2 * b2);

    const sorted = [...jself.values()].sort((a, b) => b - a);
    let rconf = 0.0;
    if (sorted.length > 1 && sorted[1] > 0) rconf = sorted[0] / sorted[1];
    else if (sorted.length >= 1 && sorted[0] > 0) rconf = 1.0;

    return { route_norm: rn, route_rank: rr, route_cos: rcos, route_jdconf: rconf };
  }
}
