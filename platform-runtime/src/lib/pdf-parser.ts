/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

/**
 * Hardened PDF Text Extraction Engine v2
 * 
 * Multi-strategy extraction pipeline:
 *   1. pdfjs-dist (primary) — per-page error tolerance
 *   2. pdf-parse (secondary) — dynamic import with fallback
 *   3. Raw binary text extraction (tertiary) — regex-based readable token extraction
 *   4. PDF stream object extraction (quaternary) — parses raw PDF text objects
 * 
 * Each strategy is independent and fault-tolerant.
 * The best result (most readable text) wins.
 */

const MIN_TEXT_LENGTH = 80; // Lowered from 120 to catch shorter CVs
const MAX_PDF_SIZE = 50_000_000; // 50MB safety limit

// ─── Text Normalization ───────────────────────────────────────────

function fixArabicRtlExtraction(value: string): string {
    // Some PDFs extract Arabic right-to-left properly, others extract it backward.
    // To ensure Layer 2 (Ontology) and section/date matchers always find the target,
    // we duplicate Arabic words of 2+ letters with their reversed counterpart.
    // Example: "تراكم" -> "تراكم مكرات"
    // The LLM in Layer 5 is explicitly instructed to ignore these injected artifacts natively.
    return value.replace(/[\u0600-\u06FF]{2,}/g, (match) => {
        const reversed = match.split('').reverse().join('');
        if (reversed === match) return match;
        return `${match} ${reversed}`;
    });
}

function normalizeExtractedText(value: string): string {
    const cleanText = String(value || '')
        // ⚡ CRITICAL: Convert Arabic Presentation Forms (U+FB50-U+FDFF, U+FE70-U+FEFF)
        // back to standard Arabic (U+0600-U+06FF). Many PDF engines embed Arabic glyphs
        // as presentation forms which downstream layers (ontology, section detector) cannot match.
        .normalize('NFKC')
        .replace(/\u0000/g, ' ')
        .replace(/\r/g, '\n')
        .replace(/[^\S\n]+/g, ' ')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
        
    return fixArabicRtlExtraction(cleanText);
}

/**
 * Checks if text looks like real human-readable content.
 * Supports Latin, Arabic, and mixed scripts.
 */
function isReadableText(text: string): boolean {
    if (!text || text.length < 20) return false;
    const sample = text.substring(0, 600);
    // PDF binary signatures
    if (sample.startsWith('PDF-') || sample.startsWith('%PDF')) return false;
    // Count readable word characters (Latin + Arabic + digits + spaces)
    const wordChars = (sample.match(/[a-zA-Z0-9\u0600-\u06FF\s.,;:!?@#$%&*()\-\/'"]/g) || []).length;
    const ratio = wordChars / sample.length;
    return ratio >= 0.45;
}

function uniqueLines(value: string): string {
    const seen = new Set<string>();
    const lines = normalizeExtractedText(value)
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

    const output: string[] = [];
    for (const line of lines) {
        const key = line.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        output.push(line);
    }

    return output.join('\n');
}

function mergeTextSegments(...segments: string[]): string {
    return uniqueLines(segments.filter(Boolean).join('\n'));
}

/**
 * Score text quality: higher = better readable content
 */
function scoreTextQuality(text: string): number {
    if (!text || text.length < 10) return 0;
    const sample = text.substring(0, 2000);
    
    let score = 0;
    // Length bonus (more text = better, up to a point)
    score += Math.min(text.length / 100, 30);
    
    // Word density (real words vs noise)
    const words = sample.match(/[a-zA-Z\u0600-\u06FF]{2,}/g) || [];
    score += Math.min(words.length, 40);
    
    // Has email pattern
    if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(sample)) score += 10;
    
    // Has phone pattern
    if (/(\+?\d[\d\s().\-]{6,}\d)/.test(sample)) score += 5;
    
    // Has LinkedIn or GitHub
    if (/linkedin\.com|github\.com/i.test(sample)) score += 5;
    
    // Has typical CV section headers
    const headers = ['experience', 'education', 'skills', 'summary', 'projects', 
                     'certifications', 'الخبرة', 'التعليم', 'المهارات'];
    for (const h of headers) {
        if (sample.toLowerCase().includes(h)) score += 3;
    }
    
    return score;
}

// ─── Strategy 1: pdfjs-dist ──────────────────────────────────────

async function extractWithPdfJs(buffer: Buffer): Promise<string> {
    try {
        console.log('[PDF Parser] Strategy 1: pdfjs extraction...');
        const pdfjsModule = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const pdfjsLib = (pdfjsModule as any).default || pdfjsModule;

        if (pdfjsLib.GlobalWorkerOptions) {
            const { join } = await import('path');
            const { pathToFileURL } = await import('url');
            const workerPath = join(process.cwd(), 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs');
            const workerUrl = pathToFileURL(workerPath).href;
            pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
        }

        const loadingTask = pdfjsLib.getDocument({
            data: new Uint8Array(buffer),
            useSystemFonts: true,
            isEvalSupported: false,
            disableFontFace: true,
        });
        const document = await loadingTask.promise;
        const textParts: string[] = [];
        let pagesSucceeded = 0;
        let pagesFailed = 0;

        console.log(`[PDF Parser] pdfjs document loaded, ${document.numPages} pages`);

        for (let pageIndex = 1; pageIndex <= document.numPages; pageIndex += 1) {
            try {
                const page = await document.getPage(pageIndex);
                const content = await page.getTextContent();
                const items = content.items || [];

                let lastY: number | null = null;
                const lineParts: string[] = [];

                for (const item of items) {
                    const str = typeof (item as any)?.str === 'string' ? (item as any).str : '';
                    if (!str) continue;

                    const y = (item as any)?.transform?.[5];
                    if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) {
                        lineParts.push('\n');
                    }
                    lineParts.push(str);
                    if (y !== undefined) lastY = y;
                }

                const pageText = lineParts.join('');
                if (pageText.trim()) {
                    textParts.push(pageText);
                }
                pagesSucceeded++;
            } catch (pageError) {
                pagesFailed++;
                console.warn(`[PDF Parser] pdfjs page ${pageIndex} failed (skipping):`, 
                    pageError instanceof Error ? pageError.message : pageError);
            }
        }

        try { await document.cleanup(); } catch { /* ignore */ }
        try { await document.destroy(); } catch { /* ignore */ }

        const result = normalizeExtractedText(textParts.join('\n'));
        console.log(`[PDF Parser] pdfjs result: ${result.length} chars (${pagesSucceeded} pages OK, ${pagesFailed} failed)`);
        return result;
    } catch (error) {
        console.warn('[PDF Parser] pdfjs extraction failed:', error instanceof Error ? error.message : error);
        return '';
    }
}

// ─── Strategy 2: pdf-parse ───────────────────────────────────────

async function extractWithPdfParse(buffer: Buffer): Promise<string> {
    try {
        console.log('[PDF Parser] Strategy 2: pdf-parse extraction...');

        let parseFn: any = null;

        // Try dynamic import first (ESM)
        try {
            const pdfMod: any = await import('pdf-parse');
            parseFn = pdfMod.default || pdfMod;
        } catch {
            // Try require as fallback (CJS)
            try {
                parseFn = require('pdf-parse');
                if (parseFn && typeof parseFn !== 'function') {
                    parseFn = parseFn.default || null;
                }
            } catch {
                /* both failed */
            }
        }

        if (typeof parseFn !== 'function') {
            console.warn('[PDF Parser] pdf-parse not available');
            return '';
        }

        const data = await parseFn(buffer, { max: 0 });
        const result = normalizeExtractedText(String(data?.text || ''));
        console.log(`[PDF Parser] pdf-parse result: ${result.length} chars`);
        return result;
    } catch (error) {
        console.warn('[PDF Parser] pdf-parse extraction failed:', error instanceof Error ? error.message : error);
        return '';
    }
}

// ─── Strategy 3: Raw Binary Token Extraction ─────────────────────

function extractReadableTokensFromBinary(buffer: Buffer): string {
    try {
        console.log('[PDF Parser] Strategy 3: raw binary token extraction...');
        const content = buffer.toString('latin1');
        
        // Extract readable words (Latin + Arabic + common symbols)
        const tokens = content.match(/[A-Za-z\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF+.#/@_\-]{1,}/g) || [];
        
        // Also try to find email addresses directly
        const emails = content.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
        
        // Find phone numbers
        const phones = content.match(/(\+?\d[\d\s().\-]{6,}\d)/g) || [];
        
        // Find URLs
        const urls = content.match(/(?:https?:\/\/|www\.)[^\s,;)>"']{5,}/gi) || [];
        
        const combined = [...new Set([...emails, ...phones, ...urls, ...tokens])];
        const result = normalizeExtractedText(combined.join(' '));
        console.log(`[PDF Parser] binary tokens result: ${result.length} chars`);
        return result;
    } catch (error) {
        console.warn('[PDF Parser] binary token extraction failed:', error);
        return '';
    }
}

// ─── Strategy 4: PDF Stream Object Parsing ───────────────────────

function extractFromPdfStreams(buffer: Buffer): string {
    try {
        console.log('[PDF Parser] Strategy 4: PDF stream object parsing...');
        const content = buffer.toString('latin1');
        const textParts: string[] = [];
        
        // Extract text between BT...ET (Begin/End Text) blocks
        const btEtPattern = /BT\s([\s\S]*?)ET/g;
        let match;
        while ((match = btEtPattern.exec(content)) !== null) {
            const block = match[1];
            // Extract text from Tj and TJ operators
            // Tj: (text) Tj
            const tjMatches = block.match(/\(([^)]*)\)\s*Tj/g) || [];
            for (const tj of tjMatches) {
                const textMatch = tj.match(/\(([^)]*)\)/);
                if (textMatch && textMatch[1].length > 0) {
                    textParts.push(textMatch[1]);
                }
            }
            
            // TJ: [(text) kerning (text)] TJ
            const tjArrayMatches = block.match(/\[([^\]]*)\]\s*TJ/g) || [];
            for (const tja of tjArrayMatches) {
                const innerTexts = tja.match(/\(([^)]*)\)/g) || [];
                const combined = innerTexts
                    .map(t => t.replace(/^\(|\)$/g, ''))
                    .join('');
                if (combined.length > 0) {
                    textParts.push(combined);
                }
            }
        }
        
        // Decode basic PDF escape sequences
        const decoded = textParts
            .map(part => part
                .replace(/\\n/g, '\n')
                .replace(/\\r/g, '\r')
                .replace(/\\t/g, '\t')
                .replace(/\\\(/g, '(')
                .replace(/\\\)/g, ')')
                .replace(/\\\\/g, '\\')
            )
            .join(' ');
        
        const result = normalizeExtractedText(decoded);
        console.log(`[PDF Parser] stream parsing result: ${result.length} chars`);
        return result;
    } catch (error) {
        console.warn('[PDF Parser] stream parsing failed:', error);
        return '';
    }
}

// ─── Main Parser: Best-of-N Strategy ─────────────────────────────

/**
 * Extracts readable text from a PDF buffer.
 * Uses a best-of-N strategy: runs all available extractors and picks the best result.
 */
export async function parsePDF(buffer: Buffer): Promise<string> {
    console.log(`[parsePDF] Starting PDF extraction, buffer size: ${buffer.length} bytes`);

    if (buffer.length > MAX_PDF_SIZE) {
        console.warn(`[parsePDF] File too large (${buffer.length} bytes > ${MAX_PDF_SIZE}). Skipping.`);
        return '';
    }

    // Run Strategy 1 (pdfjs) and Strategy 2 (pdf-parse) in parallel for speed
    const [pdfjsText, pdfParseText] = await Promise.all([
        extractWithPdfJs(buffer),
        extractWithPdfParse(buffer),
    ]);

    // Score the results
    const results: Array<{ name: string; text: string; score: number }> = [];

    if (pdfjsText) {
        results.push({ name: 'pdfjs', text: pdfjsText, score: scoreTextQuality(pdfjsText) });
    }
    if (pdfParseText) {
        results.push({ name: 'pdf-parse', text: pdfParseText, score: scoreTextQuality(pdfParseText) });
    }

    // Merge pdfjs + pdf-parse for a combined result
    const merged = mergeTextSegments(pdfjsText, pdfParseText);
    if (merged && merged.length > Math.max(pdfjsText.length, pdfParseText.length)) {
        results.push({ name: 'merged', text: merged, score: scoreTextQuality(merged) });
    }

    // If no good result yet, try Strategy 3 and 4
    const bestSoFar = results.sort((a, b) => b.score - a.score)[0];
    
    if (!bestSoFar || bestSoFar.score < 20 || !isReadableText(bestSoFar.text) || bestSoFar.text.length < MIN_TEXT_LENGTH) {
        console.log('[parsePDF] Primary strategies insufficient, trying fallback strategies...');
        
        const streamText = extractFromPdfStreams(buffer);
        if (streamText) {
            results.push({ name: 'stream-parse', text: streamText, score: scoreTextQuality(streamText) });
        }
        
        const binaryText = extractReadableTokensFromBinary(buffer);
        if (binaryText) {
            results.push({ name: 'binary-tokens', text: binaryText, score: scoreTextQuality(binaryText) });
        }

        // Try merging all results
        const allMerged = mergeTextSegments(pdfjsText, pdfParseText, streamText, binaryText);
        if (allMerged && allMerged.length > 0) {
            results.push({ name: 'all-merged', text: allMerged, score: scoreTextQuality(allMerged) });
        }
    }

    // Pick the best result
    results.sort((a, b) => b.score - a.score);

    if (results.length > 0) {
        const best = results[0];
        console.log(`[parsePDF] Best strategy: "${best.name}" (score: ${best.score}, ${best.text.length} chars)`);
        
        // Log all strategies for debugging
        for (const r of results) {
            console.log(`  → ${r.name}: score=${r.score}, chars=${r.text.length}`);
        }

        if (isReadableText(best.text) && best.text.length >= MIN_TEXT_LENGTH) {
            console.log(`[parsePDF] ✅ Success: ${best.text.length} chars via "${best.name}"`);
            console.log(`[parsePDF] Preview: ${best.text.substring(0, 200)}`);
            return best.text;
        }

        // Even if quality is low, return the best we have if it has some content
        if (best.text.length >= 30) {
            console.log(`[parsePDF] ⚠️ Low quality but returning best available: ${best.text.length} chars via "${best.name}"`);
            return best.text;
        }
    }

    console.log('[parsePDF] ❌ All strategies failed. No readable text extracted.');
    return '';
}
