// =====================================================================
// semantic-matcher.ts — local bi-encoder, no API key.
//
// P2 posture: STRICTLY LOCAL. The quantized e5-small (q8, ~118MB) is shipped
// under ./models/Xenova/multilingual-e5-small (see scripts/download_e5_model.sh);
// create() defaults to allowRemote=false, so inference never touches the
// network. Package: @xenova/transformers 2.17.2 (the one installed here).
//
// Role of this layer: RECALL HELPER. It finds evidence for job skills the
// text matcher missed. It never overrides the ontology; XGBoost decides how
// much to trust it (sem_* features).
// =====================================================================

export interface Embedder {
  /** kind matters for e5 models ("query: " vs "passage: " prefixes). Vectors must be L2-normalized. */
  embed(texts: string[], kind: 'query' | 'passage'): Promise<Float32Array[]>;
  readonly name: string;
}

// Starting points only — calibrate `simThreshold` on your Gold Set.
// (e5 cosines are compressed into ~0.7-1.0; MiniLM paraphrase spreads lower.)
export const MODEL_PRESETS: Record<string, { queryPrefix: string; passagePrefix: string; simThreshold: number }> = {
  'Xenova/multilingual-e5-small': { queryPrefix: 'query: ', passagePrefix: 'passage: ', simThreshold: 0.83 },
  'Xenova/paraphrase-multilingual-MiniLM-L12-v2': { queryPrefix: '', passagePrefix: '', simThreshold: 0.55 },
};

export class TransformersEmbedder implements Embedder {
  private extractor: any;
  readonly name: string;
  private preset: (typeof MODEL_PRESETS)[string];
  private constructor(extractor: any, name: string, preset: (typeof MODEL_PRESETS)[string]) {
    this.extractor = extractor; this.name = name; this.preset = preset;
  }

  static async create(opts: { model?: string; localModelPath?: string; allowRemote?: boolean; dtype?: 'q8' | 'fp32' } = {}) {
    const model = opts.model ?? 'Xenova/multilingual-e5-small';
    // dynamic import: this file still loads in tests where the package is not installed
    const { pipeline, env } = await import('@xenova/transformers');
    const dir = typeof __dirname !== 'undefined' ? __dirname : process.cwd();
    env.localModelPath = opts.localModelPath ?? `${dir}/models`;
    env.allowRemoteModels = opts.allowRemote ?? false;   // strict-local by default (P2)
    // @xenova/transformers 2.17.2: `quantized` picks model_quantized.onnx.
    const extractor = await pipeline('feature-extraction', model, { quantized: (opts.dtype ?? 'q8') !== 'fp32' });
    return new TransformersEmbedder(extractor, model, MODEL_PRESETS[model] ?? { queryPrefix: '', passagePrefix: '', simThreshold: 0.6 });
  }

  get simThreshold() { return this.preset.simThreshold; }

  async embed(texts: string[], kind: 'query' | 'passage'): Promise<Float32Array[]> {
    const prefix = kind === 'query' ? this.preset.queryPrefix : this.preset.passagePrefix;
    const out: Float32Array[] = [];
    for (let i = 0; i < texts.length; i += 32) {                         // small batches keep memory flat
      const batch = texts.slice(i, i + 32).map(t => prefix + t);
      const t = await this.extractor(batch, { pooling: 'mean', normalize: true });
      const dim = t.dims[1] as number;
      for (let r = 0; r < batch.length; r++) out.push(Float32Array.from((t.data as Float32Array).slice(r * dim, (r + 1) * dim)));
    }
    return out;
  }
}

/**
 * Local Ollama server (e.g. the one embeddings-v2.ts already calls on localhost:11434). Still no external key.
 * For Arabic/mixed CVs pick a MULTILINGUAL embedding model (as far as I know `bge-m3` is available on Ollama; check yours).
 */
export class OllamaEmbedder implements Embedder {
  readonly name: string;
  private model: string;
  private baseUrl: string;
  constructor(model: string, baseUrl = 'http://localhost:11434') { this.model = model; this.baseUrl = baseUrl; this.name = `ollama:${model}`; }
  async embed(texts: string[]): Promise<Float32Array[]> {
    const out: Float32Array[] = [];
    for (let i = 0; i < texts.length; i += 8) {
      const part = await Promise.all(texts.slice(i, i + 8).map(async prompt => {
        const r = await fetch(`${this.baseUrl}/api/embeddings`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: this.model, prompt }) });
        if (!r.ok) throw new Error(`ollama ${r.status}`);
        const v = Float32Array.from(((await r.json()) as { embedding: number[] }).embedding);
        const n = Math.hypot(...v) || 1;                                  // Ollama does not normalize
        return v.map(x => x / n);
      }));
      out.push(...part);
    }
    return out;
  }
}

/** Deterministic stub (char-trigram hashing). For tests/CI only — NOT semantically meaningful. */
export class HashEmbedder implements Embedder {
  readonly name = 'hash-256';
  async embed(texts: string[]): Promise<Float32Array[]> {
    return texts.map(t => {
      const v = new Float32Array(256);
      const s = ` ${t.toLowerCase()} `;
      for (let i = 0; i < s.length - 2; i++) {
        let h = 2166136261;
        for (const c of s.slice(i, i + 3)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
        v[(h >>> 0) % 256] += 1;
      }
      const n = Math.hypot(...v) || 1;
      return v.map(x => x / n);
    });
  }
}

const dot = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

export interface SemanticResult {
  meanMax: number;       // mean over missing skills of best cosine vs any CV segment
  maxMax: number;        // best single match
  fracAbove: number;     // share of missing skills with best cosine >= threshold
  evidence: { skill: string; sim: number; segment: string }[];   // explainability: which CV text supports it
}
const EMPTY: SemanticResult = { meanMax: 0, maxMax: 0, fracAbove: 0, evidence: [] };

export class SemanticMatcher {
  private cache = new Map<string, Float32Array>();
  private nodeVecs: { id: number; label: string; vec: Float32Array }[] = [];
  readonly simThreshold: number;

  private embedder: Embedder;
  constructor(embedder: Embedder, opts: { simThreshold?: number; maxSegments?: number; maxCacheEntries?: number } = {}) {
    this.embedder = embedder;
    this.simThreshold = opts.simThreshold ?? (embedder instanceof TransformersEmbedder ? embedder.simThreshold : 0.6);
    this.maxSegments = opts.maxSegments ?? 300;
    this.maxCacheEntries = opts.maxCacheEntries ?? 200_000;   // v3 runs embed ~29k unique texts; clearing mid-run would re-embed everything
  }
  private maxSegments: number;
  private maxCacheEntries: number;

  private async embedCached(texts: string[], kind: 'query' | 'passage'): Promise<Float32Array[]> {
    const todo = texts.filter(t => !this.cache.has(`${kind}|${t}`));
    if (todo.length) {
      const vecs = await this.embedder.embed(todo, kind);
      todo.forEach((t, i) => this.cache.set(`${kind}|${t}`, vecs[i]));
      if (this.cache.size > this.maxCacheEntries) this.cache.clear();   // crude bound (raised in P2; default now 200k)
    }
    return texts.map(t => this.cache.get(`${kind}|${t}`)!);
  }

  /** CV text -> lines and sentences (the "passages" we search in). */
  static segments(cvText: string, max = 300): string[] {
    const parts = cvText.split(/\r?\n|(?<=[.!?؟])\s+/).map(s => s.trim()).filter(s => s.length >= 4 && s.length <= 400);
    return [...new Set(parts)].slice(0, max);
  }

  /** For job skills NOT found textually: is there semantic evidence anywhere in the CV? */
  async scoreMissing(skills: { id: number; label: string }[], cvText: string): Promise<SemanticResult> {
    if (!skills.length) return EMPTY;
    const segs = SemanticMatcher.segments(cvText, this.maxSegments);
    if (!segs.length) return EMPTY;
    const [segVecs, skillVecs] = await Promise.all([this.embedCached(segs, 'passage'), this.embedCached(skills.map(s => s.label), 'query')]);
    const evidence: SemanticResult['evidence'] = [];
    let sum = 0, mx = 0, above = 0;
    skills.forEach((s, i) => {
      let best = -1, bi = 0;
      segVecs.forEach((v, j) => { const d = dot(skillVecs[i], v); if (d > best) { best = d; bi = j; } });
      sum += best; mx = Math.max(mx, best); if (best >= this.simThreshold) above++;
      evidence.push({ skill: s.label, sim: Number(best.toFixed(3)), segment: segs[bi] });
    });
    return { meanMax: sum / skills.length, maxMax: mx, fracAbove: above / skills.length, evidence };
  }

  // ---- map UNKNOWN terms to ontology nodes (suggestion only, goes to the review queue) ----
  async indexNodes(nodes: { id: number; label: string }[]) {
    const vecs = await this.embedCached(nodes.map(n => n.label), 'passage');
    this.nodeVecs = nodes.map((n, i) => ({ ...n, vec: vecs[i] }));
  }

  /** Top-2 margin rule (same idea as the ontology paper): ambiguous => no suggestion. */
  async suggestNode(term: string, minSim = this.simThreshold, minMargin = 0.03) {
    if (!this.nodeVecs.length) return null;
    const [q] = await this.embedCached([term], 'query');
    const ranked = this.nodeVecs.map(n => ({ id: n.id, label: n.label, sim: dot(q, n.vec) })).sort((a, b) => b.sim - a.sim);
    const [a, b] = ranked;
    return a && a.sim >= minSim && (!b || a.sim - b.sim >= minMargin) ? { nodeId: a.id, label: a.label, sim: a.sim } : null;
  }
}
