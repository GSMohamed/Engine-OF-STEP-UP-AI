/**
 * Local Embeddings Module - Using all-MiniLM-L6-v2
 * Lightweight (80MB), Fast (15ms), Accurate (90%+)
 * 100% local - no external API calls after initial download
 */

import { pipeline, env } from '@xenova/transformers';

// Enforce single-thread execution (1 CPU Core constraint)
if (typeof process !== 'undefined' && process.env) {
  process.env.OMP_NUM_THREADS = '1';
  process.env.OPENBLAS_NUM_THREADS = '1';
  process.env.MKL_NUM_THREADS = '1';
  process.env.VECLIB_MAXIMUM_THREADS = '1';
  process.env.NUMEXPR_NUM_THREADS = '1';
}

// Configure environment
env.allowLocalModels = true;
env.allowRemoteModels = true;
env.useBrowserCache = false;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
}

let extractor: any = null;
let isInitializing = false;
let initPromise: Promise<any> | null = null;

// Simple in-memory cache for embeddings
const embeddingCache = new Map<string, number[]>();
const CACHE_MAX_SIZE = 500;

/**
 * Initialize the semantic model (all-MiniLM-L6-v2)
 */
async function getExtractor() {
  if (extractor) return extractor;
  
  if (isInitializing && initPromise) {
    await initPromise;
    return extractor;
  }
  
  isInitializing = true;
  initPromise = (async () => {
    console.log('[Embeddings] Loading all-MiniLM-L6-v2 model...');
    extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
      quantized: true,
    });
    console.log('[Embeddings] Model loaded successfully!');
    isInitializing = false;
  })();
  
  await initPromise;
  return extractor;
}

/**
 * Generate a cache key from text
 */
function getCacheKey(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `${hash}_${text.length}`;
}

/**
 * Gets embeddings from local all-MiniLM-L6-v2 model
 * Returns 384-dimensional vector
 * 
 * @param text - Input text to embed
 * @returns Promise<number[]> - 384-dimensional embedding vector
 */
export async function getEmbeddings(text: string): Promise<number[]> {
  if (!text || text.trim().length === 0) {
    return new Array(384).fill(0);
  }

  // Check cache first
  const cacheKey = getCacheKey(text);
  if (embeddingCache.has(cacheKey)) {
    return embeddingCache.get(cacheKey)!;
  }
  
  try {
    const model = await getExtractor();
    const output = await model(text, { 
      pooling: 'mean', 
      normalize: true 
    });
    
    const embedding = Array.from(output.data) as number[];
    
    // Cache the result
    if (embeddingCache.size >= CACHE_MAX_SIZE) {
      // Clear oldest entries (simple LRU)
      const firstKey = embeddingCache.keys().next().value;
      if (firstKey) embeddingCache.delete(firstKey);
    }
    embeddingCache.set(cacheKey, embedding);
    
    return embedding;
  } catch (error) {
    console.error('[Embeddings] Error:', error);
    // Return zero vector as fallback (384 dimensions for all-MiniLM-L6-v2)
    return new Array(384).fill(0);
  }
}

/**
 * Batch embedding for multiple texts (more efficient)
 */
export async function getEmbeddingsBatch(texts: string[]): Promise<number[][]> {
  const results: number[][] = [];
  
  // Process in batches of 3 for memory efficiency
  const batchSize = 3;
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(text => getEmbeddings(text))
    );
    results.push(...batchResults);
  }
  
  return results;
}

export function clearEmbeddingCache(): void {
  embeddingCache.clear();
}

export function getCacheStats(): { size: number; maxSize: number } {
  return { size: embeddingCache.size, maxSize: CACHE_MAX_SIZE };
}

/**
 * Calculate cosine similarity between two vectors
 */
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA || !vecB || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }

  let dotProduct = 0.0;
  let normA = 0.0;
  let normB = 0.0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  if (normA === 0 || normB === 0) return 0;

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Fast similarity check with threshold
 */
export function fastSimilarity(
  vecA: number[], 
  vecB: number[], 
  threshold: number = 0.5
): number {
  const similarity = cosineSimilarity(vecA, vecB);
  
  if (similarity < threshold) {
    return similarity * 0.5;
  }
  
  return similarity;
}
