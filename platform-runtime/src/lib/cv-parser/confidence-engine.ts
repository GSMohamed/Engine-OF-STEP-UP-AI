import type { CvContextReport } from './cv-context-builder';

export interface ConfidenceVerdict {
  score: number; // 0.0 - 1.0
  reasons: string[];
  requiresAiFallback: boolean;
}

export function calculateConfidence(ctx: CvContextReport): ConfidenceVerdict {
  const reasons: string[] = [];
  let confidence = 1.0;

  // 1. Section completeness
  const hasSummary = ctx.sections.summary.length > 30;
  const hasExp = ctx.sections.experience.length > 50;
  const hasEdu = ctx.sections.education.length > 20;
  const hasSkills = ctx.sections.skills.length > 20;
  if (!hasSummary) { confidence -= 0.08; reasons.push("Missing/incomplete summary"); }
  if (!hasExp) { confidence -= 0.10; reasons.push("No parseable experience section"); }
  if (!hasEdu) { confidence -= 0.05; reasons.push("Missing education section"); }
  if (!hasSkills) { confidence -= 0.05; reasons.push("Missing skills section"); }

  // 2. Domain clarity
  if (ctx.domainClarityScore < 40) {
    confidence -= 0.15;
    reasons.push("Low domain clarity");
  }

  // 3. Explicit vs implied ratio
  const explicit = ctx.keywords.matched.length;
  const impliedTotal = (ctx.ruleBasedBridge?.skillExpansion?.impliedProven.length || 0) +
                       (ctx.ruleBasedBridge?.skillExpansion?.impliedUnproven.length || 0);
  if (impliedTotal > explicit * 1.5) {
    confidence -= 0.12;
    reasons.push("Heavy reliance on title-implied skills");
  }

  // 4. Temporal certainty
  if (ctx.yearsOfExperience === 0 && ctx.sections.experience.length > 100) {
    confidence -= 0.08;
    reasons.push("Experience text unparsable");
  }

  // 5. Keyword certainty
  if (ctx.keywords.matchPercent < 20) {
    confidence -= 0.10;
    reasons.push("Very low keyword match");
  }

  const final = Math.max(0, parseFloat(confidence.toFixed(2)));
  return {
    score: final,
    reasons,
    requiresAiFallback: final < 0.75
  };
}
