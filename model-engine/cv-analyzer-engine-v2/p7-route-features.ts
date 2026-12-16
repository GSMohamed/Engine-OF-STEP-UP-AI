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
// JD track resolution: the explicit 'Job Title: <track>' header when
// present, else the JD self-routing argmax (works for real-world JDs).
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

export function toks(t: string): string[] {
  const out: string[] = [];
  for (const m of t.toLowerCase().matchAll(WORD)) if (m[0].length > 1) out.push(m[0]);
  return out;
}

export class RouteRouter {
  private tracks: string[];
  private profiles: Record<string, Map<string, number>>;
  readonly nTracks: number;

  constructor(payload: RouteProfiles) {
    this.tracks = payload.tracks;
    this.profiles = {};
    for (const t of this.tracks) {
      this.profiles[t] = new Map(Object.entries(payload.profiles[t] ?? {}));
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
      if (jdt.has(t)) s += 0.15;
      out.set(t, s);
    }
    return out;
  }

  /** The pair's JD track: header when present, else self-routing argmax. */
  jdTrackOf(jdText: string, jdTitle = ''): string | null {
    const m = jdText.match(/^Job Title:\s*(.+)$/m);
    if (m && this.tracks.includes(m[1].trim())) return m[1].trim();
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
   *  Semantics are EXACT-TRACK (identical to the training-time router in
   *  system/p7/build_features_v5.py). The familyBestTrack helper exists for
   *  the integration layer only; using it here would shift 30% of frozen
   *  test rows off their training-time feature values (train/serve skew). */
  routeFeatures(cvText: string, jdTitle: string, jdText: string): {
    route_norm: number; route_rank: number; route_cos: number; route_jdconf: number;
  } {
    const scores = this.routeScores(cvText, jdTitle, jdText);
    const jself = this.routeScores(jdText, jdTitle, jdText);
    const tJd = this.jdTrackOf(jdText, jdTitle);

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
