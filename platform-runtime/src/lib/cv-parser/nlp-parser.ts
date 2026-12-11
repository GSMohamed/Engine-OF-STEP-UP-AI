import { extractExperience } from '@/lib/patterns/experience';
import { extractCompanies } from '@/lib/patterns/companies';
import { extractDates } from '@/lib/patterns/dates';
import { extractEducation } from '@/lib/patterns/education';
import { extractJobTitles, type JobTitleExtractionResult } from '@/lib/patterns/job-titles';

/**
 * NLP / Regex Parser to extract Candidate Data from Raw CV Text
 */

// Helper to extract Years of Experience (Numeric)
// Uses advanced 19+ regex patterns with trainee/internship weighting and calendar interval calculation
export function extractCandidateExp(text: string): number {
    const result = extractExperience(text);
    
    // Use weighted_years if trainee/internship detected, otherwise use years
    if (result.is_trainee || result.is_internship) {
        return result.weighted_years;
    }
    
    return result.years;
}

// Enhanced function to get full experience details
export function extractCandidateExpDetailed(text: string) {
    return extractExperience(text);
}

// Helper to extract Companies from CV text
export function extractCandidateCompanies(text: string): string[] {
    const result = extractCompanies(text);
    return result.companies;
}

// Enhanced function to get full company extraction details
export function extractCandidateCompaniesDetailed(text: string) {
    return extractCompanies(text);
}

// Helper to extract Dates from CV text
export function extractCandidateDates(text: string) {
    return extractDates(text);
}

// Helper to extract Education info from CV text
export function extractCandidateEducation(text: string) {
    return extractEducation(text);
}

// Helper to extract Job Titles and Seniority from CV text
export function extractCandidateJobTitles(text: string): JobTitleExtractionResult {
    return extractJobTitles(text);
}

// Enhanced semantic skill matching
export async function matchCandidateSkills(
    cvSkills: string[],
    requiredSkills: string[]
) {
    const { matchSkillsSemantically } = await import('@/lib/semantic/skill-matcher');
    return matchSkillsSemantically(cvSkills, requiredSkills);
}

// Helper to extract Skills based on our Master Glossary
export function extractCandidateSkills(text: string, allSkills: string[]): string[] {
    const matchedSkills = new Set<string>();
    const lowerText = " " + text.toLowerCase().replace(/[\n\r\t]/g, " ") + " ";

    for (const skill of allSkills) {
        const lowerSkill = skill.toLowerCase().trim();
        if (!lowerSkill) continue;
        const escapedSkill = lowerSkill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const skillRegex = new RegExp(`(?:^|[^a-z0-9])(${escapedSkill})(?=[^a-z0-9]|$)`, 'i');
        
        if (skillRegex.test(lowerText)) {
            matchedSkills.add(lowerSkill);
        }
    }
    
    return Array.from(matchedSkills);
}

// -----------------------------------------------------------------------------
// NEW: Section Parser
// -----------------------------------------------------------------------------
function extractSections(text: string) {
    const lines = text.split(/\r?\n/);
    const sections: Record<string, string[]> = {
        experience: [],
        education: [],
        projects: [],
        certifications: [],
        skills: [],
        summary: []
    };

    let currentSection = 'summary'; // default
    
    // Regex for common headers (English & Arabic)
    const headers = [
        { key: 'experience', regex: /^(?:WORK\s+EXPERIENCE|PROFESSIONAL\s+EXPERIENCE|EMPLOYMENT\s+HISTORY|EXPERIENCE|الخبرات\s+العملية|الخبرات|الخبرة)\s*:?$/i },
        { key: 'education', regex: /^(?:EDUCATION|ACADEMIC\s+BACKGROUND|التعليم|المؤهل\s+الدراسي|المؤهلات)\s*:?$/i },
        { key: 'projects', regex: /^(?:PROJECTS|PROJECT\s+EXPERIENCE|PERSONAL\s+PROJECTS|المشاريع|المشاريع\s+الشخصية)\s*:?$/i },
        { key: 'certifications', regex: /^(?:CERTIFICATIONS|LICENSES|الشهادات|الدورات)\s*:?$/i },
        { key: 'skills', regex: /^(?:SKILLS|TECHNICAL\s+SKILLS|CORE\s+COMPETENCIES|المهارات|المهارات\s+التقنية)\s*:?$/i },
    ];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        // Check if line is a header
        let isHeader = false;
        if (line.length < 50 && line.length > 3) {
            for (const header of headers) {
                if (header.regex.test(line)) {
                    currentSection = header.key;
                    isHeader = true;
                    break;
                }
            }
        }

        if (!isHeader) {
            sections[currentSection].push(line);
        }
    }
    return sections;
}

// Group lines into distinct objects
function parseSectionItems(lines: string[]) {
    const items: { title: string; description: string }[] = [];
    let currentItem = { title: '', description: '' };

    // Regex to detect a new item (e.g. contains a date range, or starts with a strong bullet point, or is short and looks like a title)
    // For simplicity: lines that don't start with a bullet point and are short might be titles.
    const dateRegex = /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|[0-9]{2,4})\s*(?:-|to|present)/i;
    const bulletRegex = /^[\u2022\-\*]\s+/;

    for (const line of lines) {
        const isBullet = bulletRegex.test(line);
        const hasDate = dateRegex.test(line);
        
        // Start a new item if line is not a bullet and looks like a header (contains date or is short and capitalized)
        if (!isBullet && (hasDate || (line.length < 60 && /^[A-Z]/.test(line)))) {
            if (currentItem.title || currentItem.description) {
                items.push({ ...currentItem });
            }
            currentItem = { title: line, description: '' };
        } else {
            if (!currentItem.title) {
                currentItem.title = "Details";
            }
            currentItem.description += (currentItem.description ? '\n' : '') + line;
        }
    }
    if (currentItem.title || currentItem.description) {
        items.push({ ...currentItem });
    }
    return items;
}

// Main function to return all structured candidate data
export function extractCandidateData(text: string, allSkills: string[]) {
    const sections = extractSections(text);
    const jobTitlesResult = extractCandidateJobTitles(text);
    
    // Parse individual items
    const parsedExperience = parseSectionItems(sections.experience).map(e => e.title + (e.description ? '\\n' + e.description : ''));
    const parsedEducation = parseSectionItems(sections.education).map(e => e.title + (e.description ? '\\n' + e.description : ''));
    const parsedProjects = parseSectionItems(sections.projects).map(e => ({ title: e.title, description: e.description }));
    const parsedCertifications = parseSectionItems(sections.certifications).map(e => ({ name: e.title, issuer: e.description || 'Unknown' }));

    return {
        candidateExp: extractCandidateExp(text),
        candidateSkills: extractCandidateSkills(text, allSkills),
        experience: parsedExperience,
        education: parsedEducation,
        projects: parsedProjects,
        certifications: parsedCertifications,
        jobTitles: jobTitlesResult.titles,
        primaryTitle: jobTitlesResult.primary_title,
        seniority: jobTitlesResult.seniority,
        jobTitleDetails: jobTitlesResult
    };
}

export function generateHRInsights(text: string, candidateSkills: string[], candidateExp: number): string[] {
    const insights: string[] = [];
    const lowerText = text.toLowerCase();
    const totalWords = lowerText.split(/\s+/).filter(w => w.length > 0).length || 1;

    const density = candidateSkills.length / totalWords;
    if (density > 0.25) {
        insights.push("High keyword density detected. Recommend reviewing the experience section context to ensure tools were used in real business scenarios.");
    }

    const actionVerbs = ['developed', 'managed', 'led', 'designed', 'built', 'created', 'implemented', 'integrated', 'maintained', 'architected', 'optimized', 'resolved', 'deployed'];
    const hasActionVerbs = actionVerbs.some(verb => lowerText.includes(verb));
    if (!hasActionVerbs) {
        insights.push("CV lacks standard action verbs. The candidate might need help writing a professional CV; evaluate based on technical interview rather than CV formatting.");
    }

    if (candidateExp <= 2 && candidateSkills.length >= 8) {
        insights.push("Junior candidate claims exposure to a wide variety of tools. Recommend a practical technical assessment to verify depth of knowledge vs. surface-level exposure.");
    }

    if (insights.length === 0) {
        insights.push("CV is well-structured with a realistic balance of skills and experience.");
    }

    return insights;
}
