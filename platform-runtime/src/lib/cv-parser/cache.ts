import { createHash } from 'crypto';

const memoryCache = new Map<string, { result: unknown; ts: number }>();
const TTL_MS = 1000 * 60 * 60;

export function generateCacheKey(data: string): string {
    return createHash('sha256').update(data).digest('hex');
}

export function getFromCache<T>(key: string): T | null {
    const cached = memoryCache.get(key);
    if (!cached) return null;
    
    if (Date.now() - cached.ts > TTL_MS) {
        memoryCache.delete(key);
        return null;
    }
    
    return cached.result as T;
}

export function setInCache(key: string, result: unknown): void {
    memoryCache.set(key, { result, ts: Date.now() });
}
