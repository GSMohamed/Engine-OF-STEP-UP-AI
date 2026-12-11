// Polyfill DOMMatrix for pdf-parse in Node.js environment
if (typeof global.DOMMatrix === 'undefined') {
    (global as any).DOMMatrix = class DOMMatrix { constructor() { return {}; } };
}
const pdfParse = require('pdf-parse');

/**
 * Helper function to extract raw text from a PDF Buffer.
 * We use a Buffer because Next.js handles file uploads as ArrayBuffers natively.
 */
export async function extractTextFromPdf(buffer: Buffer): Promise<string> {
    try {
        const data = await pdfParse(buffer);
        // Clean up excessive newlines and spaces for cleaner parsing
        const text = data.text.replace(/\n\s*\n/g, '\n').trim();
        return text;
    } catch (error: any) {
        console.error("PDF Parsing failed:", error);
        throw new Error("Failed to parse PDF document.");
    }
}
