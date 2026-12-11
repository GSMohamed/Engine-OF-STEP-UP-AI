const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';

/**
 * Configure which embedding model to use.
 * Default is nomic-embed-text for large context sizes.
 * Alternative: bge-m3 for precise matches.
 */
const PRIMARY_EMBEDDING_MODEL = 'nomic-embed-text';
const FALLBACK_EMBEDDING_MODEL = 'bge-m3';

/**
 * Gets embeddings from the local Ollama instance.
 * This offloads the work to the Ollama GPU/Engine.
 */
export async function getEmbeddings(text: string): Promise<number[]> {
    if (!text || text.trim() === '') {
        // Return dummy embeddings (768 dimensions for Nomic)
        return new Array(768).fill(0.01);
    }

    const modelsToTry = [PRIMARY_EMBEDDING_MODEL, FALLBACK_EMBEDDING_MODEL];
    let lastError: Error | unknown = null;

    for (const model of modelsToTry) {
        try {
            const response = await fetch(`${OLLAMA_BASE_URL}/api/embeddings`, {
                method: 'POST',
                cache: 'no-store', // Prevent Next.js from caching local embeddings and causing SQLite compaction errors
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    model: model,
                    prompt: text,
                }),
                signal: AbortSignal.timeout(30000),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Ollama Embedding Failed [${response.status}] for model ${model}: ${errorText}`);
            }

            const data = await response.json();

            if (!data.embedding || !Array.isArray(data.embedding)) {
                throw new Error(`Invalid response format from Ollama for model ${model}`);
            }

            return data.embedding; // Successfully got embeddings
        } catch (error) {
            console.warn(`[Embeddings v2] Failed to generate embeddings with model ${model}:`, error instanceof Error ? error.message : error);
            lastError = error;
            // Continue to the next model if available
        }
    }

    // If all models failed, log the last error and return dummy embeddings
    console.error(`[Embeddings v2] All embedding models failed. Last error:`, lastError instanceof Error ? lastError.message : lastError);
    return new Array(768).fill(0.01);
}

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
