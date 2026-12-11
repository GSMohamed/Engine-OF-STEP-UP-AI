import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';

type LogLevel = 'info' | 'warn' | 'error';

type RequestContext = {
    requestId: string;
    method: string;
    path: string;
    startedAt: number;
};

type EndpointTelemetryBucket = {
    key: string;
    path: string;
    method: string;
    totalRequests: number;
    successCount: number;
    errorCount: number;
    fallbackCount: number;
    avgDurationMs: number;
    p95DurationMs: number;
    maxDurationMs: number;
    lastStatus: number | null;
    lastError: string | null;
    lastFallbackReason: string | null;
    lastSeenAt: string;
    statusCounts: Record<string, number>;
    recentDurations: number[];
};

type ObservabilitySnapshot = {
    generatedAt: string;
    uptimeSeconds: number;
    totals: {
        totalRequests: number;
        successCount: number;
        errorCount: number;
        fallbackCount: number;
        errorRatePercent: number;
        fallbackRatePercent: number;
        avgDurationMs: number;
    };
    recentErrors: Array<{
        ts: string;
        path: string;
        method: string;
        status: number | null;
        message: string;
    }>;
    endpoints: Array<{
        key: string;
        path: string;
        method: string;
        totalRequests: number;
        successCount: number;
        errorCount: number;
        fallbackCount: number;
        errorRatePercent: number;
        fallbackRatePercent: number;
        avgDurationMs: number;
        p95DurationMs: number;
        maxDurationMs: number;
        lastStatus: number | null;
        lastError: string | null;
        lastFallbackReason: string | null;
        lastSeenAt: string;
        statusCounts: Record<string, number>;
    }>;
};

const telemetryStore = {
    startedAt: Date.now(),
    totalRequests: 0,
    successCount: 0,
    errorCount: 0,
    fallbackCount: 0,
    sumDurationMs: 0,
    buckets: new Map<string, EndpointTelemetryBucket>(),
    recentErrors: [] as Array<{
        ts: string;
        path: string;
        method: string;
        status: number | null;
        message: string;
    }>,
};

const MAX_RECENT_DURATIONS = 300;
const MAX_RECENT_ERRORS = 60;

function safeStringify(value: unknown): string {
    try {
        return JSON.stringify(value);
    } catch {
        return '{"error":"failed_to_serialize_log_payload"}';
    }
}

function writeLog(level: LogLevel, event: string, payload: Record<string, unknown>) {
    const line = safeStringify({
        ts: new Date().toISOString(),
        level,
        event,
        ...payload,
    });

    if (level === 'error') {
        console.error(line);
        return;
    }
    if (level === 'warn') {
        console.warn(line);
        return;
    }
    console.info(line);
}

function toLowerText(value: unknown): string {
    return String(value || '').trim().toLowerCase();
}

function parseFallbackMeta(meta: Record<string, unknown>): { isFallback: boolean; reason: string | null } {
    const explicitFallback = meta.fallback === true;
    const provider = toLowerText(meta.provider);
    const aiStatus = toLowerText(meta.aiStatus);
    const reason = String(meta.aiErrorCode || meta.fallbackReason || meta.reason || '').trim() || null;
    const impliedFallback = provider === 'fallback' || aiStatus === 'error';
    return {
        isFallback: explicitFallback || impliedFallback,
        reason,
    };
}

function toStatusCode(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return Math.max(100, Math.min(599, Math.round(value)));
    }
    if (typeof value === 'string') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
            return Math.max(100, Math.min(599, Math.round(parsed)));
        }
    }
    return null;
}

function computeP95(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    return Math.round(sorted[index]);
}

function getBucket(path: string, method: string): EndpointTelemetryBucket {
    const key = `${method.toUpperCase()} ${path}`;
    const existing = telemetryStore.buckets.get(key);
    if (existing) return existing;

    const created: EndpointTelemetryBucket = {
        key,
        path,
        method: method.toUpperCase(),
        totalRequests: 0,
        successCount: 0,
        errorCount: 0,
        fallbackCount: 0,
        avgDurationMs: 0,
        p95DurationMs: 0,
        maxDurationMs: 0,
        lastStatus: null,
        lastError: null,
        lastFallbackReason: null,
        lastSeenAt: new Date().toISOString(),
        statusCounts: {},
        recentDurations: [],
    };
    telemetryStore.buckets.set(key, created);
    return created;
}

function observeRequest(args: {
    ctx: RequestContext;
    status: number | null;
    durationMs: number;
    ok: boolean;
    fallback?: boolean;
    fallbackReason?: string | null;
    errorMessage?: string;
}) {
    const bucket = getBucket(args.ctx.path, args.ctx.method);

    telemetryStore.totalRequests += 1;
    telemetryStore.sumDurationMs += args.durationMs;
    if (args.ok) telemetryStore.successCount += 1;
    else telemetryStore.errorCount += 1;
    if (args.fallback) telemetryStore.fallbackCount += 1;

    bucket.totalRequests += 1;
    if (args.ok) bucket.successCount += 1;
    else bucket.errorCount += 1;
    if (args.fallback) {
        bucket.fallbackCount += 1;
        if (args.fallbackReason) {
            bucket.lastFallbackReason = args.fallbackReason;
        }
    }
    bucket.avgDurationMs = Math.round(
        ((bucket.avgDurationMs * (bucket.totalRequests - 1)) + args.durationMs) / bucket.totalRequests,
    );
    bucket.maxDurationMs = Math.max(bucket.maxDurationMs, Math.round(args.durationMs));

    bucket.recentDurations.push(Math.round(args.durationMs));
    if (bucket.recentDurations.length > MAX_RECENT_DURATIONS) {
        bucket.recentDurations.shift();
    }
    bucket.p95DurationMs = computeP95(bucket.recentDurations);

    bucket.lastStatus = args.status;
    bucket.lastSeenAt = new Date().toISOString();
    if (args.status !== null) {
        const statusKey = String(args.status);
        bucket.statusCounts[statusKey] = (bucket.statusCounts[statusKey] || 0) + 1;
    }

    if (!args.ok && args.errorMessage) {
        bucket.lastError = args.errorMessage;
        telemetryStore.recentErrors.unshift({
            ts: new Date().toISOString(),
            path: args.ctx.path,
            method: args.ctx.method.toUpperCase(),
            status: args.status,
            message: args.errorMessage,
        });
        if (telemetryStore.recentErrors.length > MAX_RECENT_ERRORS) {
            telemetryStore.recentErrors.pop();
        }
    }
}

export function createRequestContext(request: Request): RequestContext {
    const requestId = request.headers.get('x-request-id') || randomUUID();
    const url = new URL(request.url);
    return {
        requestId,
        method: request.method,
        path: url.pathname,
        startedAt: Date.now(),
    };
}

export function logRequestStart(ctx: RequestContext, meta: Record<string, unknown> = {}) {
    writeLog('info', 'api.request.start', {
        requestId: ctx.requestId,
        method: ctx.method,
        path: ctx.path,
        ...meta,
    });
}

export function logRequestSuccess(ctx: RequestContext, meta: Record<string, unknown> = {}) {
    const durationMs = Math.max(0, Date.now() - ctx.startedAt);
    const status = toStatusCode(meta.status);
    const fallbackMeta = parseFallbackMeta(meta);
    observeRequest({
        ctx,
        status,
        durationMs,
        ok: true,
        fallback: fallbackMeta.isFallback,
        fallbackReason: fallbackMeta.reason,
    });

    writeLog('info', 'api.request.success', {
        requestId: ctx.requestId,
        method: ctx.method,
        path: ctx.path,
        durationMs,
        ...meta,
    });
}

export function logRequestError(
    ctx: RequestContext,
    error: unknown,
    meta: Record<string, unknown> = {},
) {
    const durationMs = Math.max(0, Date.now() - ctx.startedAt);
    const status = toStatusCode(meta.status);
    const errorMessage = error instanceof Error ? error.message : String(error);

    observeRequest({
        ctx,
        status,
        durationMs,
        ok: false,
        errorMessage,
    });

    writeLog('error', 'api.request.error', {
        requestId: ctx.requestId,
        method: ctx.method,
        path: ctx.path,
        durationMs,
        error: errorMessage,
        ...meta,
    });
}

export function getObservabilitySnapshot(): ObservabilitySnapshot {
    const endpoints = Array.from(telemetryStore.buckets.values())
        .map((bucket) => ({
            key: bucket.key,
            path: bucket.path,
            method: bucket.method,
            totalRequests: bucket.totalRequests,
            successCount: bucket.successCount,
            errorCount: bucket.errorCount,
            fallbackCount: bucket.fallbackCount,
            errorRatePercent: bucket.totalRequests > 0
                ? Math.round((bucket.errorCount / bucket.totalRequests) * 100)
                : 0,
            fallbackRatePercent: bucket.totalRequests > 0
                ? Math.round((bucket.fallbackCount / bucket.totalRequests) * 100)
                : 0,
            avgDurationMs: bucket.avgDurationMs,
            p95DurationMs: bucket.p95DurationMs,
            maxDurationMs: bucket.maxDurationMs,
            lastStatus: bucket.lastStatus,
            lastError: bucket.lastError,
            lastFallbackReason: bucket.lastFallbackReason,
            lastSeenAt: bucket.lastSeenAt,
            statusCounts: bucket.statusCounts,
        }))
        .sort((left, right) => {
            if (right.errorCount !== left.errorCount) return right.errorCount - left.errorCount;
            return right.totalRequests - left.totalRequests;
        });

    const totalRequests = telemetryStore.totalRequests;
    const errorCount = telemetryStore.errorCount;
    const successCount = telemetryStore.successCount;
    const fallbackCount = telemetryStore.fallbackCount;
    const avgDurationMs = totalRequests > 0
        ? Math.round(telemetryStore.sumDurationMs / totalRequests)
        : 0;

    return {
        generatedAt: new Date().toISOString(),
        uptimeSeconds: Math.max(0, Math.floor((Date.now() - telemetryStore.startedAt) / 1000)),
        totals: {
            totalRequests,
            successCount,
            errorCount,
            fallbackCount,
            errorRatePercent: totalRequests > 0 ? Math.round((errorCount / totalRequests) * 100) : 0,
            fallbackRatePercent: totalRequests > 0 ? Math.round((fallbackCount / totalRequests) * 100) : 0,
            avgDurationMs,
        },
        recentErrors: [...telemetryStore.recentErrors],
        endpoints,
    };
}

export function resetObservabilitySnapshot() {
    telemetryStore.startedAt = Date.now();
    telemetryStore.totalRequests = 0;
    telemetryStore.successCount = 0;
    telemetryStore.errorCount = 0;
    telemetryStore.fallbackCount = 0;
    telemetryStore.sumDurationMs = 0;
    telemetryStore.buckets.clear();
    telemetryStore.recentErrors = [];
}

export function withRequestId(response: NextResponse, requestId: string): NextResponse {
    response.headers.set('x-request-id', requestId);
    return response;
}
