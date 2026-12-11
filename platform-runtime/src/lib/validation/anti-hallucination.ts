/**
 * Anti-Hallucination Extraction Filter
 * Validates extracted items (skills, companies, experience, track) and strips ungrounded items.
 */

export interface ExtractionInput {
  skills: string[];
  companies: string[];
  experience: number;
  track: string;
}

export interface AntiHallucinationResult {
  hallucination_risk: number;
  issues: string[];
  adjustments: {
    skills: string[];
    companies: string[];
    experience: number;
  };
}

export function validateExtraction(
  cvText: string,
  extracted: ExtractionInput,
  knownTrackKeywords: string[] = []
): AntiHallucinationResult {
  const issues: string[] = [];
  const lowerCV = cvText.toLowerCase();
  let riskScore = 0;

  // 1. Verify skills
  const validSkills: string[] = [];
  for (const skill of extracted.skills) {
    const sLower = skill.toLowerCase().trim();
    if (lowerCV.includes(sLower)) {
      validSkills.push(skill);
    } else {
      issues.push(`Hallucinated/Unverified skill: "${skill}"`);
      riskScore += 10;
    }
  }

  // 2. Verify companies
  const validCompanies: string[] = [];
  for (const company of extracted.companies) {
    const cLower = company.toLowerCase().trim();
    if (lowerCV.includes(cLower)) {
      validCompanies.push(company);
    } else {
      issues.push(`Hallucinated company: "${company}"`);
      riskScore += 10;
    }
  }

  // 3. Verify experience mentions
  let adjustedExperience = extracted.experience;
  const expMatches = cvText.match(/\d+\+?\s*(?:years?|yrs?|سنوات|سنة)/gi) || [];
  const dateRanges = cvText.match(/(?:19\d\d|20\d\d)\s*[-–—toإلى]\s*(?:19\d\d|20\d\d|present|now|حالياً)/gi) || [];

  if (extracted.experience > 0 && expMatches.length === 0 && dateRanges.length === 0) {
    issues.push(`Experience claimed (${extracted.experience} yrs) without year mentions or dates in text`);
    riskScore += 25;
    adjustedExperience = 0;
  }

  // 4. Verify track
  if (extracted.track && extracted.track !== 'General') {
    const trackTokens = extracted.track.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const keywords = [...knownTrackKeywords, ...trackTokens];
    const matches = keywords.filter(kw => lowerCV.includes(kw.toLowerCase()));

    if (matches.length === 0) {
      issues.push(`Track "${extracted.track}" has no keyword matches in CV`);
      riskScore += 25;
    }
  }

  return {
    hallucination_risk: Math.min(100, riskScore),
    issues,
    adjustments: {
      skills: validSkills,
      companies: validCompanies,
      experience: adjustedExperience
    }
  };
}
