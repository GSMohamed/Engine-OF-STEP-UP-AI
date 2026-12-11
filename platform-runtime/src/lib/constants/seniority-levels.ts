/**
 * Seniority Levels Architecture for HR Screening & ATS Auditing
 * Defines explicit criteria, requirements, and weights for 6 career stages:
 * Student, Fresh Graduate, Junior, Mid-Level, Senior, Lead.
 */

export interface SeniorityLevel {
  level: 'Student' | 'Fresh Graduate' | 'Junior' | 'Mid-Level' | 'Senior' | 'Lead';
  min_years: number;
  max_years: number;
  min_skills_match: number;
  required_ats_score: number;
  weight: number; // Multiplier weight in scoring
  description: string;
  requirements: string[];
}

export const SENIORITY_LEVELS: SeniorityLevel[] = [
  {
    level: 'Student',
    min_years: 0,
    max_years: 0,
    min_skills_match: 0.3,
    required_ats_score: 60,
    weight: 0.5,
    description: 'طالب جامعي لم يتخرج بعد',
    requirements: [
      'مسجل في جامعة معترف بها',
      'لديه مشروع جامعي واحد على الأقل',
      'لديه مهارات أساسية في التخصص',
      'لا يشترط خبرة عملية'
    ]
  },
  {
    level: 'Fresh Graduate',
    min_years: 0,
    max_years: 1,
    min_skills_match: 0.4,
    required_ats_score: 65,
    weight: 0.6,
    description: 'خريج جديد بدون خبرة أو بخبرة أقل من سنة',
    requirements: [
      'حاصل على درجة جامعية',
      'لديه مشروع تخرج أو مشروع شخصي واحد على الأقل',
      'لديه مهارات أساسية في التخصص',
      'خبرة عملية 0-1 سنة (تدريب مقبول)',
      'لديه شهادة واحدة على الأقل أو كورس معتمد'
    ]
  },
  {
    level: 'Junior',
    min_years: 1,
    max_years: 2,
    min_skills_match: 0.5,
    required_ats_score: 70,
    weight: 0.7,
    description: 'مبتدئ بخبرة 1-2 سنة',
    requirements: [
      'خبرة عملية 1-2 سنة في نفس التخصص',
      'لديه 2-3 مشاريع عملية',
      'لديه مهارات أساسية + متوسطة',
      'لديه شهادة معتمدة في التخصص',
      'قادر على العمل تحت إشراف',
      'لديه GitHub أو Portfolio'
    ]
  },
  {
    level: 'Mid-Level',
    min_years: 2,
    max_years: 5,
    min_skills_match: 0.65,
    required_ats_score: 75,
    weight: 0.85,
    description: 'متوسط الخبرة 2-5 سنوات',
    requirements: [
      'خبرة عملية 2-5 سنوات في نفس التخصص',
      'لديه 5+ مشاريع عملية مع نتائج',
      'لديه مهارات متقدمة في التخصص',
      'لديه 2+ شهادات معتمدة',
      'قادر على العمل بشكل مستقل',
      'لديه خبرة في قيادة مشاريع صغيرة',
      'لديه إنجازات رقمية (metrics)'
    ]
  },
  {
    level: 'Senior',
    min_years: 5,
    max_years: 8,
    min_skills_match: 0.75,
    required_ats_score: 80,
    weight: 1.0,
    description: 'خبير بخبرة 5-8 سنوات',
    requirements: [
      'خبرة عملية 5-8 سنوات في نفس التخصص',
      'لديه 10+ مشاريع كبيرة مع نتائج',
      'لديه مهارات متقدمة + متخصصة',
      'لديه 3+ شهادات معتمدة',
      'قادر على قيادة فريق صغير (3-5 أشخاص)',
      'لديه خبرة في الـ architecture والـ design',
      'لديه إنجازات رقمية قوية (ROI, performance)',
      'لديه خبرة في mentoring للـ juniors'
    ]
  },
  {
    level: 'Lead',
    min_years: 8,
    max_years: 99,
    min_skills_match: 0.85,
    required_ats_score: 85,
    weight: 1.2,
    description: 'قائد فريق بخبرة 8+ سنوات',
    requirements: [
      'خبرة عملية 8+ سنوات في نفس التخصص',
      'لديه 15+ مشروع كبير مع نتائج ممتازة',
      'لديه خبرة في قيادة فرق (5-10 أشخاص)',
      'لديه خبرة في الـ system architecture الكبير',
      'لديه 5+ شهادات معتمدة متقدمة',
      'لديه خبرة في الـ tech strategy والـ planning',
      'لديه إنجازات على مستوى الـ business',
      'لديه خبرة في الـ hiring والـ interviewing',
      'لديه contributions في open source أو مجتمع المطورين'
    ]
  }
];

export function detectSeniority(
  experienceYears: number,
  skillsMatchRatio: number,
  atsScore: number,
  projectsCount?: number,
  certificationsCount?: number
): SeniorityLevel {
  const exp = Math.max(0, experienceYears || 0);
  const skills = Math.max(0, skillsMatchRatio || 0);
  const ats = atsScore || 0;

  // Evaluate from highest seniority to lowest seniority
  const reversedLevels = [...SENIORITY_LEVELS].reverse();
  for (const level of reversedLevels) {
    if (
      exp >= level.min_years &&
      exp <= level.max_years &&
      skills >= level.min_skills_match &&
      ats >= level.required_ats_score
    ) {
      return level;
    }
  }
  
  // Intelligent Fallback based on experience brackets
  if (exp === 0) {
    return skills < 0.35 ? SENIORITY_LEVELS[0] : SENIORITY_LEVELS[1]; // Student or Fresh Graduate
  }
  if (exp < 2) return SENIORITY_LEVELS[2]; // Junior
  if (exp < 5) return SENIORITY_LEVELS[3]; // Mid-Level
  if (exp < 8) return SENIORITY_LEVELS[4]; // Senior
  return SENIORITY_LEVELS[5]; // Lead
}

export function calculateSeniorityWeightedScore(
  baseScore: number,
  seniority: SeniorityLevel
): number {
  return Math.min(100, Math.max(0, Math.round(baseScore * seniority.weight)));
}
