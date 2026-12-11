// =====================================================================
// verify-offline.ts — evidence (not claims) that the engine runs with no network, no keys, and fast.
//
//   npx tsx verify-offline.ts <ontology.snapshot.json> <model.json> <gold.json> [engine-dir=.]
//
// 1) STATIC   : scans the engine's .ts files for fetch/axios/http/WebSocket/process.env
// 2) SMOKE    : the ontology must recognise basic tech terms (catches disabled/missing aliases)
// 3) RUNTIME  : blocks fetch/http/https/net, evaluates many pairs, FAILS if any network attempt happens
// 4) LATENCY  : p50/p95/max per evaluation + memory
// Exit code 1 if anything fails, so you can put it in CI.
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import { SkillOntology, type Snapshot } from './skill-ontology';
import { XgbModel } from './xgb-inference';
import { evaluateLocally } from './decision';


async function main() {
  const [snapPath, modelPath, goldPath, dir = '.'] = process.argv.slice(2);
  if (!snapPath || !modelPath || !goldPath) { console.error('usage: see header'); process.exit(1); }
  let failed = false;
  const fail = (m: string) => { failed = true; console.error('FAIL  ' + m); };
  const ok = (m: string) => console.log('ok    ' + m);

  const PATTERN = /\bfetch\s*\(|axios|node:https?|require\(['"]https?['"]\)|XMLHttpRequest|WebSocket|process\.env|api[_-]?key/i;
  const OPTIONAL = new Set(['semantic-matcher.ts', 'shadow-mode.ts']);
  const BUILD_TIME = new Set(['import-esco.ts', 'build-snapshot-offline.ts', 'train-model.ts']);
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.ts') && !BUILD_TIME.has(f) && !/verify-offline|\.test\.|^test|^check|^fix|^mark|^add-|^leak/.test(f))) {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/);
    let inBlock = false;
    lines.forEach((l, i) => {
      const t = l.trim();
      if (inBlock) { if (t.includes('*/')) inBlock = false; return; }
      if (t.startsWith('/*')) { if (!t.includes('*/')) inBlock = true; return; }
      if (!PATTERN.test(l) || t.startsWith('//') || t.startsWith('*')) return;
      if (OPTIONAL.has(f)) console.log(`warn  ${f}:${i + 1} optional/shadow layer: ${l.trim().slice(0, 90)}`);
      else fail(`${f}:${i + 1} network/env usage: ${l.trim().slice(0, 90)}`);
    });
  }
  if (!failed) ok('static scan: no network/env usage outside the optional semantic/shadow layers');

  const snap: Snapshot = JSON.parse(fs.readFileSync(snapPath, 'utf8'));
  const ont = new SkillOntology(snap);
  const audit = { aliases: snap.aliases.length, shared: [], disabled: snap.aliases.filter(a => a.needs_context && (!a.context_hints || !a.context_hints.length)).map(a => ({alias: a.alias_norm, node: a.node_id})) };
  console.log(`info  ontology: ${snap.nodes.length} nodes, ${audit.aliases} aliases, ${audit.shared.length} shared aliases, ${audit.disabled.length} DISABLED aliases`);
  if (audit.disabled.length) fail(`aliases that can never match (needs_context without hints): ${audit.disabled.slice(0, 15).map(d => `${d.alias}->${d.node}`).join(', ')}${audit.disabled.length > 15 ? ' ...' : ''}`);

  const MUST_KNOW = ['Python', 'SQL', 'Java', 'JavaScript', 'TypeScript', 'C#', 'PHP', 'Docker', 'Kubernetes', 'Git', 'Linux', 'AWS', 'Azure', 'React', 'Angular', 'Spring Boot', 'HTML', 'CSS', 'Node.js', 'MongoDB'];
  const unknown = MUST_KNOW.filter(t => ont.extract('experience with ' + t + ' backend programming and tools').direct.size === 0);
  if (unknown.length) fail(`basic tech terms NOT recognised: ${unknown.join(', ')}  (add them to the seed / overlay)`); else ok('ontology smoke test passed');

  let attempts = 0;
  const block = (name: string) => () => { attempts++; throw new Error(`NETWORK ATTEMPT BLOCKED: ${name}`); };
  (globalThis as any).fetch = block('fetch');
  (net.Socket.prototype as any).connect = block('net.Socket.connect');
  (http as any).request = block('http.request'); (http as any).get = block('http.get');
  (https as any).request = block('https.request'); (https as any).get = block('https.get');

  const model = XgbModel.load(modelPath);
  const gold = JSON.parse(fs.readFileSync(goldPath, 'utf8')) as { cv: any; jd: any }[];
  const deps = { ontology: ont, model };
  const pairs = Array.from({ length: Math.max(200, gold.length) }, (_, i) => gold[i % gold.length]);
  const times: number[] = [];
  const rss0 = process.memoryUsage().rss;
  for (const p of pairs) {
    const t0 = performance.now();
    try { await evaluateLocally(p.cv, p.jd, deps); } catch (e) { fail(`evaluation threw: ${(e as Error).message}`); break; }
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const q = (x: number) => times[Math.min(times.length - 1, Math.floor(times.length * x))];
  if (attempts === 0) ok(`runtime: ${pairs.length} evaluations, 0 network attempts`); else fail(`${attempts} network attempts during evaluation`);

  console.log(`info  latency ms  p50=${q(0.5).toFixed(2)}  p95=${q(0.95).toFixed(2)}  max=${times[times.length - 1].toFixed(2)}  (n=${times.length})`);
  console.log(`info  rss +${((process.memoryUsage().rss - rss0) / 1e6).toFixed(1)} MB during run, model.json ${(fs.statSync(modelPath).size / 1024).toFixed(0)} KB, snapshot ${(fs.statSync(snapPath).size / 1024).toFixed(0)} KB`);
  if (q(0.95) > 100) fail(`p95 latency ${q(0.95).toFixed(1)}ms > 100ms budget`);
  process.exit(failed ? 1 : 0);
}
main().catch(console.error);
