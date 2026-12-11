"use strict";
// ──────────────────────────────────────────────────────────────────────────────
// Layer 3: Local ML Model Predictor
// Provides neural network predictions for CV classification and matching
// ──────────────────────────────────────────────────────────────────────────────
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractMlFeatures = extractMlFeatures;
exports.predictCategoryHeuristic = predictCategoryHeuristic;
exports.calculateMlMatchScore = calculateMlMatchScore;
// Feature extraction constants (must match training script)
var TECH_SKILLS = [
    'python', 'javascript', 'java', 'react', 'angular', 'vue', 'node', 'django',
    'flask', 'express', 'mongodb', 'postgresql', 'mysql', 'sql', 'aws', 'azure',
    'docker', 'kubernetes', 'git', 'ci/cd', 'linux', 'html', 'css', 'typescript',
    'php', 'ruby', 'go', 'rust', 'c++', 'c#', '.net', 'spring', 'hibernate',
    'tensorflow', 'pytorch', 'scikit-learn', 'pandas', 'numpy', 'matplotlib',
    'tableau', 'powerbi', 'excel', 'spark', 'hadoop', 'kafka', 'elasticsearch',
    'redis', 'rabbitmq', 'nginx', 'apache', 'terraform', 'ansible', 'jenkins',
    'jira', 'confluence', 'bitbucket', 'github', 'gitlab', 'vscode', 'intellij',
    'eclipse', 'postman', 'selenium', 'junit', 'maven', 'gradle', 'npm', 'yarn',
    'webpack', 'babel', 'sass', 'less', 'bootstrap', 'tailwind', 'materialui',
    'graphql', 'rest', 'soap', 'api', 'microservices', 'serverless', 'lambda'
];
var SOFT_SKILLS = [
    'communication', 'leadership', 'teamwork', 'problem solving', 'analytical',
    'creativity', 'time management', 'project management', 'collaboration',
    'presentation', 'negotiation', 'critical thinking', 'adaptability',
    'organization', 'attention to detail', 'multitasking', 'initiative',
    'decision making', 'conflict resolution', 'mentoring', 'coaching'
];
var EDUCATION_KEYWORDS = {
    'phd': ['phd', 'ph.d', 'doctorate', 'doctoral', 'd.phil'],
    'master': ['master', 'mba', 'msc', 'ma', 'ms ', 'm.s', 'm.tech'],
    'bachelor': ['bachelor', 'bsc', 'ba', 'bs ', 'b.s', 'b.tech', 'btech', 'undergraduate'],
    'diploma': ['diploma', 'associate', 'certificate', 'certified'],
    'high_school': ['high school', 'secondary', 'ged']
};
var EXPERIENCE_PATTERNS = [
    /(\d+)\+?\s*years?\s*(?:of\s*)?experience/i,
    /(\d+)\+?\s*yrs?\s*(?:of\s*)?exp/i,
    /experience\s*:\s*(\d+)\+?\s*years?/i,
    /(\d+)\+?\s*years?\s*(?:in\s*)?(?:software|industry|relevant|professional)/i,
    /(\d+)\+?\s*yrs?\s*(?:of\s*)?(?:relevant|professional|work)/i
];
var JOB_LEVEL_INDICATORS = {
    'senior': ['senior', 'sr.', 'lead', 'principal', 'architect', 'staff'],
    'mid': ['mid', 'intermediate', 'associate'],
    'junior': ['junior', 'jr.', 'entry', 'intern', 'trainee', 'fresh']
};
// Job category groups (matches training)
var CATEGORY_GROUPS = [
    'IT_Software_Developer', 'IT_DevOps_Infrastructure', 'Data_AI',
    'Finance_Accounting', 'Business_Management', 'Engineering_Technical',
    'Sales_Marketing', 'Creative_Design', 'Legal', 'Education',
    'Healthcare_Fitness', 'Automotive_Aviation', 'Food_Beverage', 'IT_General'
];
// Domain keywords for feature extraction
var DOMAIN_KEYWORDS = {
    'software': ['software', 'development', 'programming', 'coding', 'engineering'],
    'data': ['data', 'analytics', 'machine learning', 'ai', 'statistics', 'visualization'],
    'management': ['management', 'leadership', 'strategy', 'planning', 'operations'],
    'finance': ['finance', 'accounting', 'budget', 'financial', 'audit', 'tax'],
    'marketing': ['marketing', 'sales', 'brand', 'customer', 'market research']
};
function extractMlFeatures(text) {
    var textLower = text.toLowerCase();
    var words = text.split(/\s+/);
    // 1. Tech skills
    var techSkillsCount = TECH_SKILLS.filter(function (skill) { return textLower.includes(skill); }).length;
    var techSkillsDensity = techSkillsCount / Math.max(words.length, 1) * 100;
    // 2. Soft skills
    var softSkillsCount = SOFT_SKILLS.filter(function (skill) { return textLower.includes(skill); }).length;
    // 3. Education level
    var educationLevel = 0;
    for (var _i = 0, _a = Object.entries(EDUCATION_KEYWORDS); _i < _a.length; _i++) {
        var _b = _a[_i], level = _b[0], keywords = _b[1];
        for (var _c = 0, keywords_1 = keywords; _c < keywords_1.length; _c++) {
            var kw = keywords_1[_c];
            if (textLower.includes(kw)) {
                educationLevel = { 'high_school': 1, 'diploma': 2, 'bachelor': 3, 'master': 4, 'phd': 5 }[level] || 0;
                break;
            }
        }
        if (educationLevel > 0)
            break;
    }
    // 4. Years of experience
    var yearsExperience = 0;
    for (var _d = 0, EXPERIENCE_PATTERNS_1 = EXPERIENCE_PATTERNS; _d < EXPERIENCE_PATTERNS_1.length; _d++) {
        var pattern = EXPERIENCE_PATTERNS_1[_d];
        var match = textLower.match(pattern);
        if (match) {
            yearsExperience = Math.min(parseInt(match[1]), 30);
            break;
        }
    }
    // 5. Seniority level
    var seniorityLevel = 0;
    for (var _e = 0, _f = Object.entries(JOB_LEVEL_INDICATORS); _e < _f.length; _e++) {
        var _g = _f[_e], level = _g[0], indicators = _g[1];
        for (var _h = 0, indicators_1 = indicators; _h < indicators_1.length; _h++) {
            var ind = indicators_1[_h];
            if (textLower.includes(ind)) {
                seniorityLevel = { 'junior': 1, 'mid': 2, 'senior': 3 }[level] || 0;
                break;
            }
        }
        if (seniorityLevel > 0)
            break;
    }
    // 6. Document metrics
    var wordCount = words.length;
    var charCount = text.length;
    var avgWordLength = wordCount > 0
        ? words.reduce(function (sum, w) { return sum + w.length; }, 0) / wordCount
        : 0;
    // 7. Section presence
    var sections = {
        'hasEducation': ['education', 'academic', 'degree', 'university', 'college', 'school'],
        'hasExperience': ['experience', 'employment', 'work history', 'career', 'professional'],
        'hasSkills': ['skills', 'technologies', 'tools', 'expertise', 'competencies'],
        'hasProjects': ['projects', 'portfolio', 'github', 'contributions'],
        'hasCertifications': ['certifications', 'certificates', 'awards', 'licenses']
    };
    var hasEducation = Object.values(sections.hasEducation).some(function (kw) { return textLower.includes(kw); }) ? 1 : 0;
    var hasExperience = Object.values(sections.hasExperience).some(function (kw) { return textLower.includes(kw); }) ? 1 : 0;
    var hasSkills = Object.values(sections.hasSkills).some(function (kw) { return textLower.includes(kw); }) ? 1 : 0;
    var hasProjects = Object.values(sections.hasProjects).some(function (kw) { return textLower.includes(kw); }) ? 1 : 0;
    var hasCertifications = Object.values(sections.hasCertifications).some(function (kw) { return textLower.includes(kw); }) ? 1 : 0;
    // 8. Domain mentions
    var countMentions = function (keywords) {
        return keywords.reduce(function (sum, kw) { return sum + (textLower.match(new RegExp(kw, 'g')) || []).length; }, 0);
    };
    return {
        techSkillsCount: techSkillsCount,
        techSkillsDensity: techSkillsDensity,
        softSkillsCount: softSkillsCount,
        educationLevel: educationLevel,
        yearsExperience: yearsExperience,
        seniorityLevel: seniorityLevel,
        wordCount: wordCount,
        charCount: charCount,
        avgWordLength: avgWordLength,
        hasEducation: hasEducation,
        hasExperience: hasExperience,
        hasSkills: hasSkills,
        hasProjects: hasProjects,
        hasCertifications: hasCertifications,
        softwareMentions: countMentions(DOMAIN_KEYWORDS.software),
        dataMentions: countMentions(DOMAIN_KEYWORDS.data),
        managementMentions: countMentions(DOMAIN_KEYWORDS.management),
        financeMentions: countMentions(DOMAIN_KEYWORDS.finance),
        marketingMentions: countMentions(DOMAIN_KEYWORDS.marketing)
    };
}
function predictCategoryHeuristic(features) {
    var scores = {};
    CATEGORY_GROUPS.forEach(function (category) {
        var score = 0;
        switch (category) {
            case 'IT_Software_Developer':
                score += features.techSkillsCount * 2;
                score += features.softwareMentions * 3;
                score += features.hasSkills * 2;
                score += features.dataMentions;
                score += features.yearsExperience * 0.5;
                score += features.seniorityLevel * 5;
                break;
            case 'IT_DevOps_Infrastructure':
                score += features.techSkillsCount * 1.5;
                score += features.hasCertifications * 3;
                score += features.seniorityLevel * 4;
                score += features.yearsExperience * 0.8;
                break;
            case 'Data_AI':
                score += features.dataMentions * 5;
                score += features.techSkillsCount * 1.5;
                score += features.educationLevel * 3;
                score += features.hasProjects * 2;
                break;
            case 'Finance_Accounting':
                score += features.financeMentions * 5;
                score += features.educationLevel * 2;
                score += features.hasCertifications * 2;
                break;
            case 'Business_Management':
                score += features.managementMentions * 5;
                score += features.softSkillsCount * 1.5;
                score += features.seniorityLevel * 4;
                score += features.yearsExperience * 1;
                break;
            case 'Engineering_Technical':
                score += features.techSkillsCount * 1.2;
                score += features.educationLevel * 3;
                score += features.yearsExperience * 0.7;
                break;
            case 'Sales_Marketing':
                score += features.marketingMentions * 5;
                score += features.softSkillsCount * 2;
                score += features.hasEducation * 2;
                break;
            case 'Creative_Design':
                score += features.hasProjects * 3;
                score += features.softSkillsCount * 1.5;
                score += features.techSkillsCount * 0.5;
                break;
            case 'Legal':
                score += features.educationLevel * 4;
                score += features.seniorityLevel * 3;
                score += features.hasCertifications * 2;
                break;
            case 'Education':
                score += features.educationLevel * 3;
                score += features.hasEducation * 3;
                score += features.softSkillsCount * 1.5;
                break;
            case 'Healthcare_Fitness':
                score += features.educationLevel * 3;
                score += features.hasCertifications * 3;
                score += features.yearsExperience * 0.5;
                break;
            case 'Automotive_Aviation':
                score += features.techSkillsCount * 1.5;
                score += features.yearsExperience * 1;
                score += features.hasCertifications * 2;
                break;
            case 'Food_Beverage':
                score += features.yearsExperience * 0.8;
                score += features.softSkillsCount * 1.2;
                score += features.hasEducation * 1;
                break;
            case 'IT_General':
                score += features.techSkillsCount;
                score += features.hasSkills * 2;
                score += features.educationLevel * 1.5;
                break;
        }
        scores[category] = score;
    });
    var maxScore = Math.max.apply(Math, Object.values(scores));
    var minScore = Math.min.apply(Math, Object.values(scores));
    var range = maxScore - minScore || 1;
    var normalizedScores = {};
    Object.entries(scores).forEach(function (_a) {
        var cat = _a[0], score = _a[1];
        normalizedScores[cat] = (score - minScore) / range;
    });
    var _a = Object.entries(scores).sort(function (a, b) { return b[1] - a[1]; })[0], predictedCategory = _a[0], bestScore = _a[1];
    var sortedScores = Object.values(scores).sort(function (a, b) { return b - a; });
    var gap = sortedScores[0] - sortedScores[1];
    var confidence = Math.min(gap / (sortedScores[0] || 1) * 100, 100);
    return {
        predictedCategory: predictedCategory,
        confidence: confidence,
        allScores: normalizedScores,
        features: features
    };
}
function calculateMlMatchScore(cvText, jdText, existingScore) {
    var cvFeatures = extractMlFeatures(cvText);
    var jdFeatures = extractMlFeatures(jdText);
    var mlPrediction = predictCategoryHeuristic(cvFeatures);
    var jdPrediction = predictCategoryHeuristic(jdFeatures);
    var categoryMatch = mlPrediction.predictedCategory === jdPrediction.predictedCategory
        ? 100
        : 60 + (mlPrediction.allScores[jdPrediction.predictedCategory] || 0) * 40;
    var cvSkills = new Set(TECH_SKILLS.filter(function (s) { return cvText.toLowerCase().includes(s); }));
    var jdSkills = new Set(TECH_SKILLS.filter(function (s) { return jdText.toLowerCase().includes(s); }));
    var commonSkills = __spreadArray([], cvSkills, true).filter(function (s) { return jdSkills.has(s); });
    var skillMatch = jdSkills.size > 0
        ? Math.round((commonSkills.length / jdSkills.size) * 100)
        : 70;
    var expDiff = Math.abs(cvFeatures.yearsExperience - jdFeatures.yearsExperience);
    var experienceMatch = Math.max(0, 100 - expDiff * 10);
    var eduDiff = Math.abs(cvFeatures.educationLevel - jdFeatures.educationLevel);
    var educationMatch = Math.max(50, 100 - eduDiff * 15);
    var mlConfidence = mlPrediction.confidence;
    var overallScore = Math.round(categoryMatch * 0.25 +
        skillMatch * 0.35 +
        experienceMatch * 0.20 +
        educationMatch * 0.15 +
        mlConfidence * 0.05);
    return {
        overallScore: overallScore,
        categoryMatch: categoryMatch,
        skillMatch: skillMatch,
        experienceMatch: experienceMatch,
        educationMatch: educationMatch,
        mlConfidence: mlConfidence,
        mlPrediction: mlPrediction
    };
}
