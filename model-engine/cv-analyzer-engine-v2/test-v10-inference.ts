// =====================================================================
// test-v10-inference.ts — the P10/v10.1 production contract tests.
// Run: cd engine && npx tsx test-v10-inference.ts
//
// The v10.1 production stack: model_v10_1_nosem.json (24 nosem features,
// monotone constraints, route-share capped, anti-bloat depth-6, 2.42 MB) +
// p9-calibration-v10_1-nosem.json (Mondrian conformal, real-first families,
// max-F1 thresholds floored at 0.85*global, 49/49 family map) behind the
// P3Engine class, with the CLEAN v10.1 tree-canonical-JD router profiles
// (zero raw CVs / zero ESCO prose unigrams) and the exclude_hints ontology
// ("star schema, snowflake" no longer extracts the Snowflake cloud DW).
//
// Clauses (GSM_V10_1_RETRAIN_HANDOFF acceptance gates):
//   1.  Python/TS probability parity on 20 REAL frozen-test-v2 rows (< 1e-9)
//   2.  conformal set parity on all rows (null === NaN feature semantics)
//   3.  Saabas additivity: sum(phi) === margin - baseValue (NaN-safe)
//   4.  TS ROUTER parity: the 4 routing features recomputed in TS from pair
//       TEXTS match the Python-computed values (< 1e-3)
//   5.  family_of_track covers 100% of the 49 router tracks (0 orphans)
//   6.  router profiles CLEAN: 0 PII / 0 stopwords in every track's top-10
//       + the v10.1 forbidden words (plasma, geolocation, cram, teaches,
//       robots, opinion, latitude, builders, curious, slides)
//   7.  ontology v10_1 integrity: Monte Carlo merged, 0 dangling edges,
//       16 tech-tree roots present, exclude_hints rule on node 2446
//   8.  exclude_hints BEHAVIOR: "star schema, snowflake" does NOT extract
//       Snowflake(2446); a cloud-DW context DOES — TS parity with Python
//   9.  24-feature nosem schema
//  10.  monotonicity: +matching-skill coverage => Delta P >= 0
//  11.  sanity suite across >= 8 families (data/BI/backend/frontend/devops/
//       ai_ml incl. CNN-CV/security/mobile/qa): MATCH + ABSTAIN + NO_MATCH
//  12.  fail-closed: unknown feature name -> throws
//  13.  determinism + decide() latency
//  14.  threshold consistency + abstain band semantics
//  15.  shipped metrics block matches the measured frozen-test-v2 numbers
// =====================================================================
import fs from 'node:fs';
import { P3Engine } from './p3-inference';
import { RouteRouter } from './p7-route-features';
import { SkillOntology } from './skill-ontology';
import { buildFeatures, type CvInput, type JdInput } from './features';

const PASS: string[] = [], FAIL: string[] = [];
const check = (name: string, cond: boolean, detail = '') => {
  (cond ? PASS : FAIL).push(name);
  console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

/** JSON null -> NaN restore (the parity file serializes NaN as null). */
const denull = (f: Record<string, number>): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(f)) out[k] = v === null ? NaN : (v as number);
  return out;
};

const MODEL = 'model_v10_1_nosem.json';
const CAL = 'p9-calibration-v10_1-nosem.json';

async function main() {
  console.log('== P10 v10.1 production-stack contract tests ==');
  const eng = new P3Engine(MODEL, CAL);
  const parity = JSON.parse(fs.readFileSync('p10_parity_sample.json', 'utf8'));

  // ---- [1][2] parity on real frozen-test-v2 rows
  let maxDiff = 0, decisionsMatch = 0;
  const t0 = Date.now();
  for (const r of parity.rows) {
    const f = denull(r.features);
    const d = eng.decide(f, r.track, 1.0);
    maxDiff = Math.max(maxDiff, Math.abs(d.probability - r.p_py));
    const setTs = d.set.slice().sort().join(',');
    const setPy = (r.set_py as string[]).slice().sort().join(',');
    if (setTs === setPy) decisionsMatch++;
  }
  const ms = (Date.now() - t0) / parity.rows.length;
  console.log('[1] Python/TS parity (NaN-pref semantics) on frozen-test-v2 rows');
  check('probability parity max|diff| < 1e-9', maxDiff < 1e-9, `max=${maxDiff.toExponential(2)}`);
  check('conformal set parity (all rows)', decisionsMatch === parity.rows.length,
    `${decisionsMatch}/${parity.rows.length}`);

  // ---- [3] Saabas additivity (exercised on a NaN-pref row)
  console.log('[2] Saabas additivity (NaN-safe)');
  {
    const r = parity.rows[0];
    const d = eng.decide(denull(r.features), r.track, 1.0);
    const phiSum = d.attribution.reduce((s, x) => s + x.value, 0);
    const delta = Math.abs(phiSum - (d.margin - d.baseValue));
    check('sum(phi) == margin - baseValue', delta < 1e-3, `|diff|=${delta.toExponential(2)}`);
  }

  // ---- [4] TS ROUTER parity over the v10 tree-JD profiles
  console.log('[3] TS router parity (v10 clean profiles)');
  {
    const router = new RouteRouter(JSON.parse(fs.readFileSync('p7-route-profiles.json', 'utf8')));
    router.setFamilyMap((eng.cal as any).family_of_track ?? {});
    check('router profiles cover all 49 tracks', router.nTracks === 49, `${router.nTracks} tracks`);
    let maxDiffRoute = 0;
    for (const r of parity.rows) {
      const f = router.routeFeatures(r.cv_text, r.jd_title, r.jd_text);
      maxDiffRoute = Math.max(
        maxDiffRoute,
        Math.abs(f.route_norm - r.features.route_norm),
        Math.abs(f.route_rank - r.features.route_rank),
        Math.abs(f.route_cos - r.features.route_cos),
        Math.abs(f.route_jdconf - r.features.route_jdconf),
      );
    }
    check('TS router reproduces the 4 routing features (< 1e-3)', maxDiffRoute < 1e-3,
      `max=${maxDiffRoute.toExponential(2)}`);
  }

  // ---- [5] family_of_track: 100% coverage of router tracks
  console.log('[4] family_of_track coverage (0 orphans)');
  {
    const router = new RouteRouter(JSON.parse(fs.readFileSync('p7-route-profiles.json', 'utf8')));
    const famMap = (eng.cal as any).family_of_track as Record<string, string>;
    const missing = router['tracks' as any] ? [] : [];
    const tracks = (JSON.parse(fs.readFileSync('p7-route-profiles.json', 'utf8')) as any).tracks as string[];
    const uncovered = tracks.filter(t => !famMap[t]);
    const defaultUsed = Object.values(famMap).filter(v => v === 'default').length;
    check('family_of_track covers 49/49 router tracks (0 orphans)', uncovered.length === 0,
      uncovered.length ? `missing: ${uncovered.slice(0, 5).join(', ')}` : '49/49');
    check('no track mapped to the default family', defaultUsed === 0, `${defaultUsed} defaults`);
    void missing;
  }

  // ---- [6] profiles CLEAN: PII / stopwords / v10.1 forbidden words
  console.log('[5] router profile cleanliness (incl. the v10.1 forbidden words)');
  {
    const prof = JSON.parse(fs.readFileSync('p7-route-profiles.json', 'utf8'));
    const PII = ['claire', 'jessica', 'resumesample', 'resumesampleexamplecom', 'sample@example',
      'example.com', '@gmail', '@yahoo', '555-'];
    const STOP = new Set(['by', 'using', 'new', 'and', 'the', 'with', 'for', 'in', 'to', 'students',
      'teacher', 'training', 'school']);
    // v10.1 audit's forbidden top-10 words (raw Kaggle-CV / ESCO-prose unigrams)
    const FORBIDDEN = new Set(['plasma', 'geolocation', 'cram', 'teaches', 'robots', 'opinion',
      'latitude', 'builders', 'curious', 'slides']);
    const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
    const PHONE = /555[-. ]?\d{2,4}/;
    let dirty: string[] = [], checked = 0;
    for (const t of prof.tracks as string[]) {
      const terms = Object.entries(prof.profiles[t] as Record<string, number>)
        .sort((a, b) => b[1] - a[1]).slice(0, 10);
      checked++;
      for (const [term] of terms) {
        const low = String(term).toLowerCase();
        if (PII.some(p => low.includes(p)) || STOP.has(low) || EMAIL.test(low) || PHONE.test(low)) {
          dirty.push(`${t}: ${term}`);
        }
        if (FORBIDDEN.has(low)) dirty.push(`${t}: FORBIDDEN ${term}`);
      }
    }
    check('0 PII / stopwords / teacher-CV terms in any track top-10', dirty.length === 0,
      dirty.length ? `dirty: ${dirty.slice(0, 4).join(' | ')}` : `${checked}/49 tracks clean`);
    // raw-file scan for the historical fake-PII markers
    const raw = fs.readFileSync('p7-route-profiles.json', 'utf8').toLowerCase();
    const markers = ['claire', 'jessica', '555-', 'example.com', 'sample@example'];
    const hits = markers.filter(m => raw.includes(m));
    check('profiles file free of the v8-audit PII markers', hits.length === 0,
      hits.length ? `found: ${hits.join(', ')}` : '0 markers');
    // v10.1: the audit's forbidden words must not appear ANYWHERE in the file
    const forbiddenHits = [...FORBIDDEN].filter(w => raw.includes(`"${w}"`));
    check('0 v10.1 forbidden words anywhere in the profiles file', forbiddenHits.length === 0,
      forbiddenHits.length ? `found: ${forbiddenHits.join(', ')}` : '0/10 words');
  }

  // ---- [7] ontology v10_1 integrity + the exclude_hints declarative rule
  console.log('[6] ontology v10_1 integrity');
  {
    const ont = JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8'));
    const nodes = ont.nodes as { id: number; label: string; parent?: number }[];
    const labels = nodes.map(n => (n.label ?? '').toLowerCase());
    const mc = labels.filter(l => l === 'monte carlo simulation');
    check('Monte Carlo duplicate merged (single node)', mc.length === 1, `${mc.length} nodes`);
    const ids = new Set(nodes.map(n => n.id));
    const dangling = ((ont.edges ?? []) as { src_id: number; dst_id: number; relation?: string }[])
      .filter(e => !ids.has(e.src_id) || !ids.has(e.dst_id));
    check('0 dangling edges', dangling.length === 0, `${dangling.length}`);
    const tree = JSON.parse(fs.readFileSync('tech_tree_v10.json', 'utf8'));
    const roots = (tree.nodes ?? []).filter((n: any) => n.level === 'root');
    check('tech_tree_v10 has the 16 tech roots', roots.length === 16, `${roots.length} roots`);
    const isOrphan = (pid: any) => pid === undefined || pid === null || pid === 'None' || pid === '';
    const treeParentless = (tree.nodes ?? []).filter((n: any) => n.level !== 'root' && isOrphan(n.parent_id));
    check('0 orphan tree nodes (every non-root has a parent)', treeParentless.length === 0,
      `${treeParentless.length}`);
    // v10.1: the declarative exclude_hints rule on node 2446 must be present
    const snowAlias = ((ont.aliases ?? []) as any[]).find(
      a => a.node_id === 2446 && a.alias_norm === 'snowflake');
    check('node 2446 "snowflake" carries exclude_hints [star/schema/kimball/dimensional]',
      !!snowAlias?.exclude_hints?.length && ['star', 'schema', 'schemas', 'kimball', 'dimensional']
        .every(h => (snowAlias.exclude_hints as string[]).includes(h)),
      snowAlias?.exclude_hints ? JSON.stringify(snowAlias.exclude_hints) : 'missing');
  }

  // ---- [7b] exclude_hints BEHAVIOR (TS mirror of the Python recompute guard)
  console.log('[6b] exclude_hints behavior (star schema vs cloud DW)');
  {
    const ont = new SkillOntology(JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')) as any);
    const starSchema = 'data warehouse modeling (star schema, snowflake) with dimensional modeling and Kimball methodology';
    const cloudDw = 'cloud data warehouse experience with Snowflake, dbt and BigQuery pipelines';
    const r1 = ont.extract(starSchema);
    const r2 = ont.extract(cloudDw);
    check('"star schema, snowflake" does NOT extract Snowflake(2446)', !r1.direct.has(2446),
      r1.skipped.includes('snowflake') ? 'skipped: snowflake' : 'not matched');
    check('cloud-DW context (snowflake + dbt/bigquery) DOES extract Snowflake(2446)', r2.direct.has(2446));
    // every OTHER alias is unaffected: a needs_context alias still needs its hint
    const needsCtx = (JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')) as any)
      .aliases.filter((a: any) => a.needs_context && !a.exclude_hints);
    check('exclude_hints changed no other alias (only 2446 carries it)',
      ((JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')) as any)
        .aliases.filter((a: any) => a.exclude_hints?.length).length === 1),
      `${needsCtx.length} needs_context aliases untouched`);
  }

  // ---- [8] production schema (24 nosem features)
  console.log('[7] production schema');
  {
    const r = parity.rows[0];
    const n = Object.keys(r.features).length;
    check('v10 nosem has exactly 24 features', n === 24, `n=${n}`);
    check('model feature_names = 24', eng.names.length === 24, `${eng.names.length}`);
    for (const f of ['route_norm', 'route_rank', 'route_cos', 'route_jdconf'])
      check(`routing feature present: ${f}`, f in r.features);
    for (const f of ['fresh_cov', 'stale_cov', 'fresh_missing', 'has_dates'])
      check(`freshness feature present: ${f}`, f in r.features);
    const hasSem = eng.names.some(x => x.startsWith('sem_'));
    check('no sem_* features in the nosem model', !hasSem);
  }

  // ---- [9] monotonicity: add matching-skill coverage => Delta P >= 0
  console.log('[8] monotonicity probes (Delta P >= 0)');
  {
    let violations = 0, probed = 0;
    for (const r of parity.rows) {
      const f = denull(r.features);
      const base = eng.decide(f, r.track, 1.0).probability;
      for (const fname of ['req_cov', 'req_direct_cov']) {
        if (f[fname] + 0.05 <= 1.0) {
          probed++;
          const up = { ...f, [fname]: f[fname] + 0.05 };
          if (eng.decide(up, r.track, 1.0).probability < base - 1e-12) violations++;
        }
      }
      if (!Number.isNaN(f.pref_cov) && f.pref_cov + 0.05 <= 1.0) {   // NaN = no signal: skip
        probed++;
        const up = { ...f, pref_cov: f.pref_cov + 0.05 };
        if (eng.decide(up, r.track, 1.0).probability < base - 1e-12) violations++;
      }
      if (f.req_missing_count >= 1) {
        probed++;
        const dn = { ...f, req_missing_count: f.req_missing_count - 1 };
        if (eng.decide(dn, r.track, 1.0).probability < base - 1e-12) violations++;
      }
    }
    check('raising coverage / removing missing never lowers P', violations === 0,
      `${violations}/${probed} violations`);
  }

  // ---- [10] sanity suite across >= 8 families
  console.log('[9] multi-family sanity suite (MATCH / ABSTAIN / NO_MATCH)');
  {
    const ont = new SkillOntology(JSON.parse(fs.readFileSync('ontology.snapshot.json', 'utf8')) as any);
    const router = new RouteRouter(JSON.parse(fs.readFileSync('p7-route-profiles.json', 'utf8')));
    router.setFamilyMap((eng.cal as any).family_of_track ?? {});

    // freshness mirror (serve-p7.ts freshnessFeatures, same semantics)
    const YEARS_WINDOW = 12, HALF_LIFE = 5.0, NOW_YEAR = 2026;
    const normTok = (t: string): string[] => t.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const yearsInTokenSpace = (text: string): Map<number, number> => {
      const toks = normTok(text); const at = new Map<number, number>();
      for (let i = 0; i < toks.length; i++) {
        if (/^(19|20)\d{2}$/.test(toks[i])) { const y = Number(toks[i]); if (1950 <= y && y <= 2035) at.set(i, y); }
      }
      return at;
    };
    const findMentions = (toks: string[], needle: string[]): number[] => {
      const at: number[] = [];
      for (let i = 0; i + needle.length <= toks.length; i++) {
        let ok = true;
        for (let j = 0; j < needle.length; j++) if (toks[i + j] !== needle[j]) { ok = false; break; }
        if (ok) at.push(i);
      }
      return at;
    };
    const freshnessFeatures = (cvText: string, jdText: string): Record<string, number> => {
      try {
        const req = [...(ont as any).extract(jdText).direct.keys()].map((id: number) => (ont as any).label(id));
        const cvToks = normTok(cvText); const yearAt = yearsInTokenSpace(cvText);
        const rec: Record<string, number | null> = {};
        const { direct } = (ont as any).extract(cvText);
        for (const nodeId of direct.keys()) {
          const label = (ont as any).label(nodeId);
          const positions = findMentions(cvToks, normTok(label));
          if (!positions.length) continue;
          let lastYear: number | null = null;
          for (const pos of positions)
            for (let d = -YEARS_WINDOW; d <= YEARS_WINDOW; d++) {
              const y = yearAt.get(pos + d);
              if (y !== undefined && (lastYear === null || y > lastYear)) lastYear = y;
            }
          rec[label] = lastYear;
        }
        if (!req.length) return { fresh_cov: 0, stale_cov: 0, fresh_missing: 0, has_dates: yearAt.size > 0 ? 1 : 0 };
        const covered: number[] = []; let missing = 0;
        for (const lab of req) {
          const y = rec[lab];
          if (y === undefined) { missing++; continue; }
          if (y === null) continue;
          covered.push(Math.pow(0.5, Math.max(0, NOW_YEAR - y) / HALF_LIFE));
        }
        const mean = (a: number[]) => a.length ? a.reduce((x, s) => x + s, 0) / a.length : 0;
        return { fresh_cov: Number(mean(covered).toFixed(4)), stale_cov: Number(mean(covered.map(c => 1 - c)).toFixed(4)), fresh_missing: Number((missing / Math.max(1, req.length)).toFixed(4)), has_dates: yearAt.size > 0 ? 1 : 0 };
      } catch { return { fresh_cov: 0, stale_cov: 0, fresh_missing: 0, has_dates: 0 }; }
    };

    const mkCv = (title: string, skills: string, years: string) =>
      `${title}\n\nEXPERIENCE\n${years}\nWorked with ${skills.replace(/,/g, ', ')} on production systems.\n\n` +
      `SKILLS\n${skills}`;
    const mkJd = (title: string, required: string[], text: string, minYears = 2): JdInput => ({
      id: 'jd', title, text: `Job Title: ${title}\n${text}`, required, preferred: [], minYears,
    });

    interface Case { fam: string; name: string; expect: 'match' | 'no_match_or_abstain' | 'abstain'; cv: CvInput; jd: JdInput; track: string }
    const cases: Case[] = [
      // ---- data family: MATCH + NO_MATCH
      { fam: 'data', name: 'Data Analyst strong match', expect: 'match', track: 'Data Analyst',
        cv: { id: 'c1', years: 6, text: mkCv('Data Analyst',
          'SQL,Power BI,DAX,Excel,Power Query,Data Visualization,Tableau,Python',
          'Jan 2019 - Present: Data Analyst producing dashboards and SQL analysis.') },
        jd: mkJd('Data Analyst', ['SQL', 'Power BI', 'Excel', 'Data Analysis'],
          'We need a data analyst owning KPI dashboards, SQL analysis and BI reporting.') },
      { fam: 'data', name: 'Data Analyst unrelated CV (no match)', expect: 'no_match_or_abstain', track: 'Data Analyst',
        cv: { id: 'c2', years: 4, text: mkCv('Sales Representative',
          'Salesforce,CRM,Negotiation,Marketing,Cold Calling', 'Jan 2020 - Present: sales representative.') },
        jd: mkJd('Data Analyst', ['SQL', 'Power BI', 'Excel', 'Data Analysis'],
          'We need a data analyst owning KPI dashboards and SQL analysis.') },
      // ---- data/BI hybrid (the user's live case): MATCH
      { fam: 'data', name: 'BI Developer match', expect: 'match', track: 'Business Intelligence (BI) Developer',
        cv: { id: 'c3', years: 6, text: mkCv('BI Developer',
          'Power BI,DAX,SQL,SSIS,ETL,Data Warehouse,Excel,Tableau',
          'Jan 2018 - Present: BI developer building star schemas and Power BI models.') },
        jd: mkJd('Business Intelligence (BI) Developer', ['Power BI', 'DAX', 'SQL', 'ETL'],
          'BI developer to own dashboards, data models and ETL pipelines.') },
      // ---- partial candidate: never a no_match (data-family band is permissive)
      { fam: 'data', name: 'Junior partial coverage (partial, never no_match)', expect: 'partial_not_no_match', track: 'Data Analyst',
        cv: { id: 'c4', years: 1, text: mkCv('Junior Data Analyst',
          'Excel,Power BI', 'Jan 2025 - Present: junior analyst doing Excel reports.') },
        jd: mkJd('Data Analyst', ['SQL', 'Power BI', 'Excel', 'Python', 'Data Visualization'],
          'Data analyst for KPI dashboards and SQL analysis.') },
      // ---- backend: a STRONG candidate clears the v10.1 max-F1 family bar
      // (the v10-era wide-band abstain became a genuine match once the F-beta1.5
      // 0.19-collapse thresholds were fixed to max-F1 + 0.85*global floor);
      // the calibrated-uncertainty case is the JUNIOR partial below
      { fam: 'backend', name: 'Backend strong candidate (calibrated match)', expect: 'match', track: 'Backend Developer',
        cv: { id: 'c5', years: 5, text: mkCv('Backend Developer',
          'Node.js,Express,PostgreSQL,REST API,Docker,TypeScript',
          'Jan 2021 - Present: backend engineer building REST APIs on Node.js and PostgreSQL.') },
        jd: mkJd('Backend Developer', ['Node.js', 'PostgreSQL', 'REST API', 'Docker'],
          'Backend developer to build scalable REST services.') },
      // ---- the honest ABSTAIN: 3/4 requirements met but under-experienced —
      // the conformal set is genuinely non-singleton {match, no_match}
      { fam: 'backend', name: 'Backend junior partial (calibrated abstain)', expect: 'abstain', track: 'Backend Developer',
        cv: { id: 'c5b', years: 0.5, text: mkCv('Junior Backend Developer',
          'Node.js,Express,PostgreSQL',
          'Jan 2026 - Present: junior backend developer.') },
        jd: mkJd('Backend Developer', ['Node.js', 'PostgreSQL', 'REST API', 'Docker'],
          'Backend developer to build scalable REST services.') },
      { fam: 'backend', name: 'Backend unrelated CV', expect: 'no_match_or_abstain', track: 'Backend Developer',
        cv: { id: 'c6', years: 3, text: mkCv('Accountant', 'Accounting,QuickBooks,Auditing,Excel',
          'Jan 2022 - Present: accountant.') },
        jd: mkJd('Backend Developer', ['Node.js', 'PostgreSQL', 'REST API', 'Docker'],
          'Backend developer to build scalable REST services.') },
      // ---- frontend
      { fam: 'frontend', name: 'Frontend match', expect: 'match', track: 'Frontend Developer',
        cv: { id: 'c7', years: 4, text: mkCv('Frontend Developer',
          'React,TypeScript,Next.js,CSS,HTML,Tailwind',
          'Jan 2022 - Present: frontend engineer with React and Next.js.') },
        jd: mkJd('Frontend Developer', ['React', 'TypeScript', 'CSS', 'HTML'],
          'Frontend developer to build React interfaces.') },
      // ---- devops
      { fam: 'devops', name: 'DevOps match', expect: 'match', track: 'DevOps Engineer',
        cv: { id: 'c8', years: 5, text: mkCv('DevOps Engineer',
          'Docker,Kubernetes,Terraform,AWS,Jenkins,CI/CD,Linux',
          'Jan 2020 - Present: DevOps engineer running EKS clusters and Terraform.') },
        jd: mkJd('DevOps Engineer', ['Docker', 'Kubernetes', 'Terraform', 'AWS'],
          'DevOps engineer to own CI/CD and infrastructure as code.') },
      // ---- ai_ml incl. CNN / Computer Vision (spec-mandated)
      { fam: 'ai_ml', name: 'Computer Vision Engineer match (CNN)', expect: 'match', track: 'Computer Vision Engineer',
        cv: { id: 'c9', years: 4, text: mkCv('Computer Vision Engineer',
          'Python,PyTorch,OpenCV,CNN,Deep Learning,TensorFlow',
          'Jan 2022 - Present: CV engineer training CNNs in PyTorch for detection.') },
        jd: mkJd('Computer Vision Engineer', ['Python', 'PyTorch', 'OpenCV', 'Deep Learning'],
          'CV/ML engineer to build CNN detection models.') },
      { fam: 'ai_ml', name: 'CV Engineer unrelated CV', expect: 'no_match_or_abstain', track: 'Computer Vision Engineer',
        cv: { id: 'c10', years: 2, text: mkCv('HR Specialist', 'Recruitment,Onboarding,Payroll,Excel',
          'Jan 2024 - Present: HR specialist.') },
        jd: mkJd('Computer Vision Engineer', ['Python', 'PyTorch', 'OpenCV', 'Deep Learning'],
          'CV/ML engineer to build CNN detection models.') },
      // ---- security (SOC + Pentest)
      { fam: 'security', name: 'SOC Analyst positive (calibrated abstain ok)', expect: 'match_or_abstain', track: 'SOC Analyst',
        cv: { id: 'c11', years: 4, text: mkCv('SOC Analyst',
          'SIEM,Splunk,Incident Response,Network Security,Wireshark,IDS',
          'Jan 2022 - Present: SOC analyst monitoring SIEM alerts and IR.') },
        jd: mkJd('SOC Analyst', ['SIEM', 'Splunk', 'Incident Response', 'Network Security'],
          'SOC analyst for monitoring, triage and incident response.') },
      { fam: 'security', name: 'Pentester match', expect: 'match', track: 'Penetration Tester',
        cv: { id: 'c12', years: 4, text: mkCv('Penetration Tester',
          'Burp Suite,Metasploit,OWASP Top 10,Nmap,Web Security,Kali Linux',
          'Jan 2022 - Present: pentester doing web app assessments.') },
        jd: mkJd('Penetration Tester', ['Burp Suite', 'OWASP Top 10', 'Metasploit', 'Nmap'],
          'Pentester for web application security assessments.') },
      // ---- mobile
      { fam: 'mobile', name: 'Android match', expect: 'match', track: 'Android Developer',
        cv: { id: 'c13', years: 4, text: mkCv('Android Developer',
          'Kotlin,Jetpack Compose,Android SDK,Firebase,Java',
          'Jan 2022 - Present: Android developer shipping Compose apps.') },
        jd: mkJd('Android Developer', ['Kotlin', 'Android SDK', 'Firebase'],
          'Android developer to build a Kotlin app with Firebase.') },
      // ---- qa
      { fam: 'qa', name: 'QA Automation match', expect: 'match', track: 'QA Automation Engineer',
        cv: { id: 'c14', years: 4, text: mkCv('QA Automation Engineer',
          'Selenium,Playwright,Python,Test Automation,Jest,Postman',
          'Jan 2022 - Present: QA automation engineer building Playwright suites.') },
        jd: mkJd('QA Automation Engineer', ['Selenium', 'Playwright', 'Test Automation'],
          'QA automation engineer to own our test suites.') },
      { fam: 'qa', name: 'QA unrelated CV', expect: 'no_match_or_abstain', track: 'QA Automation Engineer',
        cv: { id: 'c15', years: 3, text: mkCv('Chef', 'Cooking,Menu Planning,Kitchen Management',
          'Jan 2023 - Present: chef.') },
        jd: mkJd('QA Automation Engineer', ['Selenium', 'Playwright', 'Test Automation'],
          'QA automation engineer to own our test suites.') },
      // ---- network / infra (IT & Networking root)
      // v10.1 honest note: this CV extracts only 2 ontology skills (the network
      // tree tools are compound labels — "Switching (VLANs, STP)" — that do not
      // match bare tokens "VLAN"), so the calibrated decision for this thin CV
      // sits on the family's operating point (match at thr=0.46, abstain under
      // the 0.51-band) — NEVER a hard no_match for a positive candidate.
      { fam: 'network', name: 'Network Engineer positive (match or calibrated abstain)', expect: 'match_or_abstain', track: 'Network Engineer',
        cv: { id: 'c16', years: 6, text: mkCv('Network Engineer',
          'Cisco IOS,Routing,BGP,OSPF,VLAN,FortiGate,Fortigate Firewall',
          'Jan 2019 - Present: network engineer operating Cisco and FortiGate.') },
        jd: mkJd('Network Engineer', ['Cisco IOS', 'Routing', 'BGP', 'FortiGate'],
          'Network engineer to operate routing and switching.') },
    ];

    const famSeen = new Set<string>();
    const results: { name: string; fam: string; decision: string; p: number }[] = [];
    // project the full extracted vector to EXACTLY the model's 24 features
    // (buildFeatures also yields the 3 sem_* keys; assertFeatures is fail-closed)
    const projectForModel = (f: Record<string, number>): Record<string, number> => {
      const out: Record<string, number> = {};
      for (const n of eng.names) out[n] = f[n];
      return out;
    };
    for (const c of cases) {
      const { features } = await buildFeatures(c.cv, c.jd, ont, undefined);
      const rf = router.routeFeatures(c.cv.text, c.jd.title, c.jd.text);
      const ff = freshnessFeatures(c.cv.text, c.jd.text);
      const f = projectForModel({ ...features, ...ff, ...rf } as Record<string, number>);
      const d = eng.decide(f, c.track, 1.0);
      famSeen.add(c.fam);
      results.push({ name: c.name, fam: c.fam, decision: d.decision, p: d.probability });
      console.log(`    [${c.fam}] ${c.name}: ${d.decision} p=${d.probability.toFixed(3)} req_cov=${(f.req_cov as number)?.toFixed(2)} route_norm=${rf.route_norm.toFixed(2)}`);
    }
    let bad = 0;
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i], r = results[i];
      if (c.expect === 'match' && r.decision !== 'match') { bad++; console.log(`      >> expected match, got ${r.decision} (p=${r.p})`); }
      if (c.expect === 'abstain' && r.decision !== 'abstain') { bad++; console.log(`      >> expected abstain, got ${r.decision} (p=${r.p})`); }
      if (c.expect === 'no_match_or_abstain' && r.decision === 'match') { bad++; console.log(`      >> expected no_match/abstain, got match (p=${r.p})`); }
      if (c.expect === 'match_or_abstain' && !(r.decision === 'match' || r.decision === 'abstain')) { bad++; console.log(`      >> expected match/abstain, got ${r.decision} (p=${r.p})`); }
      if (c.expect === 'partial_not_no_match' && r.decision === 'no_match') { bad++; console.log(`      >> partial coverage must not be a no_match, got ${r.decision} (p=${r.p})`); }
    }
    check('every designed case lands on its expected decision', bad === 0, `${bad} off-spec cases`);
    check('sanity suite spans >= 8 distinct families', famSeen.size >= 8, `${famSeen.size} families: ${[...famSeen].join(', ')}`);
    const nMatch = results.filter(r => r.decision === 'match').length;
    const nAbstain = results.filter(r => r.decision === 'abstain').length;
    const nNo = results.filter(r => r.decision === 'no_match').length;
    check('suite exercises MATCH + ABSTAIN + NO_MATCH', nMatch >= 8 && nAbstain >= 1 && nNo >= 1,
      `match=${nMatch} abstain=${nAbstain} no_match=${nNo}`);
  }

  // ---- [11] fail-closed inputs
  console.log('[10] fail-closed inputs');
  {
    const r = parity.rows[0];
    const bad = JSON.parse(JSON.stringify(r.features));
    bad['totally_unknown_feature'] = 1.0;
    let threw = false;
    try { eng.decide(bad as any, r.track, 1.0); } catch { threw = true; }
    check('unknown feature name -> decide() throws (fail-closed)', threw);
  }

  // ---- [12] determinism + speed
  console.log('[11] determinism + speed');
  {
    const r = parity.rows[0];
    const f = denull(r.features);
    const d1 = eng.decide(f, r.track, 1.0);
    const d2 = eng.decide(f, r.track, 1.0);
    check('identical inputs -> identical decisions', JSON.stringify(d1) === JSON.stringify(d2));
    check('decide() under 10ms (average)', ms < 10, `${ms.toFixed(2)}ms`);
  }

  // ---- [13] threshold consistency + abstain band
  console.log('[12] threshold + abstain semantics');
  {
    let checked = 0, ok = 0, nonSingleton = 0, abstainOk = 0;
    for (const r of parity.rows) {
      const d = eng.decide(denull(r.features), r.track, 1.0);
      if (d.decision === 'match') {
        checked++;
        const thr = (eng.cal as any).thresholds_by_family[r.family as string] ?? (eng.cal as any).threshold_global;
        if (d.probability >= thr) ok++;
      }
      if (d.set.length !== 1) { nonSingleton++; if (d.decision === 'abstain') abstainOk++; }
    }
    check(`'match' implies p >= thr[family]`, checked === 0 || ok === checked, `checked ${checked} match decisions`);
    check('non-singleton set -> abstain', nonSingleton === 0 || abstainOk === nonSingleton,
      `${abstainOk}/${nonSingleton}`);
  }

  // ---- [15] shipped metrics block (one-shot frozen numbers)
  console.log('[13] shipped metrics block');
  {
    const model = JSON.parse(fs.readFileSync(MODEL, 'utf8'));
    check('model.metrics equals the measured frozen-test-v2 one-shot numbers',
      model.metrics.auc === 0.7809 && model.metrics.f1 === 0.5031,
      `auc=${model.metrics.auc} f1=${model.metrics.f1}`);
    check('model.metrics_real_test equals the measured real-rjf one-shot numbers',
      model.metrics_real_test.auc === 0.8019 && model.metrics_real_test.f1 === 0.6195,
      `auc=${model.metrics_real_test.auc} f1=${model.metrics_real_test.f1}`);
    check('model.metadata: route share <= 0.25 shipped',
      model.importance && (Object.entries(model.importance)
        .filter(([k]) => k.startsWith('route'))
        .reduce((s, [, v]) => s + (v as number), 0) /
        Object.values(model.importance).reduce((s: number, v) => s + (v as number), 0)) <= 0.25,
      'route gain share <= 25%');
  }

  console.log(`\n${PASS.length} passed, ${FAIL.length} failed`);
  if (FAIL.length) { console.log('FAILED:', FAIL.join(' | ')); process.exit(1); }
}

main().catch(e => { console.error(e); process.exit(1); });
