import fs from 'fs';
import path from 'path';

type LearningResourceKind = 'course' | 'docs' | 'video' | 'practice' | 'project' | 'reading';

export type LearningResource = {
    title: string;
    url: string;
    provider: string;
    kind: LearningResourceKind;
    level: 'beginner' | 'intermediate' | 'advanced';
};

export type CandidateRoadmapMilestone = {
    phase: '30' | '60' | '90';
    title: string;
    objective: string;
    focusSkills: string[];
    actions: string[];
    resources: LearningResource[];
    deliverable: string;
    expectedScore: number;
};

export type CandidateRoadmap = {
    targetRole: string;
    currentScore: number;
    targetScore: number;
    estimatedWeeks: number;
    priorityGaps: string[];
    quickWins: string[];
    milestones: CandidateRoadmapMilestone[];
    confidence: 'low' | 'medium' | 'high';
    generatedAt: string;
};

type BuildRoadmapInput = {
    targetRole: string;
    score: number;
    missingSkills?: string[];
    strongPoints?: string[];
    suggestedWeeks?: number;
    extractedSkills?: string[];
};

let offlineTracksData: any[] = [];
try {
    const dataPath = path.join(process.cwd(), 'src', 'data', 'tracks_data.json');
    offlineTracksData = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
} catch (e) {
    console.warn('Could not load offline tracks_data.json, falling back to empty.');
}

function uniqueStrings(values: string[]): string[] {
    const seen = new Set<string>();
    const output: string[] = [];
    for (const value of values) {
        const clean = String(value || '').trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        output.push(clean);
    }
    return output;
}

function chunkArray<T>(values: T[], chunkSize: number): T[][] {
    if (chunkSize <= 0) return [values];
    const output: T[][] = [];
    for (let index = 0; index < values.length; index += chunkSize) {
        output.push(values.slice(index, index + chunkSize));
    }
    return output;
}

function levenshteinDistance(a: string, b: string): number {
    const matrix = [];
    for (let i = 0; i <= b.length; i++) {
        matrix[i] = [i];
    }
    for (let j = 0; j <= a.length; j++) {
        matrix[0][j] = j;
    }
    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {
            if (b.charAt(i - 1) == a.charAt(j - 1)) {
                matrix[i][j] = matrix[i - 1][j - 1];
            } else {
                matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1));
            }
        }
    }
    return matrix[b.length][a.length];
}

function findBestTrack(role: string): any | null {
    if (!offlineTracksData || offlineTracksData.length === 0) return null;
    let bestMatch = null;
    let minDistance = Infinity;
    const roleLower = role.toLowerCase();
    
    for (const track of offlineTracksData) {
        const dist = levenshteinDistance(roleLower, track.track_name.toLowerCase());
        if (roleLower.includes(track.track_name.toLowerCase()) || track.track_name.toLowerCase().includes(roleLower)) {
            return track;
        }
        if (dist < minDistance) {
            minDistance = dist;
            bestMatch = track;
        }
    }
    
    if (minDistance <= Math.max(5, role.length / 2)) {
        return bestMatch;
    }
    return null;
}

export function buildCandidateRoadmap(input: BuildRoadmapInput): CandidateRoadmap {
    const targetRole = String(input.targetRole || "Target Role").trim() || "Target Role";
    const currentScore = Math.max(0, Math.min(100, Math.round(input.score || 0)));
    
    let normalizedMissing = uniqueStrings(input.missingSkills || []);
    const userSkillsSet = new Set(uniqueStrings(input.strongPoints || []).map(s => s.toLowerCase()));
    
    const track = findBestTrack(targetRole);
    let offlineMilestones: CandidateRoadmapMilestone[] = [];
    
    if (track) {
        const allTrackSkills = [...(track.core_skills || []), ...(track.tools_and_technologies || [])];
        const trackMissing = allTrackSkills.filter(
            (kw: string) => !userSkillsSet.has(kw.toLowerCase())
        );
        normalizedMissing = uniqueStrings([...normalizedMissing, ...trackMissing]);
        
        let levelKey = "beginner";
        if (currentScore > 75) levelKey = "senior";
        else if (currentScore > 50) levelKey = "mid_level";
        
        const trackRoadmaps = track.roadmaps?.[levelKey] || track.roadmaps?.["beginner"] || [];
        const phases = ["30", "60", "90"] as const;
        offlineMilestones = trackRoadmaps.slice(0, 3).map((rm: any, idx: number) => {
            return {
                phase: phases[idx] || "90",
                title: "Phase " + (idx + 1) + " - " + track.track_name,
                objective: rm.advice || "Master core concepts",
                focusSkills: rm.topics || [],
                actions: ["Study provided resources", "Apply in a mini-project"],
                resources: (rm.resources || []).map((res: any) => ({
                    title: res.title,
                    url: res.url,
                    provider: res.provider || "Offline Source",
                    kind: "course",
                    level: levelKey === "senior" ? "advanced" : (levelKey === "mid_level" ? "intermediate" : "beginner")
                })),
                deliverable: "Complete " + (rm.topics?.[0] || "core") + " module",
                expectedScore: Math.min(100, currentScore + (idx + 1) * 10)
            };
        });
    }

    const priorityGaps = normalizedMissing.slice(0, 9);
    const estimatedWeeks = input.suggestedWeeks
        ? Math.max(4, Math.min(16, Math.round(input.suggestedWeeks)))
        : (priorityGaps.length >= 8 ? 12 : priorityGaps.length >= 5 ? 10 : priorityGaps.length >= 3 ? 8 : 6);

    const targetScore = Math.min(92, Math.max(74, currentScore + Math.max(12, priorityGaps.length * 3)));
    
    if (offlineMilestones.length === 0) {
        const scoreLift = Math.max(6, targetScore - currentScore);
        const grouped = chunkArray(priorityGaps, Math.max(2, Math.ceil(priorityGaps.length / 3)));
        
        offlineMilestones = [
            {
                phase: "30",
                title: "Foundation And Core Gaps",
                objective: "Address the most critical foundational gaps.",
                focusSkills: grouped[0] || priorityGaps.slice(0, 3),
                actions: ["Complete intensive tutorials", "Update resume keywords"],
                resources: [{title: "Roadmap.sh", url: "https://roadmap.sh", provider: "Roadmap.sh", kind: "reading", level: "beginner"}],
                deliverable: "Core concept mastery",
                expectedScore: Math.min(targetScore, currentScore + Math.round(scoreLift * 0.35))
            },
            {
                phase: "60",
                title: "Advanced Application",
                objective: "Apply skills in real-world scenarios.",
                focusSkills: grouped[1] || priorityGaps.slice(3, 6),
                actions: ["Build a portfolio project", "Solve complex problems"],
                resources: [],
                deliverable: "Portfolio project",
                expectedScore: Math.min(targetScore, currentScore + Math.round(scoreLift * 0.7))
            },
            {
                phase: "90",
                title: "Interview And Specialization",
                objective: "Prepare for technical assessments.",
                focusSkills: grouped[2] || priorityGaps.slice(6, 9),
                actions: ["Mock interviews", "Deep dive into specialized topics"],
                resources: [],
                deliverable: "Interview readiness",
                expectedScore: targetScore
            }
        ];
    }

    return {
        targetRole,
        currentScore,
        targetScore,
        estimatedWeeks,
        priorityGaps,
        quickWins: priorityGaps.slice(0, 2),
        milestones: offlineMilestones,
        confidence: track ? "high" : "medium",
        generatedAt: new Date().toISOString()
    };
}

export function roadmapToMarkdown(roadmap: CandidateRoadmap): string {
    const lines: string[] = [];
    lines.push("# Learning Roadmap - " + roadmap.targetRole);
    lines.push("");
    lines.push("- Current Score: " + roadmap.currentScore + "%");
    lines.push("- Target Score: " + roadmap.targetScore + "%");
    lines.push("- Estimated Timeline: " + roadmap.estimatedWeeks + " weeks");
    lines.push("- Confidence: " + roadmap.confidence);
    lines.push("- Generated At: " + roadmap.generatedAt);
    lines.push("");

    lines.push("## Priority Gaps");
    if (roadmap.priorityGaps.length === 0) {
        lines.push("- No major gaps detected. Focus on deeper project evidence.");
    } else {
        for (const gap of roadmap.priorityGaps) {
            lines.push("- " + gap);
        }
    }
    lines.push("");

    for (const milestone of roadmap.milestones) {
        lines.push("## Phase: Day " + milestone.phase);
        lines.push("**" + milestone.title + "**");
        lines.push("*Objective:* " + milestone.objective);
        
        if (milestone.focusSkills && milestone.focusSkills.length > 0) {
            lines.push("");
            lines.push("**Focus Areas:**");
            for (const skill of milestone.focusSkills) {
                lines.push("- " + skill);
            }
        }
        
        if (milestone.resources && milestone.resources.length > 0) {
            lines.push("");
            lines.push("**Resources:**");
            for (const res of milestone.resources) {
                const link = res.url ? "[" + res.title + "](" + res.url + ")" : res.title;
                lines.push("- " + link + " (" + res.provider + ")");
            }
        }
        lines.push("");
    }

    return lines.join("\n");
}
