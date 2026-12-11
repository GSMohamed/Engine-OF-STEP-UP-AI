/**
 * Hallucination Detector for Extracted Candidate Data
 * Verifies that extracted skills, track claims, and experience numbers have grounded evidence in the CV text.
 */

export interface HallucinationReport {
  isHallucination: boolean;
  confidence: number;
  hallucinationScore: number;
  issues: string[];
  groundedSkills: string[];
  unsupportedSkills: string[];
}

export function detectHallucination(
  cvText: string,
  extractedSkills: string[],
  detectedTrack: string,
  extractedExperienceYears: number = 0,
  trackKeywords: string[] = []
): HallucinationReport {
  const issues: string[] = [];
  let hallucinationScore = 0;
  const lowerCV = cvText.toLowerCase();

  const groundedSkills: string[] = [];
  const unsupportedSkills: string[] = [];

  // 1. Verify extracted skills against CV text
  for (const skill of extractedSkills) {
    const sLower = skill.toLowerCase().trim();
    if (!sLower) continue;

    // Check direct substring
    if (lowerCV.includes(sLower)) {
      groundedSkills.push(skill);
      continue;
    }

    // Check boundary or token match (e.g. "React.js" -> "react")
    const simplified = sLower.replace(/[\.\-_\/]/g, ' ');
    const tokens = simplified.split(' ').filter(t => t.length > 2);
    const tokenMatch = tokens.length > 0 && tokens.every(tok => lowerCV.includes(tok));

    if (tokenMatch) {
      groundedSkills.push(skill);
    } else {
      unsupportedSkills.push(skill);
      issues.push(`Unsupported/Hallucinated skill: "${skill}" not detected in CV text`);
      hallucinationScore += 15;
    }
  }

  // 2. Verify detected track against CV content
  if (detectedTrack && detectedTrack !== 'General') {
    const defaultTrackTokens = detectedTrack.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const allKeywords = [...trackKeywords, ...defaultTrackTokens];
    const trackMatches = allKeywords.filter(kw => lowerCV.includes(kw.toLowerCase()));

    if (trackMatches.length === 0) {
      issues.push(`Track "${detectedTrack}" lacks contextual keyword evidence in CV text`);
      hallucinationScore += 25;
    }
  }

  // 3. Verify years of experience
  if (extractedExperienceYears > 0) {
    const expMatches = cvText.match(/\d+\+?\s*(?:years?|yrs?|سنوات|سنة)/gi) || [];
    const dateRanges = cvText.match(/(?:19\d\d|20\d\d)\s*[-–—toإلى]\s*(?:19\d\d|20\d\d|present|now|حالياً)/gi) || [];
    
    if (expMatches.length === 0 && dateRanges.length === 0 && extractedExperienceYears > 1) {
      issues.push(`Experience claimed (${extractedExperienceYears} yrs) without explicit year mentions or date ranges`);
      hallucinationScore += 20;
    }
  }

  const confidence = Math.max(0, 1 - (hallucinationScore / 100));

  return {
    isHallucination: hallucinationScore >= 45,
    confidence: Math.round(confidence * 100) / 100,
    hallucinationScore: Math.min(100, hallucinationScore),
    issues,
    groundedSkills,
    unsupportedSkills
  };
}
