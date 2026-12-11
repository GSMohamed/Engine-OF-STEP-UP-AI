
import { cleanExtractedText } from './cv-parser';

export function extractReadableTextFromBinary(buffer: Buffer): string {
    const content = buffer.toString('binary');
    let text = '';
    for (let i = 0; i < content.length; i++) {
        const code = content.charCodeAt(i);
        if ((code >= 32 && code <= 126) || code === 10 || code === 13) {
            text += String.fromCharCode(code);
        } else if (text.length > 0 && text[text.length - 1] !== ' ') {
            text += ' ';
        }
    }
    text = text.replace(/\s+/g, ' ').trim();
    if (text.length < 50) return '';
    return text;
}

async function extractTextFromDOCX(buffer: Buffer): Promise<string> {
    try {
        const mammothModule = await import('mammoth');
        const mammothClient = (mammothModule as any).default || mammothModule;
        const result = await mammothClient.extractRawText({ buffer });
        const cleanedText = cleanExtractedText(result?.value || '');

        if (cleanedText.length >= 80) return cleanedText;
    } catch (error) {}

    try {
        const content = buffer.toString('utf8', 0, Math.min(buffer.length, 4_000_000));
        const textMatches = content.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || [];
        const extractedText = textMatches.map((match) => match.replace(/<[^>]+>/g, '')).join(' ');
        const cleanedText = cleanExtractedText(extractedText);
        if (cleanedText.length >= 40) return cleanedText;
    } catch (error) {}

    return extractReadableTextFromBinary(buffer);
}

export async function extractTextFromFile(file: File): Promise<string> {
    try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const isPDF = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const isDOCX = file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            || file.name.toLowerCase().endsWith('.docx')
            || file.type === 'application/msword' || file.name.toLowerCase().endsWith('.doc');

        if (isPDF) {
            const { extractTextFromPdf } = await import('./cv-parser/pdf-helper');
            return cleanExtractedText(await extractTextFromPdf(buffer));
        } else if (isDOCX) {
            return await extractTextFromDOCX(buffer);
        } else {
            const text = buffer.toString('utf8');
            return cleanExtractedText(text);
        }
    } catch (error: any) {
        throw new Error("Failed to extract text from file: " + error.message);
    }
}
