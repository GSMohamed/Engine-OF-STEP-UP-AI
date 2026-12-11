import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { calibrateDataset, type CalibrationSample } from 'matchhire-scoring-module';
import { createAdminSupabaseClient } from '@/lib/supabase-admin';
import { getScoringModule, resetScoringRuntimeCache } from '@/lib/scoring-service';

type CalibrationApplicationRow = Record<string, unknown>;
type ProfileAtsRow = { id?: string | null; email?: string | null; cv_ats_score?: number | null };

export type ScoringCalibrationOptions = {
    limit?: number;
    minSamples?: number;
    persistOverridesFile?: boolean;
    persistReportFile?: boolean;
};

export type ScoringCalibrationResult = {
    sampleCount: number;
    skippedRows: number;
    acceptedRows: number;
    rejectedRows: number;
    reviewRows: number;
    recommendedThresholds: {
        accept: number;
        review: number;
    };
    overridesPath?: string;
    reportPath?: string;
    metrics: {
        mae: number;
        rmse: number;
        brier: number;
        acceptPrecision: number;
        acceptRecall: number;
        acceptF1: number;
    };
    notes: string[];
};

function toFiniteNumber(value: unknown): number | null {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function clampToScore(value: number): number {
    return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeStatus(value: unknown): string {
    return String(value || '').trim().toLowerCase();
}

function mapOutcome(status: string): 'accept' | 'review' | 'reject' {
    if (['hired', 'hire', 'accepted', 'accept', 'offer', 'offered', 'success'].includes(status)) {
        return 'accept';
    }
    if (['rejected', 'reject', 'declined', 'failed', 'withdrawn', 'archived'].includes(status)) {
        return 'reject';
    }
    return 'review';
}

function extractNestedScoreObject(source: unknown): Record<string, unknown> {
    if (!source || typeof source !== 'object') return {};
    return source as Record<string, unknown>;
}

function extractScores(row: CalibrationApplicationRow): {
    smartScore: number | null;
    jobMatchScore: number | null;
    atsScore: number | null;
} {
    const scoring = extractNestedScoreObject(row.scoring);
    const scoringSmart = extractNestedScoreObject(scoring.smart);
    const scoringAts = extractNestedScoreObject(scoring.ats);
    const scoringJobMatch = extractNestedScoreObject(scoring.jobMatch);

    const smartCandidates = [
        row.smart_score,
        row.smartScore,
        scoring.score,
        scoringSmart.score,
        row.ai_match_score,
        row.match_score,
    ];
    const smartScore = smartCandidates.map(toFiniteNumber).find((item) => item !== null) ?? null;

    const jobMatchCandidates = [
        row.match_score,
        row.matchScore,
        row.ai_match_score,
        row.aiMatchScore,
        scoringJobMatch.score,
    ];
    const jobMatchScore = jobMatchCandidates.map(toFiniteNumber).find((item) => item !== null) ?? null;

    const atsCandidates = [
        row.ats_score,
        row.atsScore,
        scoringAts.score,
    ];
    const atsScore = atsCandidates.map(toFiniteNumber).find((item) => item !== null) ?? null;

    return {
        smartScore: smartScore === null ? null : clampToScore(smartScore),
        jobMatchScore: jobMatchScore === null ? null : clampToScore(jobMatchScore),
        atsScore: atsScore === null ? null : clampToScore(atsScore),
    };
}

function resolveCandidateKey(row: CalibrationApplicationRow): { email: string | null; id: string | null } {
    const email = String(row.candidate_email || row.candidateEmail || '').trim().toLowerCase() || null;
    const id = String(row.candidate_id || row.candidateId || '').trim() || null;
    return { email, id };
}

async function fetchProfileAtsMaps(rows: CalibrationApplicationRow[]): Promise<{
    byEmail: Map<string, number>;
    byId: Map<string, number>;
}> {
    const admin = createAdminSupabaseClient();
    const emailSet = new Set<string>();
    const idSet = new Set<string>();

    for (const row of rows) {
        const key = resolveCandidateKey(row);
        if (key.email) emailSet.add(key.email);
        if (key.id) idSet.add(key.id);
    }

    const byEmail = new Map<string, number>();
    const byId = new Map<string, number>();

    if (emailSet.size > 0) {
        const { data, error } = await admin
            .from('profiles')
            .select('id,email,cv_ats_score')
            .in('email', Array.from(emailSet))
            .returns<ProfileAtsRow[]>();
        if (!error && data) {
            for (const profile of data) {
                const score = toFiniteNumber(profile.cv_ats_score);
                if (score === null) continue;
                if (profile.email) byEmail.set(String(profile.email).toLowerCase(), clampToScore(score));
                if (profile.id) byId.set(String(profile.id), clampToScore(score));
            }
        }
    }

    if (idSet.size > 0) {
        const missingIds = Array.from(idSet).filter((id) => !byId.has(id));
        if (missingIds.length > 0) {
            const { data, error } = await admin
                .from('profiles')
                .select('id,email,cv_ats_score')
                .in('id', missingIds)
                .returns<ProfileAtsRow[]>();
            if (!error && data) {
                for (const profile of data) {
                    const score = toFiniteNumber(profile.cv_ats_score);
                    if (score === null) continue;
                    if (profile.id) byId.set(String(profile.id), clampToScore(score));
                    if (profile.email) byEmail.set(String(profile.email).toLowerCase(), clampToScore(score));
                }
            }
        }
    }

    return { byEmail, byId };
}

function resolveAtsScoreFromProfile(
    row: CalibrationApplicationRow,
    profileAts: { byEmail: Map<string, number>; byId: Map<string, number> },
): number | null {
    const key = resolveCandidateKey(row);
    if (key.id && profileAts.byId.has(key.id)) {
        return profileAts.byId.get(key.id) ?? null;
    }
    if (key.email && profileAts.byEmail.has(key.email)) {
        return profileAts.byEmail.get(key.email) ?? null;
    }
    return null;
}

function computeSmartFallback(jobMatch: number | null, ats: number | null): number | null {
    if (jobMatch !== null && ats !== null) {
        return clampToScore((jobMatch * 0.55) + (ats * 0.45));
    }
    if (jobMatch !== null) return clampToScore(jobMatch);
    if (ats !== null) return clampToScore(ats);
    return null;
}

function buildCalibrationFilesPayload(result: ReturnType<typeof calibrateDataset>, sampleCount: number) {
    const generatedAt = new Date().toISOString();
    return {
        generatedAt,
        sampleCount,
        recommendedThresholds: {
            accept: result.recommendation.acceptThreshold,
            review: result.recommendation.reviewThreshold,
        },
        configOverrides: result.configOverrides,
        notes: result.notes,
        metrics: result.recommendation.metrics,
    };
}

export async function runScoringCalibration(options: ScoringCalibrationOptions = {}): Promise<ScoringCalibrationResult> {
    const limit = Math.max(30, Math.min(2000, Math.round(Number(options.limit || 400))));
    const minSamples = Math.max(12, Math.min(500, Math.round(Number(options.minSamples || 20))));
    const persistOverridesFile = options.persistOverridesFile !== false;
    const persistReportFile = options.persistReportFile !== false;

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
        .from('applications')
        .select('*')
        .limit(limit)
        .returns<CalibrationApplicationRow[]>();

    if (error) {
        throw new Error(`Failed to load applications for calibration: ${error.message}`);
    }

    const rows = data || [];
    const profileAts = await fetchProfileAtsMaps(rows);

    const samples: CalibrationSample[] = [];
    let skippedRows = 0;
    let acceptedRows = 0;
    let rejectedRows = 0;
    let reviewRows = 0;

    for (const row of rows) {
        const status = normalizeStatus(row.status);
        const outcome = mapOutcome(status);

        if (outcome === 'accept') acceptedRows += 1;
        else if (outcome === 'reject') rejectedRows += 1;
        else reviewRows += 1;

        const extracted = extractScores(row);
        const atsFromProfile = resolveAtsScoreFromProfile(row, profileAts);
        const atsScore = extracted.atsScore ?? atsFromProfile;
        const smartScore = extracted.smartScore ?? computeSmartFallback(extracted.jobMatchScore, atsScore);

        if (smartScore === null) {
            skippedRows += 1;
            continue;
        }

        samples.push({
            id: String(row.id || ''),
            smartScore: smartScore,
            jobMatchScore: extracted.jobMatchScore === null ? undefined : extracted.jobMatchScore,
            atsScore: atsScore === null ? undefined : atsScore,
            outcome,
        });
    }

    if (samples.length < minSamples) {
        throw new Error(`Not enough scored samples for calibration. Found ${samples.length}. Need at least ${minSamples}.`);
    }

    const scorer = getScoringModule('balanced');
    const report = calibrateDataset(samples, scorer.getConfig(), {
        preset: 'balanced',
    });

    const payload = buildCalibrationFilesPayload(report, samples.length);
    const overridesPath = resolve(process.cwd(), 'module', 'examples', 'calibration-overrides.generated.json');
    const reportPath = resolve(process.cwd(), 'module', 'examples', 'calibration-report.generated.json');

    if (persistOverridesFile) {
        await mkdir(dirname(overridesPath), { recursive: true });
        await writeFile(overridesPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf-8');
    }
    if (persistReportFile) {
        await mkdir(dirname(reportPath), { recursive: true });
        await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
    }

    resetScoringRuntimeCache();

    return {
        sampleCount: samples.length,
        skippedRows,
        acceptedRows,
        rejectedRows,
        reviewRows,
        recommendedThresholds: {
            accept: report.recommendation.acceptThreshold,
            review: report.recommendation.reviewThreshold,
        },
        overridesPath: persistOverridesFile ? overridesPath : undefined,
        reportPath: persistReportFile ? reportPath : undefined,
        metrics: {
            mae: Number(report.recommendation.metrics.mae.toFixed(4)),
            rmse: Number(report.recommendation.metrics.rmse.toFixed(4)),
            brier: Number(report.recommendation.metrics.brier.toFixed(4)),
            acceptPrecision: Number(report.recommendation.metrics.acceptMetrics.precision.toFixed(4)),
            acceptRecall: Number(report.recommendation.metrics.acceptMetrics.recall.toFixed(4)),
            acceptF1: Number(report.recommendation.metrics.acceptMetrics.f1.toFixed(4)),
        },
        notes: report.notes,
    };
}
