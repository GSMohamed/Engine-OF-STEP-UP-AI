const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const PRIMARY_EMBEDDING_MODEL = 'nomic-embed-text';
const FALLBACK_EMBEDDING_MODEL = 'bge-m3';
const EMBEDDING_TIMEOUT = 120000; // 120 seconds for embedding generation

export async function isSemanticAvailable(): Promise<boolean> {
    return false;
}

async function getEmbedding(text: string): Promise<Float32Array | null> {
    return null;
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
    if (!a || !b || a.length !== b.length || a.length === 0) return 0;

    let dotProduct = 0.0;
    let normA = 0.0;
    let normB = 0.0;

    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }

    if (normA === 0 || normB === 0) return 0;

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

const embeddingCache = new Map<string, Float32Array>();
const MAX_CACHE_SIZE = 500;

async function getCachedEmbedding(text: string): Promise<Float32Array | null> {
    const key = text.toLowerCase().trim();
    if (embeddingCache.has(key)) return embeddingCache.get(key)!;

    const embedding = await getEmbedding(key);
    if (!embedding) return null;

    if (embeddingCache.size >= MAX_CACHE_SIZE) {
        const firstKey = embeddingCache.keys().next().value;
        if (firstKey !== undefined) embeddingCache.delete(firstKey);
    }
    embeddingCache.set(key, embedding);
    return embedding;
}

export async function getEmbeddings(text: string): Promise<number[]> {
  // DISABLED: Returning zeros to optimize speed as per distillation strategy
  return new Array(1024).fill(0);
}
export async function semanticSimilarity(a: string, b: string): Promise<number> {
    if (!a || !b) return -1;

    if (a.toLowerCase().trim() === b.toLowerCase().trim()) return 1;

    const [embA, embB] = await Promise.all([
        getCachedEmbedding(a),
        getCachedEmbedding(b),
    ]);

    if (!embA || !embB) return -1;
    return cosineSimilarity(embA, embB);
}

export async function batchSemanticSimilarity(
    candidates: string[],
    target: string,
): Promise<number[]> {
    const targetEmbedding = await getCachedEmbedding(target);
    if (!targetEmbedding) return candidates.map(() => -1);

    const candidateEmbeddings = await Promise.all(
        candidates.map((c) => getCachedEmbedding(c)),
    );

    return candidateEmbeddings.map((emb) => {
        if (!emb) return -1;
        return cosineSimilarity(emb, targetEmbedding);
    });
}
