// =====================================================================
// dedupe-ontology.ts — fixes the "python / sql / go / r are unreadable" problem.
//
// Root cause: the same concept exists twice (custom seed "Python" + ESCO "Python (computer programming)"),
// so the alias 'python' points to 2 nodes. The blanket rule "shared alias => needs_context" then disabled it,
// and an alias with needs_context and NO hints can never match.
//
// What this does (run AFTER build-snapshot + apply-alias-overlay; do NOT run mark-ambiguous.ts after it):
//   1) merge nodes that are the same concept (same label after removing "(...)"), keeping the custom node
//   2) for aliases still shared by different nodes, keep ONE winner and remove it from the others
//   3) needs_context only for aliases <= 2 chars, and only WITH default hints (go, r, c...). Others stay plain.
//
// Usage:  npx tsx dedupe-ontology.ts ontology.snapshot.json [--dry]
// =====================================================================
import fs from 'node:fs';
import { normalizeTerm, type Snapshot } from './skill-ontology';

export const DEFAULT_HINTS: Record<string, string[]> = {
  'c#': ['dotnet', 'microsoft', 'unity', 'backend', 'programming'],
  'js': ['javascript', 'frontend', 'web'],
  'ts': ['typescript', 'frontend', 'web'],
  'it': ['information technology', 'support', 'helpdesk'],
  'ux': ['user experience', 'ui', 'design'],
  'vb': ['visual basic', 'microsoft'],
  'bi': ['business intelligence', 'data'],
  'ml': ['machine learning', 'ai', 'data'],
  'ar': ['augmented reality', 'vr'],
  'nn': ['neural network', 'deep learning'],
  r: ['rstudio', 'ggplot', 'cran', 'tidyverse', 'statistics', 'data science', 'programming', 'language'],
  c: ['embedded', 'pointers', 'gcc', 'kernel', 'programming', 'language', 'firmware'],
  go: ['golang', 'goroutines', 'backend', 'microservices', 'programming', 'language'],
  d: ['programming', 'language', 'dlang'],
  f: ['programming', 'language', 'fsharp'],
};

const isEscoKey = (k: string) => /-[0-9a-f]{6,8}$/.test(k);       // heuristic: ESCO slugs end with a URI hash
const baseLabel = (l: string) => normalizeTerm(l.replace(/\([^)]*\)/g, ''));

export function dedupe(snap: Snapshot) {
  const log = { merged: [] as string[], aliasesRemoved: [] as string[], stillDisabled: [] as string[], hintsApplied: 0 };
  const label = (id: number) => snap.nodes.find(n => n.id === id)?.label ?? String(id);

  // ---- 1) merge same-concept nodes ----
  const groups = new Map<string, number[]>();
  for (const n of snap.nodes) if (n.kind !== 'category') groups.set(baseLabel(n.label), [...(groups.get(baseLabel(n.label)) ?? []), n.id]);
  const aliasCount = (id: number) => snap.aliases.filter(a => a.node_id === id).length;
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    const nodes = ids.map(id => snap.nodes.find(n => n.id === id)!);
    nodes.sort((a, b) => Number(isEscoKey(a.key)) - Number(isEscoKey(b.key)) || aliasCount(b.id) - aliasCount(a.id));   // custom first
    const keep = nodes[0];
    for (const drop of nodes.slice(1)) {
      for (const a of snap.aliases) if (a.node_id === drop.id) a.node_id = keep.id;
      for (const e of snap.edges) { if (e.src_id === drop.id) e.src_id = keep.id; if (e.dst_id === drop.id) e.dst_id = keep.id; }
      snap.nodes.splice(snap.nodes.findIndex(n => n.id === drop.id), 1);
      log.merged.push(`${drop.label} [${drop.key}] -> ${keep.label} [${keep.key}]`);
    }
  }
  // collapse duplicate aliases / edges created by merging
  const seenA = new Set<string>();
  snap.aliases = snap.aliases.filter(a => { const k = `${a.node_id}|${a.alias_norm}`; if (seenA.has(k)) return false; seenA.add(k); return true; });
  const edgeBest = new Map<string, (typeof snap.edges)[number]>();
  for (const e of snap.edges) {
    if (e.src_id === e.dst_id) continue;
    const k = `${e.src_id}|${e.dst_id}|${e.relation}`;
    if (!edgeBest.has(k) || edgeBest.get(k)!.weight < e.weight) edgeBest.set(k, e);
  }
  snap.edges = [...edgeBest.values()];

  // ---- 2) shared aliases: keep one winner ----
  const edgeDeg = (id: number) => snap.edges.filter(e => e.src_id === id || e.dst_id === id).length;
  const byAlias = new Map<string, Set<number>>();
  for (const a of snap.aliases) byAlias.set(a.alias_norm, (byAlias.get(a.alias_norm) ?? new Set()).add(a.node_id));
  for (const [alias, idSet] of byAlias) {
    if (idSet.size < 2) continue;
    const score = (id: number) => {
      const n = snap.nodes.find(x => x.id === id)!;
      return (baseLabel(n.label) === alias ? 100 : 0) + (isEscoKey(n.key) ? 0 : 10) + (n.domain === 'tech' ? 5 : 0) + (n.kind === 'category' ? -20 : 3) + Math.min(edgeDeg(id), 5);
    };
    const winner = [...idSet].sort((a, b) => score(b) - score(a))[0];
    for (const id of idSet) if (id !== winner) {
      snap.aliases = snap.aliases.filter(a => !(a.node_id === id && a.alias_norm === alias));
      log.aliasesRemoved.push(`'${alias}' removed from '${label(id)}' (kept on '${label(winner)}')`);
    }
  }

  // ---- 3) needs_context only where it is safe and useful ----
  for (const a of snap.aliases) {
    const explicit = a.context_hints && a.context_hints.length ? a.context_hints : null;
    const hints = explicit ?? (a.alias_norm.length <= 2 ? DEFAULT_HINTS[a.alias_norm] ?? null : null);
    if (hints && !explicit) log.hintsApplied++;
    a.context_hints = hints;
    a.needs_context = !!hints || a.alias_norm.length <= 2;
    if (a.needs_context && !hints) log.stillDisabled.push(`'${a.alias_norm}' -> ${label(a.node_id)}`);
  }
  return log;
}

if (process.argv[1] && /dedupe-ontology\.(ts|js)$/.test(process.argv[1])) {
  const [path, flag] = process.argv.slice(2);
  const snap: Snapshot = JSON.parse(fs.readFileSync(path, 'utf8'));
  const before = { nodes: snap.nodes.length, aliases: snap.aliases.length, edges: snap.edges.length };
  const log = dedupe(snap);
  console.log(`before: ${JSON.stringify(before)}  after: nodes=${snap.nodes.length} aliases=${snap.aliases.length} edges=${snap.edges.length}`);
  console.log(`merged nodes (${log.merged.length}):\n  ` + log.merged.slice(0, 40).join('\n  '));
  console.log(`aliases removed from losers (${log.aliasesRemoved.length}):\n  ` + log.aliasesRemoved.slice(0, 40).join('\n  '));
  console.log(`default hints applied: ${log.hintsApplied}`);
  console.log(`STILL DISABLED (short aliases without hints — add hints or accept): ${log.stillDisabled.length}\n  ` + log.stillDisabled.slice(0, 40).join('\n  '));
  if (flag !== '--dry') { fs.writeFileSync(path, JSON.stringify(snap)); console.log('written ->', path); }
}
