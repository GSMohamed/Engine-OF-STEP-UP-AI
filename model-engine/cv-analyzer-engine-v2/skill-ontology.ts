// =====================================================================
// skill-ontology.ts — runtime engine (no DB, no network, no API key)
// Loads a compiled snapshot and offers: extract -> expand -> coverage.
// normalizeTerm() is shared with the importer so DB aliases and runtime
// text are normalized identically (most common source of silent misses).
// =====================================================================

/** Normalize a term or a whole text. Keeps + # . inside tokens (c++, c#, node.js, .net). */
export function normalizeTerm(input: string): string {
  let s = input.normalize('NFKC').toLowerCase();
  s = s.replace(/[\u064B-\u065F\u0670\u0640]/g, '');            // Arabic diacritics + tatweel
  s = s.replace(/[\u0623\u0625\u0622]/g, '\u0627');             // alef variants -> ا
  s = s.replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647'); // ى->ي  ة->ه
  s = s.replace(/[^\p{L}\p{N}+#.\s]/gu, ' ');                  // '/', '-', ',' ... become spaces
  return s
    .split(/\s+/)
    .map(t => t.replace(/\.+$/, ''))                            // strip sentence-final dots only
    .filter(t => t.length > 0 && t !== '.')
    .join(' ');
}

// ---------- snapshot types (what the importer exports) ----------
export interface NodeRec  { id: number; key: string; label: string; kind: string; domain: string }
export interface AliasRec { node_id: number; alias_norm: string; needs_context: boolean; context_hints: string[] | null; exclude_hints?: string[] | null }
export interface EdgeRec  { src_id: number; dst_id: number; relation: string; weight: number }
export interface Snapshot { version: string; nodes: NodeRec[]; aliases: AliasRec[]; edges: EdgeRec[] }

export interface Requirement { nodeId: number; weight: number }          // weight: e.g. required=1, preferred=0.4
export interface CoverageResult {
  score: number;                                                         // 0..1 weighted coverage
  items: { nodeId: number; label: string; credit: number; via: 'direct' | 'inherited' | 'sibling' | 'none' }[];
}

const INFER_RELATIONS = new Set(['is_a', 'part_of', 'implies']);
const SIBLING_FACTOR = 0.4;      // partial credit for "similar" skill (Vue when React is required)
const MIN_SCORE = 0.05;
const MAX_NGRAM = 5;
const CONTEXT_WINDOW = 8;        // tokens on each side to look for context hints

/** Arabic attaches conjunctions/prepositions to the next word ("وسبرينج" = "و"+"سبرينج"). Strip them for a 2nd lookup. */
export function stripArabicClitic(tok: string): string | null {
  if (!/^[\u0600-\u06FF]/.test(tok) || tok.length <= 3) return null;
  let t = tok;
  if (/^[وفبلك]/.test(t) && t.length > 3) t = t.slice(1);
  if (t.startsWith('\u0627\u0644') && t.length > 4) t = t.slice(2);       // ال
  return t !== tok ? t : null;
}

export class SkillOntology {
  private nodes = new Map<number, NodeRec>();
  private aliasIndex = new Map<string, AliasRec[]>();
  private up = new Map<number, EdgeRec[]>();        // src -> outgoing inference edges
  private down = new Map<number, EdgeRec[]>();      // dst -> incoming inference edges
  private topo: number[] = [];                      // children before parents
  readonly version: string;

  constructor(snap: Snapshot) {
    this.version = snap.version;
    for (const n of snap.nodes) this.nodes.set(n.id, n);
    for (const a of snap.aliases) {
      const list = this.aliasIndex.get(a.alias_norm) ?? [];
      list.push(a);
      this.aliasIndex.set(a.alias_norm, list);
    }
    for (const e of snap.edges) {
      if (!INFER_RELATIONS.has(e.relation)) continue;
      (this.up.get(e.src_id) ?? this.up.set(e.src_id, []).get(e.src_id)!).push(e);
      (this.down.get(e.dst_id) ?? this.down.set(e.dst_id, []).get(e.dst_id)!).push(e);
    }
    this.topo = this.topoOrder();
  }

  label(id: number): string { return this.nodes.get(id)?.label ?? String(id); }
  kindOf(id: number): string { return this.nodes.get(id)?.kind ?? 'skill'; }
  domainOf(id: number): string { return this.nodes.get(id)?.domain ?? 'other'; }
  allNodes(): NodeRec[] { return [...this.nodes.values()]; }

  /** Kahn ordering on src->dst edges. Nodes stuck in cycles are appended (cycle-safe). */
  private topoOrder(): number[] {
    const indeg = new Map<number, number>();
    for (const id of this.nodes.keys()) indeg.set(id, 0);
    for (const edges of this.up.values()) for (const e of edges) indeg.set(e.dst_id, (indeg.get(e.dst_id) ?? 0) + 1);
    const queue = [...indeg].filter(([, d]) => d === 0).map(([id, id2]: [number, number] => id);
    const order: number[] = [];
    while (queue.length) {
      const u = queue.shift()!;
      order.push(u);
      for (const e of this.up.get(u) ?? []) {
        const d = (indeg.get(e.dst_id) ?? 1) - 1;
        indeg.set(e.dst_id, d);
        if (d === 0) queue.push(e.dst_id);
      }
    }
    for (const id of this.nodes.keys()) if (!order.includes(id)) order.push(id);
    return order;
  }

  /**
   * Step 1 — find skills mentioned in the text (longest alias first, non-overlapping).
   * Ambiguous aliases (needs_context) only match if a hint word appears nearby.
   * Returns nodeId -> direct confidence, plus the list of ambiguous hits we skipped.
   */
  extract(text: string): { direct: Map<number, number>; skipped: string[] } {
    const tokens = normalizeTerm(text).split(' ').filter(Boolean);
    const direct = new Map<number, number>();
    const skipped: string[] = [];
    let i = 0;
    while (i < tokens.length) {
      let matched = false;
      for (let n = Math.min(MAX_NGRAM, tokens.length - i); n >= 1 && !matched; n--) {
        let cands = this.aliasIndex.get(tokens.slice(i, i + n).join(' '));
        if (!cands) {                                           // retry without an attached Arabic prefix on the FIRST token
          const stripped = stripArabicClitic(tokens[i]);
          if (stripped) cands = this.aliasIndex.get([stripped, ...tokens.slice(i + 1, i + n)].join(' '));
        }
        if (!cands) continue;
        const around = new Set(tokens.slice(Math.max(0, i - CONTEXT_WINDOW), i + n + CONTEXT_WINDOW));
        for (const a of cands) {
          const hasPosHint = (a.context_hints ?? []).some(h => around.has(normalizeTerm(h)));
          if (a.needs_context && !hasPosHint) {
            skipped.push(tokens.slice(i, i + n).join(' '));
            continue;
          }
          // v10.1: optional negative-context guard (e.g. "star schema, snowflake" should not trigger Snowflake cloud DW)
          if (a.exclude_hints?.length && a.exclude_hints.some(h => around.has(normalizeTerm(h))) && !hasPosHint) {
            skipped.push(tokens.slice(i, i + n).join(' '));
            continue;
          }
          direct.set(a.node_id, 1);
          matched = true;
        }
        if (matched) i += n;
      }
      if (!matched) i++;
    }
    return { direct, skipped };
  }

  /**
   * Step 2 — inheritance. Child evidence flows to parents with the edge weight,
   * combined with noisy-OR:  P(parent) = 1 - Π(1 - w_i * s_child_i).
   * So Mentoring + Conflict Resolution (w=0.5 each) => Leadership ≈ 0.75.
   */
  expand(direct: Map<number, number>): Map<number, number> {
    const scores = new Map<number, number>();
    const contrib = new Map<number, number[]>();
    for (const v of this.topo) {
      let s = direct.get(v) ?? 0;
      for (const c of contrib.get(v) ?? []) s = 1 - (1 - s) * (1 - c);
      if (s < MIN_SCORE) continue;
      scores.set(v, s);
      for (const e of this.up.get(v) ?? []) {
        (contrib.get(e.dst_id) ?? contrib.set(e.dst_id, []).get(e.dst_id)!).push(s * e.weight);
      }
    }
    return scores;
  }

  /** Partial credit for a sibling: candidate has Vue, job requires React (shared parent). */
  private siblingCredit(reqId: number, direct: Map<number, number>): number {
    let best = 0;
    for (const toParent of this.up.get(reqId) ?? []) {
      for (const sib of this.down.get(toParent.dst_id) ?? []) {
        if (sib.src_id === reqId) continue;
        const d = direct.get(sib.src_id) ?? 0;
        best = Math.max(best, SIBLING_FACTOR * d * sib.weight * toParent.weight);
      }
    }
    return best;
  }

  /** Step 3 — weighted coverage of job requirements with partial credit. */
  coverage(reqs: Requirement[], direct: Map<number, number>, expanded: Map<number, number>): CoverageResult {
    let total = 0, got = 0;
    const items: CoverageResult['items'] = [];
    for (const r of reqs) {
      const exp = expanded.get(r.nodeId) ?? 0;
      const sib = this.siblingCredit(r.nodeId, direct);
      const credit = Math.max(exp, sib);
      const via = (direct.get(r.nodeId) ?? 0) > 0 ? 'direct' : exp >= sib && exp > 0 ? 'inherited' : sib > 0 ? 'sibling' : 'none';
      items.push({ nodeId: r.nodeId, label: this.label(r.nodeId), credit, via });
      total += r.weight;
      got += r.weight * credit;
    }
    return { score: total ? got / total : 0, items };
  }
}

// ---------- seed -> snapshot (for tests / quick start without a DB) ----------
export interface SeedNode {
  key: string; label: string; kind?: string; domain?: string;
  aliases?: string[];
  needs_context?: { alias: string; hints: string[] }[];
  parents?: { key: string; relation: 'is_a' | 'part_of' | 'implies'; weight: number }[];
}
export function snapshotFromSeed(seed: { nodes: SeedNode[] }, version = 'seed'): Snapshot {
  const ids = new Map(seed.nodes.map((n, i) => [n.key, i + 1]));
  const snap: Snapshot = { version, nodes: [], aliases: [], edges: [] };
  for (const n of seed.nodes) {
    const id = ids.get(n.key)!;
    snap.nodes.push({ id, key: n.key, label: n.label, kind: n.kind ?? 'skill', domain: n.domain ?? 'tech' });
    const ctx = new Map((n.needs_context ?? []).map(c => [normalizeTerm(c.alias), c.hints]));
    for (const a of new Set([n.label, ...(n.aliases ?? []), ...(n.needs_context ?? []).map(c => c.alias)])) {
      const norm = normalizeTerm(a);
      snap.aliases.push({ node_id: id, alias_norm: norm, needs_context: ctx.has(norm), context_hints: ctx.get(norm) ?? null });
    }
    for (const p of n.parents ?? []) {
      const dst = ids.get(p.key);
      if (dst) snap.edges.push({ src_id: id, dst_id: dst, relation: p.relation, weight: p.weight });
    }
  }
  return snap;
}
