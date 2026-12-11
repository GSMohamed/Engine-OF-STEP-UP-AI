export type ScoreLevel = 'very_low' | 'low' | 'medium' | 'high' | 'excellent';

export type ScorePreset = 'strict' | 'balanced' | 'growth';

export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'internship' | 'freelance' | 'temporary' | 'unknown';

export type WorkMode = 'remote' | 'hybrid' | 'onsite' | 'unknown';

export type EducationLevel = 'none' | 'high_school' | 'diploma' | 'bachelor' | 'master' | 'phd';

export type SeniorityLevel = 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'principal';

export interface ScoreComponent {
    key: string;
    label: string;
    weight: number;
    score: number;
    weightedScore: number;
    reason: string;
    signals?: Record<string, unknown>;
}

export interface ScoreResult {
    score: number;
    rawScore: number;
    confidence: number;
    level: ScoreLevel;
    preset: ScorePreset;
    components: ScoreComponent[];
    reasons: string[];
    warnings: string[];
    recommendations: string[];
    details?: Record<string, unknown>;
}

export interface AtsSectionPresence {
    contactInfo?: boolean;
    professionalSummary?: boolean;
    skills?: boolean;
    workExperience?: boolean;
    education?: boolean;
    certificationsOrProjects?: boolean;
}

export interface AtsFormattingSignals {
    isScanned?: boolean;
    hasTables?: boolean;
    hasTextBoxes?: boolean;
    hasMultiColumnLayout?: boolean;
    hasDecorativeIcons?: boolean;
    hasHeaderFooterNoise?: boolean;
    usesAllowedFonts?: boolean;
    usesSimpleColors?: boolean;
}

export interface AtsTextQualitySignals {
    wordCount?: number;
    avgSentenceLength?: number;
    bulletRatio?: number;
    typoRatio?: number;
}

export interface AtsScoreInput {
    fileName?: string;
    cvText?: string;
    sectionPresence?: AtsSectionPresence;
    sectionOrder?: string[];
    formatting?: AtsFormattingSignals;
    textQuality?: AtsTextQualitySignals;
    jobKeywords?: string[];
    cvKeywords?: string[];
    cvSkills?: string[];
    achievements?: string[];
}

export interface CandidateExperienceItem {
    title?: string;
    durationMonths?: number;
    skills?: string[];
    achievements?: string[];
}

export interface CandidateProjectItem {
    name?: string;
    skills?: string[];
    hasQuantifiedImpact?: boolean;
}

export interface CandidateProfileInput {
    roleTitle?: string;
    roleTrack?: string;
    headline?: string;
    summary?: string;
    skills?: string[];
    totalExperienceMonths?: number;
    relevantExperienceMonths?: number;
    experiences?: CandidateExperienceItem[];
    projects?: CandidateProjectItem[];
    certifications?: string[];
    educationLevel?: EducationLevel;
    preferredEmploymentTypes?: EmploymentType[];
    preferredWorkModes?: WorkMode[];
    location?: string;
    profileCompleteness?: number;
    lastUpdatedAt?: string;
}

export interface JobProfileInput {
    title: string;
    roleTrack?: string;
    description?: string;
    requiredSkills?: string[];
    optionalSkills?: string[];
    minExperienceMonths?: number;
    preferredExperienceMonths?: number;
    requiredEducationLevel?: EducationLevel;
    preferredCertifications?: string[];
    employmentType?: EmploymentType;
    workMode?: WorkMode;
    location?: string;
}

export interface JobMatchScoreInput {
    candidate: CandidateProfileInput;
    job: JobProfileInput;
}

export interface SmartScreeningInput {
    candidate: CandidateProfileInput;
    job: JobProfileInput;
    ats?: AtsScoreInput;
    precomputedAtsScore?: number;
    precomputedJobMatchScore?: number;
}

export interface JobPostInput {
    title: string;
    description: string;
    requirements?: string[];
    responsibilities?: string[];
    salaryMin?: number;
    salaryMax?: number;
    salaryPeriod?: 'hour' | 'day' | 'month' | 'year' | 'unknown';
    seniority?: string;
    employmentType?: EmploymentType;
    workMode?: WorkMode;
    location?: string;
}

export interface ScoreWeightsAts {
    structure: number;
    formatting: number;
    keywordRelevance: number;
    quantifiedAchievements: number;
    clarity: number;
}

export interface ScoreWeightsJobMatch {
    skillsMatch: number;
    experienceFit: number;
    roleNormalization: number;
    educationCert: number;
    contextFit: number;
    profileQuality: number;
}

export interface ScoreWeightsSmartScreening {
    jobMatch: number;
    ats: number;
    experienceDepth: number;
    evidenceProjects: number;
    freshness: number;
}

export interface ScoreWeightsJobPostQuality {
    roleClarity: number;
    requirementsQuality: number;
    salaryLevelClarity: number;
    biasNoiseChecks: number;
}

export interface ScoreWeights {
    ats: ScoreWeightsAts;
    jobMatch: ScoreWeightsJobMatch;
    smartScreening: ScoreWeightsSmartScreening;
    jobPostQuality: ScoreWeightsJobPostQuality;
}

export interface CalibrationConfig {
    optimisticLift: number;
    uncertaintyPenalty: number;
    confidenceFloor: number;
    confidenceCeiling: number;
    strictPenaltyBoost: number;
    growthLiftBoost: number;
}

export interface ExperienceBand {
    months: number;
    score: number;
}

export interface ScoringThresholds {
    /** ATS: ideal word count range [min, max] */
    atsWordCountIdeal: [number, number];
    /** ATS: acceptable word count range [min, max] */
    atsWordCountAcceptable: [number, number];
    /** ATS: cap score when CV is very short */
    shortCvCap: number;
    /** ATS: cap score when CV is moderately short */
    moderateShortCvCap: number;
    /** ATS: cap score when keyword alignment is weak */
    lowKeywordCap: number;
    /** Smart Screening: experience depth bands */
    experienceDepthBands: ExperienceBand[];
    /** Job Match: cap deduction for low job signals */
    lowJobSignalPenalty: number;
    /** Job Match: cap deduction for low candidate signals */
    lowCandidateSignalPenalty: number;
}

export interface QualityThresholds {
    minimumSections: number;
    minimumAts: number;
}

export interface ScoreModuleConfig {
    preset: ScorePreset;
    weights: ScoreWeights;
    calibration: CalibrationConfig;
    thresholds: QualityThresholds;
    scoringThresholds: ScoringThresholds;
    roleAliases: Record<string, string[]>;
    roleRelations: Record<string, Record<string, number>>;
    skillAliases: Record<string, string[]>;
    skillFamilies: Record<string, string[]>;
    bannedJobPostTerms: string[];
    vagueJobPostTerms: string[];
}

export interface ScoreAllInput {
    ats?: AtsScoreInput;
    jobMatch?: JobMatchScoreInput;
    smartScreening?: SmartScreeningInput;
    jobPostQuality?: JobPostInput;
}

export interface ScoreAllResult {
    ats?: ScoreResult;
    jobMatch?: ScoreResult;
    smartScreening?: ScoreResult;
    jobPostQuality?: ScoreResult;
}

// ================= AI MODULE TYPES =================
export interface AIEvaluationResponse {
    ai_score: number;
    implicit_skills: string[];
    seniority_level: 'junior' | 'mid' | 'senior' | 'expert';
    impact_analysis: string;
    executive_summary: string;
    rewrite_suggestions?: Array<{
        original_text: string;
        improved_text: string;
        reason: string;
    }>;
}

export interface SmartScreeningResult {
    final_score: number;
    algorithm_result: ScoreResult;
    ai_analysis: AIEvaluationResponse;
}

export interface AIEngineProvider {
    evaluate(prompt: string, systemInstruction: string): Promise<AIEvaluationResponse>;
}
