type CacheRecord = {
    value: unknown;
    expiresAt: number;
};

type CacheStore = Map<string, CacheRecord>;

declare global {
    var __matchHireRuntimeCache: CacheStore | undefined;
    var __matchHireRuntimeCacheOps: number | undefined;
}

const CLEANUP_INTERVAL = 200;
const MAX_ITEMS = 20_000;

type UpstashConfig = {
    url: string;
    token: string;
};

function getStore(): CacheStore {
    if (!globalThis.__matchHireRuntimeCache) {
        globalThis.__matchHireRuntimeCache = new Map<string, CacheRecord>();
    }
    return globalThis.__matchHireRuntimeCache;
}

function incrementOps() {
    globalThis.__matchHireRuntimeCacheOps = (globalThis.__matchHireRuntimeCacheOps || 0) + 1;
}

function maybeCleanup(now: number) {
    const store = getStore();
    const ops = globalThis.__matchHireRuntimeCacheOps || 0;
    if (ops % CLEANUP_INTERVAL !== 0 && store.size < MAX_ITEMS) return;

    for (const [key, record] of store.entries()) {
        if (record.expiresAt <= now) {
            store.delete(key);
        }
    }
}

function getUpstashConfig(): UpstashConfig | null {
    const url = String(process.env.UPSTASH_REDIS_REST_URL || '').trim();
    const token = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
    if (!url || !token) return null;
    return { url, token };
}

function prefixedKey(key: string): string {
    return `cache:${key}`;
}

async function upstashGet(key: string): Promise<string | null> {
    const config = getUpstashConfig();
    if (!config) return null;

    try {
        const response = await fetch(`${config.url}/get/${encodeURIComponent(prefixedKey(key))}`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${config.token}`,
            },
        });
        if (!response.ok) return null;
        const payload = await response.json() as { result?: unknown };
        if (typeof payload.result !== 'string') return null;
        return payload.result;
    } catch {
        return null;
    }
}

async function upstashSet(key: string, value: string, ttlSec: number): Promise<boolean> {
    const config = getUpstashConfig();
    if (!config) return false;

    try {
        const response = await fetch(`${config.url}/pipeline`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${config.token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify([
                ['SET', prefixedKey(key), value, 'EX', Math.max(1, Math.round(ttlSec))],
            ]),
        });
        if (!response.ok) return false;
        const payload = await response.json() as Array<{ result?: unknown; error?: string }>;
        return Array.isArray(payload) && payload.length > 0 && !payload[0]?.error;
    } catch {
        return false;
    }
}

async function upstashDelete(key: string): Promise<boolean> {
    const config = getUpstashConfig();
    if (!config) return false;

    try {
        const response = await fetch(`${config.url}/del/${encodeURIComponent(prefixedKey(key))}`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${config.token}`,
            },
        });
        return response.ok;
    } catch {
        return false;
    }
}

function parseJson<T>(raw: string): T | null {
    try {
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
    const trimmedKey = String(key || '').trim();
    if (!trimmedKey) return null;

    const fromRedis = await upstashGet(trimmedKey);
    if (fromRedis) {
        return parseJson<T>(fromRedis);
    }

    const now = Date.now();
    incrementOps();
    maybeCleanup(now);

    const store = getStore();
    const record = store.get(trimmedKey);
    if (!record) return null;
    if (record.expiresAt <= now) {
        store.delete(trimmedKey);
        return null;
    }

    return record.value as T;
}

export async function setCachedJson<T>(key: string, value: T, ttlSec: number): Promise<void> {
    const trimmedKey = String(key || '').trim();
    if (!trimmedKey) return;
    const safeTtlSec = Math.max(1, Math.round(ttlSec || 0));

    const serialized = JSON.stringify(value);
    const savedOnRedis = await upstashSet(trimmedKey, serialized, safeTtlSec);
    if (savedOnRedis) return;

    const now = Date.now();
    incrementOps();
    maybeCleanup(now);
    const store = getStore();
    store.set(trimmedKey, {
        value,
        expiresAt: now + (safeTtlSec * 1000),
    });
}

export async function deleteCachedJson(key: string): Promise<void> {
    const trimmedKey = String(key || '').trim();
    if (!trimmedKey) return;

    const deletedInRedis = await upstashDelete(trimmedKey);
    if (deletedInRedis) return;

    const store = getStore();
    store.delete(trimmedKey);
}

export async function getOrSetCachedJson<T>(
    key: string,
    ttlSec: number,
    loader: () => Promise<T>
): Promise<{ value: T; cacheHit: boolean }> {
    const cached = await getCachedJson<T>(key);
    if (cached !== null) {
        return { value: cached, cacheHit: true };
    }

    const fresh = await loader();
    await setCachedJson(key, fresh, ttlSec);
    return { value: fresh, cacheHit: false };
}
