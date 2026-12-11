// =====================================================================
// apply-alias-overlay.ts — add aliases to nodes that ALREADY exist in the snapshot.
//
// Why: custom-seed.json can only extend nodes that are declared inside it. ESCO nodes
// (e.g. "Java (computer programming)") live in the snapshot, so an Arabic alias added
// to the seed under a guessed key attaches to nothing and is silently dropped.
//
// Usage (run AFTER every snapshot build):
//   npx tsx apply-alias-overlay.ts ontology.snapshot.json alias-overlay.json
//
// alias-overlay.json:  { "<target>": ["alias1", "alias2"], ... }
//   <target> is resolved in this order: exact node.key -> normalized label -> UNIQUE existing alias.
//   Ambiguous or missing targets are REPORTED, never guessed.
// =====================================================================
import fs from 'node:fs';
import { normalizeTerm, type Snapshot } from './skill-ontology';

export function applyOverlay(snap: Snapshot, overlay: Record<string, string[]>) {
  const byKey = new Map(snap.nodes.map(n => [n.key, n.id]));
  const byLabel = new Map<string, number[]>();
  for (const n of snap.nodes) {
    const k = normalizeTerm(n.label);
    byLabel.set(k, [...(byLabel.get(k) ?? []), n.id]);
  }
  const byAlias = new Map<string, Set<number>>();
  for (const a of snap.aliases) byAlias.set(a.alias_norm, (byAlias.get(a.alias_norm) ?? new Set()).add(a.node_id));
  const have = new Set(snap.aliases.map(a => `${a.node_id}|${a.alias_norm}`));
  const isSkill = (id: number) => { const n = snap.nodes.find(x => x.id === id)!; return n.kind !== 'category'; };

  const report = { added: 0, resolved: [] as string[], unresolved: [] as string[] };
  for (const [target, aliases] of Object.entries(overlay)) {
    let id = byKey.get(target);
    if (id === undefined) {
      const labelHits = (byLabel.get(normalizeTerm(target)) ?? []).filter(isSkill);
      if (labelHits.length === 1) id = labelHits[0];
      else if (labelHits.length === 0) {
        const aliasHits = [...(byAlias.get(normalizeTerm(target)) ?? [])].filter(isSkill);
        if (aliasHits.length === 1) id = aliasHits[0];
      }
    }
    if (id === undefined) { report.unresolved.push(target); continue; }
    report.resolved.push(`${target} -> ${snap.nodes.find(n => n.id === id)!.key}`);
    for (const alias of aliases) {
      const norm = normalizeTerm(alias);
      if (!norm || have.has(`${id}|${norm}`)) continue;
      snap.aliases.push({ node_id: id, alias_norm: norm, needs_context: false, context_hints: null });
      have.add(`${id}|${norm}`);
      report.added++;
    }
  }
  return report;
}

if (process.argv[1] && /apply-alias-overlay\.(ts|js)$/.test(process.argv[1])) {
  const [snapPath, overlayPath] = process.argv.slice(2);
  const snap: Snapshot = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
  const r = applyOverlay(snap, JSON.parse(fs.readFileSync(overlayPath, 'utf8')));
  fs.writeFileSync(snapPath, JSON.stringify(snap));
  console.log(`aliases added: ${r.added}`);
  console.log('resolved  :', r.resolved.join(' | '));
  if (r.unresolved.length) console.warn('UNRESOLVED (fix the target name or use the exact node key):', r.unresolved.join(', '));
}
