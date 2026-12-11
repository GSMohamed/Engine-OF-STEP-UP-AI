export interface CVInputFeatures {
    track_id: number;
    seniority_level: string;
    required_years_of_experience: number;
    cv_years_of_experience: number;
    experience_gap: number;
    core_skills_match_ratio: number;
    secondary_skills_match_ratio: number;
    tools_match_ratio: number;
    education_weight: number;
    exaggeration_flag: number;
    exp_x_track: number;
    skills_x_track: number;
    tools_x_track: number;
    resume_word_count: number;
}

function getRequiredExp(seniority: string): number {
    switch (seniority) {
        case 'Junior': return 1;
        case 'Mid': return 4;
        case 'Senior': return 6.5;
        case 'Lead': return 10;
        default: return 3;
    }
}

export function extractFeaturesForModel(
    candidateSkills: string[], 
    candidateExp: number, 
    targetTrack: any, 
    targetSeniority: string,
    trackId: number,
    semanticMatchedSkills?: any[]
): CVInputFeatures {
    
    const lowerCandidateSkills = candidateSkills.map(skill => (typeof skill === 'string' ? skill : String(skill)).toLowerCase().trim());
    
    const semanticStrings: string[] = [];
    (semanticMatchedSkills || []).forEach(item => {
        if (typeof item === 'string') {
            semanticStrings.push(item.toLowerCase().trim());
        } else if (item && typeof item === 'object') {
            if (item.required) semanticStrings.push(String(item.required).toLowerCase().trim());
            if (item.cv) semanticStrings.push(String(item.cv).toLowerCase().trim());
        }
    });
    const semanticMatchedSet = new Set(semanticStrings);
    
    // Natively use the separated fields from the schema
    const coreKeywords = (targetTrack.core_skills || []).map((k: string) => k.toLowerCase().trim());
    const toolsKeywords = (targetTrack.tools_and_technologies || []).map((k: string) => k.toLowerCase().trim());
    const secondaryKeywords = (targetTrack.recommendation_keywords || []).map((k: string) => k.toLowerCase().trim());
    
    const isKeywordMatched = (keyword: string) => {
        if (semanticMatchedSet.has(keyword)) return true;
        return lowerCandidateSkills.some(s => 
            s === keyword || 
            s.includes(keyword) || 
            keyword.includes(s)
        );
    };

    const matchedCore = coreKeywords.filter(isKeywordMatched).length;
    const matchedTools = toolsKeywords.filter(isKeywordMatched).length;
    const matchedSecondary = secondaryKeywords.filter(isKeywordMatched).length;
    
    const core_skills_match_ratio = coreKeywords.length > 0 ? matchedCore / coreKeywords.length : 0;
    const tools_match_ratio = toolsKeywords.length > 0 ? matchedTools / toolsKeywords.length : 0;
    const secondary_skills_match_ratio = secondaryKeywords.length > 0 ? matchedSecondary / secondaryKeywords.length : 0;
    
    const required_years_of_experience = getRequiredExp(targetSeniority);
    const cv_years_of_experience = candidateExp;
    const experience_gap = cv_years_of_experience - required_years_of_experience;
    
    const exp_x_track = cv_years_of_experience * trackId;
    const skills_x_track = core_skills_match_ratio * trackId;
    const tools_x_track = tools_match_ratio * trackId;
    
    const exaggeration_flag = (cv_years_of_experience < 2 && core_skills_match_ratio > 0.85) ? 1 : 0;
    
    const education_weight = 1.0; 
    const resume_word_count = 350; 
    
    return {
        track_id: trackId,
        seniority_level: targetSeniority,
        required_years_of_experience,
        cv_years_of_experience,
        experience_gap,
        core_skills_match_ratio,
        secondary_skills_match_ratio,
        tools_match_ratio,
        education_weight,
        exaggeration_flag,
        exp_x_track,
        skills_x_track,
        tools_x_track,
        resume_word_count
    };
}
