import { pipeline, env } from '@xenova/transformers';
 
// Enforce single-thread execution (1 CPU Core constraint)
if (typeof process !== 'undefined' && process.env) {
  process.env.OMP_NUM_THREADS = '1';
  process.env.OPENBLAS_NUM_THREADS = '1';
  process.env.MKL_NUM_THREADS = '1';
  process.env.VECLIB_MAXIMUM_THREADS = '1';
  process.env.NUMEXPR_NUM_THREADS = '1';
}

if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
}

/**
 * Singleton class to hold the Hugging Face feature extraction pipeline so it's
 * only loaded once across the entire application lifecycle.
 */
class PipelineSingleton {
    static task = 'feature-extraction' as any;
    static model = 'Xenova/all-MiniLM-L6-v2';
    static instance: any = null;

    static async getInstance(progress_callback?: Function) {
        if (this.instance === null) {
            this.instance = await pipeline(this.task, this.model, { progress_callback });
        }
        return this.instance;
    }
}

/**
 * Returns a 384-dimensional vector embedding for a given text string using
 * Xenova/transformers local model execution. No external API calls are made.
 */
export async function getLocalEmbedding(text: string): Promise<number[]> {
    try {
        const extractor = await PipelineSingleton.getInstance();
        const output = await extractor(text, { pooling: 'mean', normalize: true });

        // Output.data is a Float32Array
        return Array.from(output.data);
    } catch (error) {
        console.error("Local embedding generation failed:", error);
        throw error;
    }
}

/**
 * Calculates the cosine similarity between two vectors.
 * Returns a score between -1 and 1 (1 being identical).
 */
export function calculateCosineSimilarity(vecA: number[], vecB: number[]): number {
    if (!vecA || !vecB || vecA.length === 0 || vecB.length === 0 || vecA.length !== vecB.length) {
        return 0; // Return 0 if vectors are invalid or mismatched
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }

    if (normA === 0 || normB === 0) {
        return 0;
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}
