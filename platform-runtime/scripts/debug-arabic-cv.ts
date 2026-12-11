import { extractCandidateJobTitles, extractCandidateData } from '../src/lib/cv-parser/nlp-parser';
import { auditCvStructureAndMetrics } from '../src/lib/patterns/ats-audit';
import fs from 'fs';
import path from 'path';

const tracks = JSON.parse(fs.readFileSync('src/data/tracks_data.json', 'utf-8'));
const allSkillsSet = new Set<string>();
tracks.forEach((t: any) => {
  (t.core_skills || []).forEach((s: string) => allSkillsSet.add(s.trim()));
  (t.tools_and_technologies || []).forEach((s: string) => allSkillsSet.add(s.trim()));
});
const globalSkillsGlossary = Array.from(allSkillsSet);

const arabicText = `أحمد مصطفى
مهندس برمجيات
ملخص مهني:
أخصائي متميز بخبرة أكثر من 4 سنوات في تطوير وإدارة أنظمة Backend Developer.
الخبرات العملية:
أخصائي في شركة الحلول التقنية (2020 - حالياً)
- قمت بتطوير حلول برمجية متكاملة رفعت من كفاءة العمل بمعدل 35%.
- إدارة وتطوير البنية باستخدام Docker و Kubernetes.
المهارات: Node.js, Python, PostgreSQL, Docker, Redis
التعليم: بكالوريوس في علوم الحاسب والمعلومات (2020)`;

console.log('--- Debugging Arabic CV ---');
const role = extractCandidateJobTitles(arabicText);
console.log('Role:', role);

const data = extractCandidateData(arabicText, globalSkillsGlossary);
console.log('Experience:', data.candidateExp);
console.log('Skills:', data.candidateSkills);
console.log('Education:', data.education);

const audit = auditCvStructureAndMetrics(arabicText);
console.log('ATS Audit Sections:', audit.sections);
console.log('ATS Quant Count:', audit.quantification);
