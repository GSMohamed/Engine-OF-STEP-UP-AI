import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import { normalizeTerm, type Snapshot, type SeedNode } from './skill-ontology';

const COL = {
  uri: 'conceptUri', pref: 'preferredLabel', alt: 'altLabels',
  occUri: 'conceptUri', occIsco: 'iscoGroup',
  relOcc: 'occupationUri', relSkill: 'skillUri',
  broaderChild: 'conceptUri', broaderParent: 'broaderUri',
};
const ICT_ISCO = /^(25|351|352)/;
const readCsv = (dir: string, file: string): any[] =>
  parse(fs.readFileSync(path.join(dir, file)), { columns: true, bom: true, skip_empty_lines: true, relax_quotes: true, relax_column_count: true });
const splitLabels = (s?: string) => (s ?? '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
const slug = (label: string, uri: string) =>
  label.toLowerCase().replace(/[^a-z0-9+#.]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) +
  '-' + uri.split('/').pop()!.split('-')[0];

function generate() {
  const dir = 'esco-csv';
  const seedPath = 'custom-seed.json';
  
  console.log('Loading ESCO data...');
  const skills = new Map(readCsv(dir, 'skills_en.csv').map(r => [r[COL.uri], r]));
  
  const techUris = new Set<string>();
  for (const r of readCsv(dir, 'digitalSkillsCollection_en.csv')) techUris.add(r[COL.uri]);
  const occs = readCsv(dir, 'occupations_en.csv');
  const ictOcc = new Set(occs.filter(o => ICT_ISCO.test(o[COL.occIsco] ?? '')).map(o => o[COL.occUri]));
  const occSkillRels = readCsv(dir, 'occupationSkillRelations_en.csv');
  for (const r of occSkillRels) if (ictOcc.has(r[COL.relOcc])) techUris.add(r[COL.relSkill]);

  const catLabel = new Map<string, string>();
  for (const r of readCsv(dir, 'skillsHierarchy_en.csv')) {
    for (let lvl = 0; lvl <= 3; lvl++) {
      const uri = r[`Level ${lvl} URI`], label = r[`Level ${lvl} preferred term`];
      if (uri && label) catLabel.set(uri, label);
    }
  }

  const broader = new Map<string, string[]>();
  for (const r of readCsv(dir, 'broaderRelationsSkillPillar_en.csv')) {
    const c = r[COL.broaderChild], p = r[COL.broaderParent];
    if (c && p) (broader.get(c) ?? broader.set(c, []).get(c)!).push(p);
  }

  const keep = new Set<string>();
  for (const u of techUris) {
    const stack = [u];
    while (stack.length) {
      const uri = stack.pop()!;
      if (keep.has(uri)) continue;
      keep.add(uri);
      for (const p of broader.get(uri) ?? []) stack.push(p);
    }
  }
  
  console.log(`ESCO: ${keep.size} nodes kept (${techUris.size} tech skills)`);

  let currentId = 1;
  const nodes: any[] = [];
  const aliases: any[] = [];
  const edges: any[] = [];
  
  const idByUri = new Map<string, number>();
  const idByKey = new Map<string, number>();

  // 1. Process ESCO nodes
  for (const uri of keep) {
    const s = skills.get(uri);
    const label = s?.[COL.pref] ?? catLabel.get(uri);
    if (!label) continue;
    
    const isCat = !s;
    const isTech = techUris.has(uri);
    
    const key = slug(label, uri);
    const kind = isCat ? 'category' : 'skill';
    const domain = isTech ? 'tech' : 'soft'; // Simplified
    
    const id = currentId++;
    idByUri.set(uri, id);
    idByKey.set(key, id);
    
    nodes.push({ id, key, label, kind, domain });
    
    const forms = [
      label,
      ...splitLabels(s?.[COL.alt])
    ];
    
    for (const alias of forms) {
      const norm = normalizeTerm(alias);
      if (!norm) continue;
      aliases.push({ node_id: id, alias_norm: norm, needs_context: false, context_hints: null });
    }
  }
  
  // ESCO Edges
  for (const [child, parents] of broader) {
    for (const parent of parents) {
      const src = idByUri.get(child), dst = idByUri.get(parent);
      if (src && dst) {
        edges.push({ src_id: src, dst_id: dst, relation: 'part_of', weight: 1.0 });
      }
    }
  }

  // 2. Process Seed Nodes
  console.log('Loading custom seed...');
  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  for (const n of seed.nodes) {
    const id = currentId++;
    idByKey.set(n.key, id);
    nodes.push({ id, key: n.key, label: n.label, kind: n.kind, domain: n.domain });
    
    const forms = new Set([n.label, ...(n.aliases ?? []), ...(n.needs_context ?? []).map((c: any) => c.alias)]);
    for (const alias of forms) {
      const norm = normalizeTerm(alias);
      if (!norm) continue;
      
      const isContext = n.needs_context?.find((c: any) => c.alias === alias);
      aliases.push({
        node_id: id,
        alias_norm: norm,
        needs_context: !!isContext,
        context_hints: isContext ? isContext.hints : null
      });
    }
  }
  
  // Seed Edges
  for (const n of seed.nodes) {
    for (const p of n.parents ?? []) {
      const src = idByKey.get(n.key);
      const dst = idByKey.get(p.key);
      if (src && dst) {
        edges.push({ src_id: src, dst_id: dst, relation: p.relation, weight: p.weight ?? 1.0 });
      }
    }
  }

  console.log(`Built snapshot: ${nodes.length} nodes, ${aliases.length} aliases, ${edges.length} edges.`);
  
  const snap = {
    version: 'in-memory-export',
    nodes,
    aliases,
    edges
  };
  
  fs.writeFileSync('ontology.snapshot.json', JSON.stringify(snap));
  console.log('Saved to ontology.snapshot.json');
}

generate();
