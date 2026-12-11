import fs from 'fs';
import path from 'path';

interface Track {
  track_name: string;
  category: string;
  weights: {
    Skills: number;
    Experience: number;
    Education: number;
    Projects: number;
  };
  core_skills: string[];
  tools_and_technologies: string[];
  top_certifications?: string[];
  common_interview_questions?: string[];
  job_descriptions?: any[];
  roadmaps?: {
    beginner?: any[];
    mid?: any[];
    senior?: any[];
  };
  expected_salary_range_egp?: {
    junior?: string;
    mid?: string;
    senior?: string;
    lead?: string;
  };
  expected_salary_range_usd?: {
    junior?: string;
    mid?: string;
    senior?: string;
    lead?: string;
  };
  recommendation_keywords?: string[];
  job_titles_matched?: string[];
}

const tracksPath = path.join(process.cwd(), 'src/data/tracks_data.json');
const tracks: Track[] = JSON.parse(fs.readFileSync(tracksPath, 'utf-8'));

console.log(`====================================================`);
console.log(`📊 Auditing and Enriching ${tracks.length} Master Tracks`);
console.log(`====================================================\n`);

// Helper to provide realistic market salary tiers based on category & track
function generateSalaryTiers(track: Track) {
  const cat = track.category?.toLowerCase() || '';
  const name = track.track_name.toLowerCase();

  let egpJunior = '12,000 - 18,000 EGP/month';
  let egpMid = '22,000 - 38,000 EGP/month';
  let egpSenior = '45,000 - 75,000 EGP/month';
  let egpLead = '80,000 - 120,000+ EGP/month';

  let usdJunior = '$1,200 - $2,200 /month';
  let usdMid = '$2,800 - $4,800 /month';
  let usdSenior = '$5,500 - $9,500 /month';
  let usdLead = '$10,000 - $16,000+ /month';

  if (cat.includes('ai') || cat.includes('data') || name.includes('machine learning') || name.includes('deep learning')) {
    egpJunior = '15,000 - 24,000 EGP/month';
    egpMid = '28,000 - 48,000 EGP/month';
    egpSenior = '55,000 - 95,000 EGP/month';
    egpLead = '100,000 - 150,000+ EGP/month';
    usdJunior = '$1,500 - $2,800 /month';
    usdMid = '$3,500 - $6,000 /month';
    usdSenior = '$7,000 - $12,000 /month';
    usdLead = '$13,000 - $20,000+ /month';
  } else if (cat.includes('cyber') || cat.includes('security')) {
    egpJunior = '14,000 - 22,000 EGP/month';
    egpMid = '26,000 - 45,000 EGP/month';
    egpSenior = '52,000 - 90,000 EGP/month';
    egpLead = '95,000 - 140,000+ EGP/month';
    usdJunior = '$1,400 - $2,600 /month';
    usdMid = '$3,200 - $5,500 /month';
    usdSenior = '$6,500 - $11,000 /month';
    usdLead = '$12,000 - $18,000+ /month';
  } else if (cat.includes('cloud') || cat.includes('devops') || name.includes('sre')) {
    egpJunior = '14,000 - 22,000 EGP/month';
    egpMid = '26,000 - 44,000 EGP/month';
    egpSenior = '50,000 - 85,000 EGP/month';
    egpLead = '90,000 - 135,000+ EGP/month';
    usdJunior = '$1,400 - $2,500 /month';
    usdMid = '$3,200 - $5,500 /month';
    usdSenior = '$6,500 - $11,000 /month';
    usdLead = '$12,000 - $18,000+ /month';
  }

  return {
    egp: {
      junior: egpJunior,
      mid: egpMid,
      senior: egpSenior,
      lead: egpLead
    },
    usd: {
      junior: usdJunior,
      mid: usdMid,
      senior: usdSenior,
      lead: usdLead
    }
  };
}

// Generate default structured roadmaps if absent or sparse
function generateRoadmapForTrack(track: Track) {
  const topSkills = track.core_skills.slice(0, 4);
  const advSkills = track.core_skills.slice(4, 8);
  const tools = track.tools_and_technologies.slice(0, 4);

  return {
    beginner: [
      {
        advice: `Master foundational principles of ${track.track_name}, basic syntax, and standard version control before complex frameworks.`,
        topics: topSkills.length > 0 ? topSkills : ['Fundamentals', 'Git & GitHub', 'Core Language Essentials'],
        resources: [
          {
            title: `${track.track_name} Official Documentation & Getting Started Guide`,
            url: 'https://roadmap.sh'
          },
          {
            title: `Mahara-Tech – ITI Free Professional Track (مجاني)`,
            url: 'https://maharatech.gov.eg'
          },
          {
            title: `Coursera / FreeCodeCamp Specialization`,
            url: 'https://www.freecodecamp.org'
          }
        ]
      }
    ],
    mid: [
      {
        advice: `Focus on clean architecture, integration patterns, automated testing, and production tooling.`,
        topics: tools.length > 0 ? tools : ['Design Patterns', 'API Integration', 'Unit & Integration Testing'],
        resources: [
          {
            title: `Comprehensive Guide to Production Architecture`,
            url: 'https://roadmap.sh'
          },
          {
            title: `Interactive Code Labs & Best Practices`,
            url: 'https://github.com'
          }
        ]
      }
    ],
    senior: [
      {
        advice: `Lead architecture discussions, enforce high performance, security standards, and mentor junior colleagues.`,
        topics: advSkills.length > 0 ? advSkills : ['System Design', 'Scalability & Reliability', 'Security & Compliance'],
        resources: [
          {
            title: `Designing Data-Intensive Applications / System Design Primer`,
            url: 'https://github.com/donnemartin/system-design-primer'
          }
        ]
      }
    ]
  };
}

// Generate job title aliases
function generateJobTitleAliases(track: Track): string[] {
  const name = track.track_name;
  const aliases: Set<string> = new Set([name]);

  const clean = name.replace(/\b(Engineer|Developer|Analyst|Specialist|Architect|Manager|Lead)\b/gi, '').trim();
  
  aliases.add(`${clean} Engineer`);
  aliases.add(`${clean} Developer`);
  aliases.add(`Senior ${name}`);
  aliases.add(`Lead ${name}`);
  aliases.add(`Junior ${name}`);

  // Arabic variants
  if (name.includes('Software')) aliases.add('مهندس برمجيات');
  if (name.includes('Data Analyst')) aliases.add('محلل بيانات');
  if (name.includes('Data Scientist')) aliases.add('عالم بيانات');
  if (name.includes('DevOps')) aliases.add('مهندس ديفوبس');
  if (name.includes('Security')) aliases.add('مهندس أمن سيبراني');
  if (name.includes('Frontend')) aliases.add('مطور واجهات');
  if (name.includes('Backend')) aliases.add('مطور خلفية');
  if (name.includes('Full Stack')) aliases.add('مطور ويب شامل');
  if (name.includes('Mobile') || name.includes('Android') || name.includes('iOS')) aliases.add('مطور تطبيقات');
  if (name.includes('QA') || name.includes('Test')) aliases.add('مهندس اختبار جودة');

  return Array.from(aliases);
}

let enrichedCount = 0;

for (const track of tracks) {
  let modified = false;

  // 1. Salaries
  const salaries = generateSalaryTiers(track);
  if (!track.expected_salary_range_egp || !track.expected_salary_range_egp.lead) {
    track.expected_salary_range_egp = {
      ...salaries.egp,
      ...(track.expected_salary_range_egp || {})
    };
    modified = true;
  }
  if (!track.expected_salary_range_usd) {
    track.expected_salary_range_usd = salaries.usd;
    modified = true;
  }

  // 2. Roadmaps
  if (!track.roadmaps || !track.roadmaps.beginner || track.roadmaps.beginner.length === 0) {
    track.roadmaps = generateRoadmapForTrack(track);
    modified = true;
  }

  // 3. Recommendation keywords
  if (!track.recommendation_keywords || track.recommendation_keywords.length < 5) {
    const combined = new Set([
      ...(track.recommendation_keywords || []),
      ...track.core_skills,
      ...track.tools_and_technologies
    ]);
    track.recommendation_keywords = Array.from(combined);
    modified = true;
  }

  // 4. Job titles matched / aliases
  if (!track.job_titles_matched || track.job_titles_matched.length < 3) {
    track.job_titles_matched = generateJobTitleAliases(track);
    modified = true;
  }

  if (modified) enrichedCount++;
}

// Save enriched tracks_data.json
fs.writeFileSync(tracksPath, JSON.stringify(tracks, null, 2), 'utf-8');

console.log(`✅ Finished Auditing & Enriching!`);
console.log(`   Total Tracks: ${tracks.length}`);
console.log(`   Enriched with Salaries, Roadmaps & Aliases: ${enrichedCount}`);
console.log(`   Saved updated master tracks: src/data/tracks_data.json\n`);
