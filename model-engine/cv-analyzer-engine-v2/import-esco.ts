// =====================================================================
// import-esco.ts — build the skill tree from ESCO CSV files (offline)
//
// Setup:  npm i pg csv-parse   (+ @types/pg, tsx for running)
// Run:    npx tsx import-esco.ts ./esco-csv ./custom-seed.json ./ontology.snapshot.json
//
// ESCO files used (download "ESCO dataset - CSV" from esco.ec.europa.eu, EN):
//   skills_en.csv, broaderRelationsSkillPillar_en.csv, skillsHierarchy_en.csv,
//   digitalSkillsCollection_en.csv, occupations_en.csv, occupationSkillRelations_en.csv
// Column names differ slightly between ESCO versions -> check the CSV headers
// of YOUR download and adjust the constants in COL below if needed.
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Pool, PoolClient } from 'pg';
import { parse } from 'csv-parse/sync';
import { normalizeTerm, type Snapshot, type SeedNode } from './skill-ontology';

const COL = {
  uri: 'conceptUri', pref: 'preferredLabel', alt: 'altLabels', hidden: 'hiddenLabels',
  desc: 'description', skillType: 'skillType',
  broaderChild: 'conceptUri', broaderParent: 'broaderUri',
  occUri: 'conceptUri', occLabel: 'preferredLabel', occIsco: 'iscoGroup',
  relOcc: 'occupationUri', relType: 'relationType', relSkill: 'skillUri',
};

// Initial weights — tune on the Gold Set
const W_SKILL_TO_SKILL = 0.7;
const W_SKILL_TO_CATEGORY = 0.5;
const ICT_ISCO = /^(25|351|352)/;   // ICT professionals + ICT technicians

type Row = Record<string, string>;
const readCsv = (dir: string, file: string): Row[] =>
  parse(fs.readFileSync(path.join(dir, file)), { columns: true, bom: true, skip_empty_lines: true, relax_quotes: true, relax_column_count: true });
const splitLabels = (s?: string) => (s ?? '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
const slug = (label: string, uri: string) =>
  label.toLowerCase().replace(/[^a-z0-9+#.]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) +
  '-' + crypto.createHash('sha1').update(uri).digest('hex').slice(0, 6);   // suffix avoids collisions

async function main() {
  const [dir, seedPath, outPath] = process.argv.slice(2);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    console.log('BEGIN bypassed');
    await importEsco(client, dir);
    await importSeed(client, seedPath);
    await markAmbiguousAliases(client);
    await client.query('REFRESH MATERIALIZED VIEW skill_ancestors');
    const version = `esco+custom-${new Date().toISOString().slice(0, 10)}`;
    await client.query('INSERT INTO ontology_versions(label) VALUES ($1)', [version]);
    console.log('COMMIT bypassed');
    await exportSnapshot(client, version, outPath);
    console.log('done ->', outPath);
  } catch (e) {
    console.log('ROLLBACK bypassed');
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

// ---------------------------------------------------------------------
// 1) ESCO -> nodes / aliases / edges / occupations
// ---------------------------------------------------------------------
async function importEsco(db: PoolClient, dir: string) {
  const skills = new Map(readCsv(dir, 'skills_en.csv').map(r => [r[COL.uri], r]));

  // --- Which skills are "tech"? union of (a) ESCO digital skills collection
  //     and (b) skills required by ICT occupations (ISCO 25xx / 351x / 352x)
  const techUris = new Set<string>();
  for (const r of readCsv(dir, 'digitalSkillsCollection_en.csv')) techUris.add(r[COL.uri]);

  const occs = readCsv(dir, 'occupations_en.csv');
  const ictOcc = new Set(occs.filter(o => ICT_ISCO.test(o[COL.occIsco] ?? '')).map(o => o[COL.occUri]));
  const occSkillRels = readCsv(dir, 'occupationSkillRelations_en.csv');
  for (const r of occSkillRels) if (ictOcc.has(r[COL.relOcc])) techUris.add(r[COL.relSkill]);

  // --- Hierarchy (categories): URI -> label for every level of skillsHierarchy_en.csv
  const catLabel = new Map<string, string>();
  for (const r of readCsv(dir, 'skillsHierarchy_en.csv')) {
    for (let lvl = 0; lvl <= 3; lvl++) {
      const uri = r[`Level ${lvl} URI`], label = r[`Level ${lvl} preferred term`];
      if (uri && label) catLabel.set(uri, label);
    }
  }

  // --- Broader relations (child -> parents). Walk UP from tech skills to keep
  //     only the categories/skills that actually lead somewhere in tech.
  const broader = new Map<string, string[]>();
  for (const r of readCsv(dir, 'broaderRelationsSkillPillar_en.csv')) {
    const c = r[COL.broaderChild], p = r[COL.broaderParent];
    if (c && p) (broader.get(c) ?? broader.set(c, []).get(c)!).push(p);
  }
  const keep = new Set<string>();
  const stack = [...techUris].filter(u => skills.has(u));
  while (stack.length) {
    const u = stack.pop()!;
    if (keep.has(u)) continue;
    keep.add(u);
    for (const p of broader.get(u) ?? []) stack.push(p);
  }

  // --- Insert nodes
  const idByUri = new Map<string, number>();
  let insert_i = 0; console.log('Inserting', keep.size, 'nodes');
  for (const uri of keep) {
    if (++insert_i % 1000 === 0) console.log('Inserted', insert_i);
    const s = skills.get(uri);
    const label = s?.[COL.pref] ?? catLabel.get(uri);
    if (!label) continue;                                        // unknown URI -> skip
    const isCategory = !s;
    const isTech = techUris.has(uri) || isCategory;
    const { rows } = await db.query(
      `INSERT INTO skill_nodes(key,label,kind,domain,source,esco_uri,description)
       VALUES ($1,$2,$3,$4,'esco',$5,$6)
       ON CONFLICT (esco_uri) DO UPDATE SET label = EXCLUDED.label RETURNING id`,
      [slug(label, uri), label, isCategory ? 'category' : 'skill', isTech ? 'tech' : 'other', uri, s?.[COL.desc] ?? null],
    );
    idByUri.set(uri, rows[0].id);

    // --- Aliases: preferred + altLabels + hiddenLabels (newline-separated cells)
    if (s) {
      const forms: [string, 'preferred' | 'alt' | 'hidden'][] = [
        [label, 'preferred'],
        ...splitLabels(s[COL.alt]).map(a => [a, 'alt'] as [string, 'alt']),
        ...splitLabels(s[COL.hidden]).map(a => [a, 'hidden'] as [string, 'hidden']),
      ];
      for (const [alias, kind] of forms) {
        const norm = normalizeTerm(alias);
        if (!norm) continue;
        await db.query(
          `INSERT INTO skill_aliases(node_id,alias,alias_norm,kind,source)
           VALUES ($1,$2,$3,$4,'esco') ON CONFLICT (node_id, alias_norm) DO NOTHING`,
          [rows[0].id, alias, norm, kind],
        );
      }
    }
  }

  // --- Edges: child -> broader (skill->skill is stronger than skill->category)
  for (const [child, parents] of broader) {
    for (const parent of parents) {
      const src = idByUri.get(child), dst = idByUri.get(parent);
      if (!src || !dst) continue;
      const w = skills.has(parent) ? W_SKILL_TO_SKILL : W_SKILL_TO_CATEGORY;
      await db.query(
        `INSERT INTO skill_edges(src_id,dst_id,relation,weight,source)
         VALUES ($1,$2,'is_a',$3,'esco') ON CONFLICT DO NOTHING`,
        [src, dst, w],
      );
    }
  }

  // --- ICT occupations + their essential/optional skills (for roadmap / gap analysis)
  for (const o of occs.filter(o => ictOcc.has(o[COL.occUri]))) {
    await db.query(
      `INSERT INTO occupations(esco_uri,label,isco_group) VALUES ($1,$2,$3) ON CONFLICT (esco_uri) DO NOTHING`,
      [o[COL.occUri], o[COL.occLabel], o[COL.occIsco]],
    );
  }
  for (const r of occSkillRels) {
    if (!ictOcc.has(r[COL.relOcc])) continue;
    const nodeId = idByUri.get(r[COL.relSkill]);
    if (!nodeId) continue;
    await db.query(
      `INSERT INTO occupation_skills(occupation_id,node_id,importance)
       SELECT o.id,$2,$3 FROM occupations o WHERE o.esco_uri=$1
       ON CONFLICT DO NOTHING`,
      [r[COL.relOcc], nodeId, /essential/i.test(r[COL.relType]) ? 'essential' : 'optional'],
    );
  }
  console.log(`ESCO: ${idByUri.size} nodes kept (${techUris.size} tech skills)`);
}

// ---------------------------------------------------------------------
// 2) Custom overlay: modern tech missing from ESCO + soft-skill trees
//    Two passes: nodes first, then edges (parents may be declared later).
// ---------------------------------------------------------------------
async function importSeed(db: PoolClient, seedPath: string) {
  const seed: { nodes: SeedNode[] } = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  const idByKey = new Map<string, number>();
  for (const n of seed.nodes) {
    const { rows } = await db.query(
      `INSERT INTO skill_nodes(key,label,kind,domain,source) VALUES ($1,$2,$3,$4,'custom')
       ON CONFLICT (key) DO UPDATE SET label = EXCLUDED.label RETURNING id`,
      [n.key, n.label, n.kind ?? 'skill', n.domain ?? 'tech'],
    );
    idByKey.set(n.key, rows[0].id);
    const ctx = new Map((n.needs_context ?? []).map(c => [normalizeTerm(c.alias), c.hints]));
    const forms = new Set([n.label, ...(n.aliases ?? []), ...(n.needs_context ?? []).map(c => c.alias)]);
    for (const alias of forms) {
      const norm = normalizeTerm(alias);
      const hints = ctx.get(norm);
      await db.query(
        `INSERT INTO skill_aliases(node_id,alias,alias_norm,kind,needs_context,context_hints,source)
         VALUES ($1,$2,$3,'manual',$4,$5,'custom')
         ON CONFLICT (node_id, alias_norm) DO UPDATE SET needs_context = EXCLUDED.needs_context, context_hints = EXCLUDED.context_hints`,
        [rows[0].id, alias, norm, !!hints, hints ?? null],
      );
    }
  }
  for (const n of seed.nodes) {
    for (const p of n.parents ?? []) {
      // parent may be a custom key OR an ESCO node already imported (by key)
      const dst = idByKey.get(p.key) ?? (await db.query('SELECT id FROM skill_nodes WHERE key=$1', [p.key])).rows[0]?.id;
      if (!dst) { console.warn(`seed: unknown parent '${p.key}' for '${n.key}'`); continue; }
      await db.query(
        `INSERT INTO skill_edges(src_id,dst_id,relation,weight,source) VALUES ($1,$2,$3,$4,'custom')
         ON CONFLICT (src_id,dst_id,relation) DO UPDATE SET weight = EXCLUDED.weight`,
        [idByKey.get(n.key), dst, p.relation, p.weight],
      );
    }
  }
}

// ---------------------------------------------------------------------
// 3) Ambiguity: very short aliases or aliases shared by several nodes
//    must be confirmed by nearby context words at runtime.
// ---------------------------------------------------------------------
async function markAmbiguousAliases(db: PoolClient) {
  await db.query(`
    UPDATE skill_aliases SET needs_context = TRUE
    WHERE length(alias_norm) <= 2
       OR alias_norm IN (SELECT alias_norm FROM skill_aliases GROUP BY alias_norm HAVING COUNT(DISTINCT node_id) > 1)`);
}

// ---------------------------------------------------------------------
// 4) Compile the runtime snapshot (what skill-ontology.ts loads)
// ---------------------------------------------------------------------
async function exportSnapshot(db: PoolClient, version: string, outPath: string) {
  const q = async (sql: string) => (await db.query(sql)).rows;
  const snap: Snapshot = {
    version,
    nodes:   await q(`SELECT id, key, label, kind::text, domain FROM skill_nodes WHERE status='active'`),
    aliases: await q(`SELECT node_id, alias_norm, needs_context, context_hints FROM skill_aliases`),
    edges:   await q(`SELECT src_id, dst_id, relation::text, weight FROM skill_edges`),
  };
  fs.writeFileSync(outPath, JSON.stringify(snap));
}

main().catch(e => { console.error(e); process.exit(1); });

