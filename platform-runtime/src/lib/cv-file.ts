const PDF_MIME = 'application/pdf';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const MAX_CV_FILE_BYTES = 8 * 1024 * 1024;
export const ALLOWED_CV_EXTENSIONS = ['.pdf', '.docx'] as const;

const GENERIC_CV_FILE_TOKENS = new Set([
    'cv',
    'resume',
    'resum',
    'curriculumvitae',
    'mycv',
    'myresume',
    'profile',
    'document',
    'doc',
    'file',
    'updatedcv',
    'updatedresume',
]);

export function getCvFileExtension(fileName: string): string {
    const index = fileName.lastIndexOf('.');
    if (index === -1) return '';
    return fileName.slice(index).toLowerCase();
}

function normalizeCvFileName(raw: string): string {
    return String(raw || '')
        .normalize('NFKC')
        .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/(\.(?:pdf|docx))(?:\s*\1)+$/iu, '$1');
}

function getCvBaseName(fileName?: string): string {
    const value = normalizeCvFileName(String(fileName || ''));
    const extMatch = value.match(/\.(pdf|docx)\s*$/iu);
    if (!extMatch) return value;
    return value.slice(0, extMatch.index).trim();
}

function sanitizeNameToken(value: string): string {
    return String(value || '')
        .normalize('NFKC')
        .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function titleCaseToken(value: string): string {
    const raw = String(value || '').trim();
    if (!raw) return '';
    return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

export function hasAllowedCvExtension(fileName: string): boolean {
    const extension = getCvFileExtension(fileName);
    return ALLOWED_CV_EXTENSIONS.includes(extension as typeof ALLOWED_CV_EXTENSIONS[number]);
}

export function hasAllowedCvMime(file: File, extension: string): boolean {
    if (!file.type || file.type === 'application/octet-stream') return true;
    if (extension === '.pdf') return file.type === PDF_MIME;
    if (extension === '.docx') return file.type === DOCX_MIME;
    return false;
}

export async function matchesExpectedCvSignature(file: File, extension: string): Promise<boolean> {
    const buffer = Buffer.from(await file.arrayBuffer());

    if (extension === '.pdf') {
        const header = buffer.subarray(0, 5).toString('ascii');
        return header === '%PDF-';
    }

    if (extension === '.docx') {
        const sig0 = buffer[0];
        const sig1 = buffer[1];
        return sig0 === 0x50 && sig1 === 0x4B;
    }

    return false;
}

export function isAtsFriendlyFileName(fileName?: string, isTrainingMode: boolean = false): boolean {
    const raw = normalizeCvFileName(String(fileName || ''));
    if (!raw.trim()) return false;

    const extMatch = raw.match(/\.(pdf|docx)\s*$/iu);
    if (!extMatch) return false;
    const extension = String(extMatch[1] || '').toLowerCase();

    // Relaxed for training: If the base is purely numeric (like Kaggle IDs), it's acceptable
    let base = raw.slice(0, extMatch.index).trim();
    if (isTrainingMode && /^\d{5,15}$/.test(base)) return true;

    base = base
        .replace(/[\u2010\u2011\u2012\u2013\u2014]+/g, '-')
        .replace(/[.\s]+$/g, '')
        .replace(/\s*[-_]\s*/g, '-')
        .replace(/\s+/g, '-')
        .trim();

    if (!base) return false;

    const tokens = base
        .split(/[-_\s]+/)
        .map((token) => token.trim())
        .filter(Boolean);

    // If it's a very short name or just an ID, it's generally okay for training/test
    if (isTrainingMode && tokens.length < 2) return true;

    // Standard strict checks for non-training mode
    if (!isTrainingMode) {
        if (tokens.length < 3) return false;
        
        const normalizedTokens = tokens.map((token) =>
            token.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''),
        );

        const suffixTokens = new Set([
            'resume', 'cv', 'السيرة', 'السيرةالذاتية', 'سيرة', 'سيره', 'بروفايل'
        ]);

        const hasSuffix = normalizedTokens.some((token) => suffixTokens.has(token));
        if (!hasSuffix) return false;

        const nameTokens = normalizedTokens.filter((token) => !suffixTokens.has(token) && !/^v?\d{1,2}$/i.test(token));
        if (nameTokens.length < 1) return false;
    }

    return extension === 'pdf' || extension === 'docx';
}

export function needsCandidateNameForCvFileName(fileName?: string): boolean {
    const base = getCvBaseName(fileName)
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (!base) return true;

    const tokens = base
        .split(/[-_\s]+/)
        .map((token) => token.trim())
        .filter(Boolean)
        .map((token) => token.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''))
        .filter((token) => token && !/^v?\d{1,3}$/i.test(token));

    if (tokens.length === 0) return true;
    if (tokens.length === 1) return GENERIC_CV_FILE_TOKENS.has(tokens[0]);

    const nonGenericTokens = tokens.filter((token) => !GENERIC_CV_FILE_TOKENS.has(token));
    return nonGenericTokens.length < 2;
}

export function suggestAtsFriendlyCvFileName(fileName?: string, candidateName?: string): string {
    const extension = getCvFileExtension(String(fileName || '')) === '.docx' ? '.docx' : '.pdf';
    const source = sanitizeNameToken(candidateName || getCvBaseName(fileName));

    const genericSuffix = new Set(['resume', 'cv', 'profile', 'document', 'file']);
    const tokens = source
        .split(/[-_\s]+/)
        .map((token) => token.trim())
        .filter(Boolean)
        .map((token) => token.replace(/[^\p{L}\p{N}]/gu, ''))
        .filter(Boolean)
        .filter((token) => !genericSuffix.has(token.toLowerCase()));

    const picked = tokens.length >= 2
        ? tokens.slice(0, 3)
        : ['Candidate', 'Profile'];

    const normalized = picked
        .map((token) => titleCaseToken(token))
        .filter(Boolean)
        .join('-');

    return `${normalized || 'Candidate-Profile'}-Resume${extension}`;
}
