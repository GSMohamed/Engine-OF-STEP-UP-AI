type Priority = 'high' | 'medium' | 'low'

type RecommendationLevel = 'high' | 'medium' | 'low'

const STOPWORDS = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'you', 'your', 'from', 'have', 'are', 'our',
    'will', 'can', 'not', 'all', 'any', 'job', 'role', 'team', 'work', 'using', 'into', 'their',
    'about', 'over', 'need', 'needs', 'must', 'plus', 'years', 'year', 'experience', 'required',
    'preferred', 'candidate', 'ability', 'skills', 'skill', 'strong', 'high', 'good', 'great',
    'to', 'of', 'in', 'on', 'at', 'as', 'is', 'be', 'or', 'an', 'a', 'by', 'it',
])

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value))
}

function toNumber(value: unknown, fallback = 0): number {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : fallback
}

function tokenize(text: string): string[] {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9+#.\s-]/g, ' ')
        .split(/\s+/)
        .map((token) => token.trim())
        .filter((token) => token.length > 2 && !STOPWORDS.has(token))
}

function unique<T>(values: T[]): T[] {
    return Array.from(new Set(values))
}

function buildKeywordIndex(text: string): string[] {
    const tokens = tokenize(text)
    const frequency = new Map<string, number>()

    tokens.forEach((token) => {
        frequency.set(token, (frequency.get(token) || 0) + 1)
    })

    return [...frequency.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([token]) => token)
}

function normalizeList(value: string[] | string | null | undefined): string[] {
    if (Array.isArray(value)) {
        return value.map((item) => String(item).trim()).filter(Boolean)
    }
    if (typeof value === 'string') {
        return value.split(/[,\n|]/).map((item) => item.trim()).filter(Boolean)
    }
    return []
}

function parseMoney(value: string | number | null | undefined): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value
    }
    if (typeof value !== 'string') {
        return null
    }

    const normalized = value.replace(/[^\d.-]/g, '')
    if (!normalized) return null
    const parsed = Number(normalized)
    return Number.isFinite(parsed) ? parsed : null
}

function dateDiffInDays(fromDate: Date, toDate: Date): number {
    const diff = toDate.getTime() - fromDate.getTime()
    return Math.floor(diff / (1000 * 60 * 60 * 24))
}

export type StrategyProfileInput = {
    skills: string[]
    preferredLocation?: string | null
    experienceYears?: number
    currentApplications?: number
}

export type StrategyJobInput = {
    id: string
    title: string
    company: string
    location?: string | null
    requirements?: string[] | string | null
    description?: string | null
    tags?: string[] | null
    salary?: string | null
    status?: string | null
    deadline?: string | null
    expiresAt?: string | null
}

export type ApplicationStrategyRecommendation = {
    jobId: string
    title: string
    company: string
    fitScore: number
    expectedResponseDays: number
    applyPriority: RecommendationLevel
    urgency: RecommendationLevel
    reasons: string[]
}

export type WeeklyApplicationPlan = {
    day: string
    focus: string
    targetJobs: string[]
}

function isOpenJob(job: StrategyJobInput): boolean {
    const status = String(job.status || '').toLowerCase()
    if (status === 'closed' || status === 'draft') return false

    const deadlineRaw = job.expiresAt || job.deadline || null
    if (!deadlineRaw) return true
    const deadline = new Date(deadlineRaw)
    if (Number.isNaN(deadline.getTime())) return true
    return deadline.getTime() > Date.now()
}

function getUrgency(deadlineRaw?: string | null): RecommendationLevel {
    if (!deadlineRaw) return 'low'
    const deadline = new Date(deadlineRaw)
    if (Number.isNaN(deadline.getTime())) return 'low'
    const daysLeft = dateDiffInDays(new Date(), deadline)
    if (daysLeft <= 3) return 'high'
    if (daysLeft <= 10) return 'medium'
    return 'low'
}

export function buildApplicationStrategy(
    profile: StrategyProfileInput,
    jobs: StrategyJobInput[],
): { recommendations: ApplicationStrategyRecommendation[]; weeklyPlan: WeeklyApplicationPlan[] } {
    const skillSet = new Set(normalizeList(profile.skills).map((skill) => skill.toLowerCase()))
    const preferredLocation = String(profile.preferredLocation || '').toLowerCase()
    const experienceYears = clamp(toNumber(profile.experienceYears, 0), 0, 25)
    const applicationsLoad = clamp(toNumber(profile.currentApplications, 0), 0, 50)

    const recommendations = jobs
        .filter(isOpenJob)
        .map((job) => {
            const requirementsText = normalizeList(job.requirements).join(' ')
            const tagsText = normalizeList(job.tags).join(' ')
            const sourceText = `${job.title} ${job.description || ''} ${requirementsText} ${tagsText}`
            const jobKeywords = unique(buildKeywordIndex(sourceText)).slice(0, 24)

            const matched = jobKeywords.filter((keyword) =>
                [...skillSet].some((skill) => skill.includes(keyword) || keyword.includes(skill)),
            )

            const skillFit = jobKeywords.length > 0 ? (matched.length / jobKeywords.length) * 100 : 55
            const locationText = String(job.location || '').toLowerCase()
            const locationBonus = preferredLocation && locationText.includes(preferredLocation) ? 8 : 0
            const experienceBonus = clamp(experienceYears * 2.2, 0, 14)
            const loadPenalty = applicationsLoad > 15 ? 6 : 0

            const fitScore = clamp(Math.round(skillFit + locationBonus + experienceBonus - loadPenalty), 35, 98)
            const urgency = getUrgency(job.expiresAt || job.deadline || null)
            const expectedResponseDays = clamp(
                Math.round(12 - fitScore / 10 + (urgency === 'high' ? -2 : urgency === 'low' ? 2 : 0)),
                2,
                16,
            )

            const applyPriority: RecommendationLevel =
                fitScore >= 80 || (fitScore >= 72 && urgency === 'high')
                    ? 'high'
                    : fitScore >= 60
                        ? 'medium'
                        : 'low'

            const reasons = [
                matched.length > 0
                    ? `Matched keywords: ${matched.slice(0, 4).join(', ')}`
                    : 'Broad role fit based on your current profile',
                urgency === 'high'
                    ? 'Deadline is close, apply now'
                    : urgency === 'medium'
                        ? 'Moderate timeline, apply this week'
                        : 'No immediate deadline pressure',
            ]

            return {
                jobId: job.id,
                title: job.title,
                company: job.company,
                fitScore,
                expectedResponseDays,
                applyPriority,
                urgency,
                reasons,
            } satisfies ApplicationStrategyRecommendation
        })
        .sort((a, b) => b.fitScore - a.fitScore)
        .slice(0, 8)

    const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
    const weeklyPlan = dayNames.map((day, index) => {
        const chunk = recommendations.slice(index, index + 2)
        return {
            day,
            focus:
                index === 0
                    ? 'High-priority applications'
                    : index === 1
                        ? 'Tailor CV and cover letters'
                        : index === 2
                            ? 'Follow-ups and networking'
                            : index === 3
                                ? 'Interview prep for top matches'
                                : 'Review pipeline and adjust strategy',
            targetJobs: chunk.map((job) => `${job.title} @ ${job.company}`),
        }
    })

    return { recommendations, weeklyPlan }
}


export type QualityPredictInput = {
    matchScore: number
    interviewScore: number
    cultureScore: number
    experienceYears?: number
    panelAlignment?: number
}

export type QualityPredictResult = {
    qualityScore: number
    qualityBand: 'strong' | 'moderate' | 'risky'
    confidence: number
    retentionProbability: number
    expectedRampUpDays: number
    rationale: string[]
}

export function predictQualityOfHire(input: QualityPredictInput): QualityPredictResult {
    const matchScore = clamp(toNumber(input.matchScore), 0, 100)
    const interviewScore = clamp(toNumber(input.interviewScore), 0, 100)
    const cultureScore = clamp(toNumber(input.cultureScore), 0, 100)
    const experienceYears = clamp(toNumber(input.experienceYears, 0), 0, 30)
    const panelAlignment = clamp(toNumber(input.panelAlignment, 75), 0, 100)

    const experienceScore = clamp(40 + experienceYears * 8, 40, 95)
    const qualityScore = clamp(
        Math.round(
            matchScore * 0.36
            + interviewScore * 0.34
            + cultureScore * 0.2
            + experienceScore * 0.1
            - (100 - panelAlignment) * 0.08,
        ),
        0,
        100,
    )

    const qualityBand: QualityPredictResult['qualityBand'] =
        qualityScore >= 78 ? 'strong' : qualityScore >= 58 ? 'moderate' : 'risky'

    const confidence = clamp(
        Math.round(55 + panelAlignment * 0.35 + (matchScore > 0 ? 6 : 0) + (interviewScore > 0 ? 6 : 0)),
        40,
        96,
    )

    const retentionProbability = clamp(
        Math.round(qualityScore * 0.75 + cultureScore * 0.25),
        25,
        98,
    )

    const expectedRampUpDays = clamp(
        Math.round(95 - experienceYears * 4 - matchScore * 0.2),
        25,
        120,
    )

    const rationale = [
        `Skill-to-role fit is ${matchScore}%.`,
        `Interview performance trend is ${interviewScore}% with panel alignment ${panelAlignment}%.`,
        `Culture contribution projection is ${cultureScore}% with estimated ramp-up ${expectedRampUpDays} days.`,
    ]

    return {
        qualityScore,
        qualityBand,
        confidence,
        retentionProbability,
        expectedRampUpDays,
        rationale,
    }
}

export type InterviewCalibrationInput = {
    interviewer: string
    technical: number
    communication: number
    ownership: number
    recommendation: 'strong_yes' | 'yes' | 'lean_yes' | 'lean_no' | 'no'
}

export type InterviewCalibrationResult = {
    alignmentScore: number
    panelAverage: number
    recommendation: 'hire' | 'hold' | 'no_hire'
    calibrated: Array<{
        interviewer: string
        rawScore: number
        calibratedScore: number
        deviation: number
        flag: 'aligned' | 'lenient' | 'strict'
    }>
    notes: string[]
}

const RECOMMENDATION_POINTS: Record<InterviewCalibrationInput['recommendation'], number> = {
    strong_yes: 95,
    yes: 80,
    lean_yes: 65,
    lean_no: 45,
    no: 25,
}

export function calibrateInterviewPanel(interviewers: InterviewCalibrationInput[]): InterviewCalibrationResult {
    if (interviewers.length === 0) {
        return {
            alignmentScore: 0,
            panelAverage: 0,
            recommendation: 'hold',
            calibrated: [],
            notes: ['No interviewer data provided.'],
        }
    }

    const scored = interviewers.map((entry) => {
        const technical = clamp(toNumber(entry.technical), 0, 100)
        const communication = clamp(toNumber(entry.communication), 0, 100)
        const ownership = clamp(toNumber(entry.ownership), 0, 100)
        const recommendation = RECOMMENDATION_POINTS[entry.recommendation] || 55

        const rawScore = clamp(
            Math.round(technical * 0.45 + communication * 0.3 + ownership * 0.15 + recommendation * 0.1),
            0,
            100,
        )

        return { interviewer: entry.interviewer || 'Interviewer', rawScore }
    })

    const panelAverage = Math.round(scored.reduce((sum, item) => sum + item.rawScore, 0) / scored.length)
    const variance = scored.reduce((sum, item) => sum + (item.rawScore - panelAverage) ** 2, 0) / scored.length
    const stdDev = Math.sqrt(variance)

    const calibrated = scored.map((item) => {
        const deviation = item.rawScore - panelAverage
        const calibratedScore = clamp(Math.round(item.rawScore - deviation * 0.35), 0, 100)
        const flag: 'aligned' | 'lenient' | 'strict' =
            deviation > 12 ? 'lenient' : deviation < -12 ? 'strict' : 'aligned'
        return {
            interviewer: item.interviewer,
            rawScore: item.rawScore,
            calibratedScore,
            deviation: Math.round(deviation),
            flag,
        }
    })

    const alignmentScore = clamp(Math.round(100 - stdDev * 7.5), 15, 100)
    const recommendation: InterviewCalibrationResult['recommendation'] =
        panelAverage >= 74 ? 'hire' : panelAverage >= 58 ? 'hold' : 'no_hire'

    const notes: string[] = []
    if (alignmentScore < 65) {
        notes.push('Panel variance is high. Run a 10-minute calibration sync before final decision.')
    }
    const lenientCount = calibrated.filter((row) => row.flag === 'lenient').length
    const strictCount = calibrated.filter((row) => row.flag === 'strict').length
    if (lenientCount > 0) notes.push(`${lenientCount} interviewer(s) scored notably above panel average.`)
    if (strictCount > 0) notes.push(`${strictCount} interviewer(s) scored notably below panel average.`)
    if (notes.length === 0) notes.push('Panel scoring is consistent.')

    return {
        alignmentScore,
        panelAverage,
        recommendation,
        calibrated,
        notes,
    }
}

export type PipelineApplication = {
    id: string
    candidateEmail?: string | null
    candidateName?: string | null
    jobTitle?: string | null
    status?: string | null
    matchScore?: number | null
    appliedDate?: string | null
    updatedAt?: string | null
}

export type PipelineInterview = {
    id: string
    candidateEmail?: string | null
    candidateName?: string | null
    jobTitle?: string | null
    status?: string | null
    date?: string | null
    time?: string | null
    dateTime?: string | null
}

export type AutopilotAction = {
    id: string
    actionType:
    | 'advance_to_screening'
    | 'schedule_interview'
    | 'offer_follow_up'
    | 'archive_stale'
    | 'send_interview_reminder'
    priority: Priority
    title: string
    description: string
    applicationId?: string
    interviewId?: string
    candidateEmail?: string | null
}

function parseApplicationAgeInDays(app: PipelineApplication): number {
    const rawDate = app.updatedAt || app.appliedDate
    if (!rawDate) return 0
    const parsed = new Date(rawDate)
    if (Number.isNaN(parsed.getTime())) return 0
    return dateDiffInDays(parsed, new Date())
}

function parseInterviewDate(input: PipelineInterview): Date | null {
    if (input.dateTime) {
        const direct = new Date(input.dateTime)
        if (!Number.isNaN(direct.getTime())) return direct
    }

    if (!input.date) return null
    const combined = input.time ? `${input.date}T${input.time}` : input.date
    const parsed = new Date(combined)
    if (!Number.isNaN(parsed.getTime())) return parsed
    return null
}

export function buildPipelineAutopilotActions(
    applications: PipelineApplication[],
    interviews: PipelineInterview[],
): AutopilotAction[] {
    const actions: AutopilotAction[] = []

    applications.forEach((app) => {
        const status = String(app.status || '').toLowerCase()
        const ageDays = parseApplicationAgeInDays(app)
        const match = clamp(toNumber(app.matchScore, 50), 0, 100)

        if (status === 'applied' && ageDays >= 5 && match >= 70) {
            actions.push({
                id: `advance-${app.id}`,
                actionType: 'advance_to_screening',
                priority: 'high',
                title: 'Advance strong pending application',
                description: `${app.candidateName || 'Candidate'} for ${app.jobTitle || 'this role'} has been waiting ${ageDays} days with ${match}% match.`,
                applicationId: app.id,
                candidateEmail: app.candidateEmail,
            })
        }

        if (status === 'screening' && ageDays >= 4) {
            actions.push({
                id: `schedule-${app.id}`,
                actionType: 'schedule_interview',
                priority: 'medium',
                title: 'Schedule interview from screening queue',
                description: `${app.candidateName || 'Candidate'} is in screening for ${ageDays} days. Move to interview stage.`,
                applicationId: app.id,
                candidateEmail: app.candidateEmail,
            })
        }

        if (status === 'offer' && ageDays >= 3) {
            actions.push({
                id: `followup-${app.id}`,
                actionType: 'offer_follow_up',
                priority: 'high',
                title: 'Send offer follow-up',
                description: `Offer for ${app.candidateName || 'candidate'} is pending for ${ageDays} days.`,
                applicationId: app.id,
                candidateEmail: app.candidateEmail,
            })
        }

        if (status === 'applied' && ageDays >= 14 && match < 50) {
            actions.push({
                id: `archive-${app.id}`,
                actionType: 'archive_stale',
                priority: 'low',
                title: 'Archive stale low-fit application',
                description: `${app.candidateName || 'Candidate'} has low fit (${match}%) and has been pending for ${ageDays} days.`,
                applicationId: app.id,
                candidateEmail: app.candidateEmail,
            })
        }
    })

    interviews.forEach((interview) => {
        const date = parseInterviewDate(interview)
        if (!date) return

        const hoursAway = (date.getTime() - Date.now()) / (1000 * 60 * 60)
        const status = String(interview.status || '').toLowerCase()
        if (hoursAway <= 24 && hoursAway >= 0 && status !== 'completed') {
            actions.push({
                id: `remind-${interview.id}`,
                actionType: 'send_interview_reminder',
                priority: 'high',
                title: 'Send interview reminder',
                description: `Interview with ${interview.candidateName || 'candidate'} for ${interview.jobTitle || 'role'} starts within 24h.`,
                interviewId: interview.id,
                candidateEmail: interview.candidateEmail,
            })
        }
    })

    const priorityWeight: Record<Priority, number> = { high: 3, medium: 2, low: 1 }
    return actions.sort((a, b) => priorityWeight[b.priority] - priorityWeight[a.priority])
}

export type NegotiationInput = {
    role: string
    location: string
    currentOffer?: number | string | null
    targetOffer?: number | string | null
    strengths?: string[]
}

export type NegotiationResult = {
    marketMin: number
    marketMax: number
    targetOffer: number
    confidence: number
    strategy: string[]
    talkTrack: string
    emailDraft: string
}

export function buildNegotiationCopilot(input: NegotiationInput): NegotiationResult {
    const role = input.role || 'the role'
    const location = input.location || 'your market'
    const currentOffer = parseMoney(input.currentOffer)
    const targetFromInput = parseMoney(input.targetOffer)
    const strengths = normalizeList(input.strengths || []).slice(0, 4)

    const baseline = currentOffer || 60000
    const marketMin = Math.round(baseline * 0.95)
    const marketMax = Math.round(baseline * 1.25)
    const targetOffer = targetFromInput || Math.round(Math.min(marketMax, baseline * 1.15))

    const confidence = clamp(
        Math.round(55 + strengths.length * 9 + (targetOffer <= marketMax ? 18 : -8)),
        35,
        95,
    )

    const strategy = [
        'Open with excitement and commitment to the role.',
        `Anchor at ${Math.round(targetOffer * 1.03)} while signaling flexibility around total package.`,
        strengths.length > 0
            ? `Tie compensation to impact: ${strengths.join(', ')}.`
            : 'Tie compensation to measurable impact and scope ownership.',
        'If base cannot move, negotiate sign-on bonus, review cycle, and performance-based uplift.',
    ]

    const talkTrack = `I am excited to join as ${role}. Based on the role scope in ${location}, my experience, and expected impact, I was targeting around ${targetOffer}. I am flexible on structure, and I would love to find a package that reflects contribution and long-term alignment.`

    const emailDraft = `Hi Hiring Team,\n\nThank you for the offer. I am excited about the opportunity and the mission.\n\nAfter reviewing the scope and expected impact for the ${role} role in ${location}, I was hoping we could align closer to ${targetOffer}. I am open to discussing total package structure (base, bonus, and review timeline) to reach a fair agreement.\n\nI appreciate your consideration and look forward to finalizing details.\n\nBest regards`

    return {
        marketMin,
        marketMax,
        targetOffer,
        confidence,
        strategy,
        talkTrack,
        emailDraft,
    }
}

export type MutualFitDimension = {
    key: string
    label: string
    score: number
    note?: string
}

export type MutualFitResult = {
    score: number
    decision: 'green' | 'yellow' | 'red'
    aligned: Array<{ label: string; candidate: number; company: number }>
    gaps: Array<{ label: string; candidate: number; company: number; action: string }>
    summary: string
}

export function calculateMutualFit(
    candidateDimensions: MutualFitDimension[],
    companyDimensions: MutualFitDimension[],
): MutualFitResult {
    const companyMap = new Map(companyDimensions.map((item) => [item.key, item]))
    const rows = candidateDimensions
        .map((candidateItem) => {
            const companyItem = companyMap.get(candidateItem.key)
            if (!companyItem) return null
            const candidateScore = clamp(toNumber(candidateItem.score), 1, 5)
            const companyScore = clamp(toNumber(companyItem.score), 1, 5)
            const gap = Math.abs(candidateScore - companyScore)
            return {
                label: candidateItem.label,
                candidate: candidateScore,
                company: companyScore,
                gap,
            }
        })
        .filter((row): row is NonNullable<typeof row> => row !== null)

    if (rows.length === 0) {
        return {
            score: 0,
            decision: 'red',
            aligned: [],
            gaps: [],
            summary: 'Not enough data to calculate mutual fit.',
        }
    }

    const avgGap = rows.reduce((sum, row) => sum + row.gap, 0) / rows.length
    const score = clamp(Math.round(100 - avgGap * 22), 0, 100)
    const decision: MutualFitResult['decision'] = score >= 75 ? 'green' : score >= 55 ? 'yellow' : 'red'

    const aligned = rows
        .filter((row) => row.gap <= 1)
        .map((row) => ({ label: row.label, candidate: row.candidate, company: row.company }))

    const gaps = rows
        .filter((row) => row.gap > 1)
        .map((row) => ({
            label: row.label,
            candidate: row.candidate,
            company: row.company,
            action:
                row.label.toLowerCase().includes('salary')
                    ? 'Discuss compensation bands and total package components.'
                    : row.label.toLowerCase().includes('remote') || row.label.toLowerCase().includes('flex')
                        ? 'Clarify hybrid expectations and non-negotiables.'
                        : 'Align expectations with explicit examples before final interview.',
        }))

    const summary =
        decision === 'green'
            ? 'Strong mutual alignment. Proceed to offer-stage discussions.'
            : decision === 'yellow'
                ? 'Partial alignment. Resolve top gaps before final decision.'
                : 'High expectation mismatch. Recalibrate role scope before moving forward.'

    return {
        score,
        decision,
        aligned,
        gaps,
        summary,
    }
}
