/* eslint-disable no-console */
const fs = require('node:fs');
const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');
const { createScoreModule, calibrateDataset } = require('matchhire-scoring-module');

function loadLocalEnv(filePath) {
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, 'utf-8');
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const equalsIndex = trimmed.indexOf('=');
        if (equalsIndex <= 0) continue;
        const key = trimmed.slice(0, equalsIndex).trim();
        const value = trimmed.slice(equalsIndex + 1).trim().replace(/^"|"$/g, '');
        if (!process.env[key]) process.env[key] = value;
    }
}

function parseArgs() {
    const args = process.argv.slice(2);
    const options = {
        preset: 'growth',
        limit: 2000,
        reportPath: path.resolve(process.cwd(), 'module', 'examples', 'calibration-report.generated.json'),
        overridesPath: path.resolve(process.cwd(), 'module', 'examples', 'calibration-overrides.generated.json'),
    };

    for (let index = 0; index < args.length; index += 1) {
        const key = args[index];
        const value = args[index + 1];
        if (key === '--preset' && value) {
            options.preset = String(value);
            index += 1;
        } else if (key === '--limit' && value) {
            const parsed = Number(value);
            if (Number.isFinite(parsed) && parsed > 0) {
                options.limit = Math.max(100, Math.min(10000, Math.round(parsed)));
            }
            index += 1;
        } else if (key === '--report' && value) {
            options.reportPath = path.resolve(process.cwd(), value);
            index += 1;
        } else if (key === '--overrides' && value) {
            options.overridesPath = path.resolve(process.cwd(), value);
            index += 1;
        }
    }

    return options;
}

function toNumber(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return null;
    return parsed;
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function toStringArray(value) {
    if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean);
    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return [];
        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
                return parsed.map((item) => String(item || '').trim()).filter(Boolean);
            }
        } catch {
            // fallback to split
        }
        return trimmed.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
    }
    return [];
}

function parseJsonLike(value) {
    if (!value) return null;
    if (typeof value === 'object') return value;
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
        return JSON.parse(trimmed);
    } catch {
        return null;
    }
}

function parseScoreFromAiAnalysis(value) {
    const parsed = parseJsonLike(value);
    if (parsed && typeof parsed === 'object') {
        const directCandidates = [
            parsed.score,
            parsed.smart_score,
            parsed.match_score,
            parsed.ats_score,
            parsed?.scoring?.smart?.score,
            parsed?.scoring?.smartScreening?.score,
            parsed?.scoring?.smart_score,
        ];
        for (const candidate of directCandidates) {
            const parsedNumber = toNumber(candidate);
            if (parsedNumber !== null) return clamp(parsedNumber, 0, 100);
        }
    }

    if (typeof value === 'string') {
        const percent = value.match(/(\d{1,3})\s*%/);
        if (percent) {
            const parsedNumber = toNumber(percent[1]);
            if (parsedNumber !== null) return clamp(parsedNumber, 0, 100);
        }
    }

    return null;
}

function parseExperienceYears(rawExperience) {
    const lines = toStringArray(rawExperience);
    const joined = lines.join(' ');
    const directYears = joined.match(/(\d{1,2})\+?\s*(year|years|yr|yrs)/i);
    if (directYears) {
        const parsed = toNumber(directYears[1]);
        if (parsed !== null) return clamp(parsed, 0, 25);
    }

    return clamp(lines.length * 0.8, 0, 20);
}

function experienceDepthScore(profile) {
    if (!profile || typeof profile !== 'object') return 55;
    const years = parseExperienceYears(profile.experience);
    const projects = toStringArray(profile.projects).length;
    const score = 42 + years * 3.2 + Math.min(10, projects * 1.5);
    return clamp(Math.round(score), 20, 98);
}

function evidenceScore(profile) {
    if (!profile || typeof profile !== 'object') return 50;
    const projects = toStringArray(profile.projects).length;
    const certifications = toStringArray(profile.certifications).length;
    const expLines = toStringArray(profile.experience);
    const quantified = expLines.filter((line) => /(\d+%|\b\d+\+\b|\$\s?\d+)/.test(line)).length;
    const score = projects * 11 + certifications * 8 + quantified * 6;
    return clamp(Math.round(score), 15, 98);
}

function freshnessScore(profile) {
    if (!profile || typeof profile !== 'object') return 60;
    const dateCandidates = [
        profile.updated_at,
        profile.updatedAt,
        profile.cv_uploaded_at,
        profile.created_at,
    ];
    let timestamp = null;
    for (const value of dateCandidates) {
        if (!value) continue;
        const parsed = Date.parse(String(value));
        if (!Number.isNaN(parsed)) {
            timestamp = parsed;
            break;
        }
    }
    if (!timestamp) return 60;
    const days = Math.max(0, Math.round((Date.now() - timestamp) / (1000 * 60 * 60 * 24)));
    if (days <= 14) return 96;
    if (days <= 45) return 88;
    if (days <= 90) return 78;
    if (days <= 180) return 66;
    return 54;
}

function chunk(values, size) {
    const chunks = [];
    for (let i = 0; i < values.length; i += size) {
        chunks.push(values.slice(i, i + size));
    }
    return chunks;
}

async function fetchByIn(supabase, table, column, values) {
    const unique = Array.from(new Set(values.map((value) => String(value || '').trim()).filter(Boolean)));
    if (unique.length === 0) return [];
    const records = [];
    const groups = chunk(unique, 200);
    for (const group of groups) {
        const { data, error } = await supabase.from(table).select('*').in(column, group);
        if (error) throw error;
        records.push(...(data || []));
    }
    return records;
}

function ensureDirectory(filePath) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

async function main() {
    loadLocalEnv(path.resolve(process.cwd(), '.env.local'));
    const options = parseArgs();

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const key = serviceRole || anon;

    if (!url || !key) {
        throw new Error('Missing Supabase credentials. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    }

    if (!serviceRole) {
        console.warn('[warn] SUPABASE_SERVICE_ROLE_KEY not found. RLS may block calibration data access.');
    }

    const supabase = createClient(url, key, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });

    const { data: applications, error: appError } = await supabase
        .from('applications')
        .select('*')
        .order('applied_date', { ascending: false })
        .limit(options.limit);

    if (appError) throw appError;
    if (!applications || applications.length === 0) {
        throw new Error('No applications found for calibration.');
    }

    const jobIds = applications.map((row) => row.job_id).filter(Boolean);
    const candidateIds = applications.map((row) => row.candidate_id).filter(Boolean);
    const candidateEmails = applications.map((row) => row.candidate_email).filter(Boolean);

    const jobs = await fetchByIn(supabase, 'jobs', 'id', jobIds);
    const profilesByIdRows = await fetchByIn(supabase, 'profiles', 'id', candidateIds);
    const profilesByEmailRows = await fetchByIn(supabase, 'profiles', 'email', candidateEmails);

    const jobsMap = new Map(jobs.map((row) => [String(row.id), row]));
    const profileByIdMap = new Map(profilesByIdRows.map((row) => [String(row.id), row]));
    const profileByEmailMap = new Map(profilesByEmailRows.map((row) => [String(row.email || '').toLowerCase(), row]));

    const samples = applications
        .map((row) => {
            const profile = row.candidate_id
                ? profileByIdMap.get(String(row.candidate_id))
                : profileByEmailMap.get(String(row.candidate_email || '').toLowerCase());
            const job = jobsMap.get(String(row.job_id || ''));

            const scoreCandidates = [
                toNumber(row.smart_score),
                toNumber(row.match_score),
                toNumber(row.ai_match_score),
                parseScoreFromAiAnalysis(row.ai_analysis),
            ].filter((value) => value !== null);

            if (scoreCandidates.length === 0) return null;
            const smartScore = clamp(Number(scoreCandidates[0]), 0, 100);

            const atsScore = toNumber(profile?.cv_ats_score);
            const jobMatchScore = toNumber(row.match_score) ?? toNumber(row.ai_match_score) ?? smartScore;
            const outcome = String(row.status || 'review');

            return {
                id: String(row.id),
                smartScore,
                atsScore: atsScore === null ? undefined : clamp(atsScore, 0, 100),
                jobMatchScore: clamp(jobMatchScore, 0, 100),
                componentScores: {
                    jobMatch: clamp(jobMatchScore, 0, 100),
                    ats: clamp(atsScore === null ? smartScore : atsScore, 0, 100),
                    experienceDepth: experienceDepthScore(profile),
                    evidenceProjects: evidenceScore(profile),
                    freshness: freshnessScore(profile),
                },
                outcome,
                metadata: {
                    jobTitle: String(job?.title || row.job_title || ''),
                    company: String(job?.company || row.company || ''),
                },
            };
        })
        .filter(Boolean);

    if (samples.length < 15) {
        throw new Error(`Not enough scored samples for calibration. Found ${samples.length}. Need at least 15.`);
    }

    const scorer = createScoreModule(options.preset);
    const report = calibrateDataset(samples, scorer.getConfig(), {
        acceptThresholdRange: [70, 94],
        reviewThresholdRange: [42, 76],
    });

    const outputReport = {
        generatedAt: new Date().toISOString(),
        preset: options.preset,
        sampleCount: samples.length,
        report,
    };

    const outputOverrides = {
        generatedAt: new Date().toISOString(),
        sampleCount: samples.length,
        recommendedThresholds: {
            accept: report.recommendation.acceptThreshold,
            review: report.recommendation.reviewThreshold,
        },
        configOverrides: report.configOverrides,
    };

    ensureDirectory(options.reportPath);
    ensureDirectory(options.overridesPath);
    fs.writeFileSync(options.reportPath, JSON.stringify(outputReport, null, 2), 'utf-8');
    fs.writeFileSync(options.overridesPath, JSON.stringify(outputOverrides, null, 2), 'utf-8');

    console.log('Calibration completed.');
    console.log(`Samples: ${samples.length}`);
    console.log(`Recommended thresholds => accept: ${report.recommendation.acceptThreshold}, review: ${report.recommendation.reviewThreshold}`);
    console.log(`Accept precision: ${report.recommendation.metrics.acceptMetrics.precision}`);
    console.log(`Accept recall: ${report.recommendation.metrics.acceptMetrics.recall}`);
    console.log(`F1: ${report.recommendation.metrics.acceptMetrics.f1}`);
    console.log(`Report saved to: ${options.reportPath}`);
    console.log(`Overrides saved to: ${options.overridesPath}`);
}

main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Calibration failed:', message);
    process.exitCode = 1;
});
