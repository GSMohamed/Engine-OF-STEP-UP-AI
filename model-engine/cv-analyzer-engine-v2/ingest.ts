// =====================================================================
// ingest.ts — P8: document INGESTION layer (local, offline, zero-key).
//
// Turns a raw uploaded file (PDF / DOCX / image / plain text) into clean
// SECTIONED CV/JD text, so the engine can see "which section each skill
// claim came from" instead of a flat string. Two capabilities:
//
//   1) extractRawText(file)   — PDF (embedded text, else per-page OCR via
//      pdftoppm+tesseract), DOCX (unzip word/document.xml), images
//      (tesseract OCR), plain text passthrough. Arabic OCR uses the
//      tessdata-local dir shipped next to this file (ara+eng).
//   2) extractSections(text) — multi-format section splitter covering
//      header lines ("EXPERIENCE:"), bracketed "[Experience]", numbered
//      "1. Experience", bullet "• Experience", Markdown "## Experience",
//      two-line (header then rule), Arabic equivalents, and JD sections
//      (Job Title/Responsibilities/Requirements/Qualifications...).
//
// Everything is local: poppler + tesseract + zlib only, no API keys ever.
// =====================================================================
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

export interface IngestResult {
  /** clean text of the whole document (OCR'd if needed) */
  text: string;
  /** true when any page/frame required OCR (i.e. it was a scan or image) */
  ocrUsed: boolean;
  /** how the text was obtained, for the decision audit trail */
  method: 'pdf-embedded' | 'pdf-ocr' | 'docx' | 'image-ocr' | 'plain-text';
  pages?: number;
}

export type SectionKind =
  | 'contact' | 'summary' | 'skills' | 'experience' | 'education'
  | 'projects' | 'certifications' | 'languages' | 'awards' | 'publications'
  | 'volunteer' | 'interests' | 'references' | 'other';

export interface Section {
  kind: SectionKind;
  /** the exact header text as written in the document ("" for the preamble) */
  header: string;
  text: string;
  startLine: number;
}

// ---------------------------------------------------------------------
// 1) RAW TEXT EXTRACTION
// ---------------------------------------------------------------------
const TESSDATA = path.join(__dirname, 'tessdata-local');

function run(cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): Buffer {
  return execFileSync(cmd, args, { maxBuffer: 64 * 1024 * 1024, ...opts });
}

/** OCR one image file (png/jpg/tiff) with ara+eng when local tessdata ships
 *  ara; TESSDATA_PREFIX is passed via env (this tesseract build ignores
 *  --tessdata-dir placed after the config flags). psm 3 first; when short
 *  isolated lines vanish (common with mixed AR/EN), retry with psm 11
 *  (sparse text) and keep the richer result. */
function ocrImage(file: string): string {
  const hasAra = fs.existsSync(path.join(TESSDATA, 'ara.traineddata'));
  const langs = hasAra ? 'ara+eng' : 'eng';
  const env = { ...process.env };
  if (hasAra) env.TESSDATA_PREFIX = TESSDATA;
  const attempt = (psm: string) =>
    run('tesseract', [file, 'stdout', '-l', langs, '--psm', psm], { env }).toString('utf8');
  let text = attempt('3');
  if (hasAra) {
    const sparse = attempt('11');
    // keep whichever recovered MORE non-empty lines (psm 3 tends to drop
    // short isolated Arabic headers between English lines)
    const n = (s: string) => s.split(/\n/).filter((l: string) => l.trim()).length;
    if (n(sparse) > n(text)) text = sparse;
  }
  return text;
}

/** Extract text from a PDF: embedded text first; OCR fallback per page. */
function pdfText(file: string): IngestResult {
  // -- try embedded text with layout-preserving mode
  let embedded = '';
  try {
    embedded = run('pdftotext', ['-layout', '-nopgbrk', file, '-']).toString('utf8');
  } catch { embedded = ''; }

  // meaningful embedded text => done (most real CVs export with a text layer)
  const clean = embedded.replace(/\f/g, '').trim();
  if (clean.length >= 120 && (clean.match(/\S/g) || []).length >= 100) {
    return { text: embedded, ocrUsed: false, method: 'pdf-embedded' };
  }

  // -- OCR fallback: rasterize each page then tesseract
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-ocr-'));
  try {
    run('pdftoppm', ['-r', '200', '-png', file, path.join(tmp, 'p')]);
    const pages = fs.readdirSync(tmp).filter(f => f.endsWith('.png')).sort();
    const chunks: string[] = [];
    for (const p of pages) {
      chunks.push(ocrImage(path.join(tmp, p)));
    }
    const text = chunks.join('\n\n');
    return { text, ocrUsed: true, method: 'pdf-ocr', pages: pages.length };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Extract text from DOCX (zip -> word/document.xml -> w:t runs). */
function docxText(file: string): IngestResult {
  // minimal zip reader: central directory -> local headers -> inflateRaw
  const buf = fs.readFileSync(file);
  // locate End of Central Directory (EOCD)
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('docx: not a valid zip archive');
  const nEntries = buf.readUInt16LE(eocd + 10);
  let cdOff = buf.readUInt32LE(eocd + 16);
  const texts: string[] = [];
  for (let e = 0; e < nEntries; e++) {
    if (buf.readUInt32LE(cdOff) !== 0x02014b50) break;
    const method = buf.readUInt16LE(cdOff + 10);
    const compSize = buf.readUInt32LE(cdOff + 20);
    const nameLen = buf.readUInt16LE(cdOff + 28);
    const extraLen = buf.readUInt16LE(cdOff + 30);
    const cmtLen = buf.readUInt16LE(cdOff + 32);
    const lho = buf.readUInt32LE(cdOff + 42);
    const name = buf.slice(cdOff + 46, cdOff + 46 + nameLen).toString('utf8');
    if (name === 'word/document.xml' && compSize > 0) {
      const lNameLen = buf.readUInt16LE(lho + 26);
      const lExtraLen = buf.readUInt16LE(lho + 28);
      const dataStart = lho + 30 + lNameLen + lExtraLen;
      const data = buf.slice(dataStart, dataStart + compSize);
      const xml = (method === 8
        ? inflateRawSync(data).toString('utf8')
        : data.toString('utf8'));
      // paragraph = <w:p ...>...</w:p>; inside it, concatenate <w:t> texts
      const paras = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || [];
      for (const p of paras) {
        const ts = p.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
        const line = ts.map(t =>
          t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')
           .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
        ).join('');
        if (line.trim()) texts.push(line);
      }
      break;
    }
    cdOff += 46 + nameLen + extraLen + cmtLen;
  }
  if (!texts.length) throw new Error('docx: word/document.xml empty or missing');
  return { text: texts.join('\n'), ocrUsed: false, method: 'docx' };
}

/** Public API: file path or Buffer -> raw text (with OCR when needed). */
export function extractRawText(file: string | Buffer, hint?: string): IngestResult {
  const isBuf = Buffer.isBuffer(file);
  const ext = (hint ?? (isBuf ? '' : file)).toLowerCase().split('.').pop() || '';
  const tmpPath = isBuf
    ? (() => { const p = path.join(os.tmpdir(), `ingest-${Date.now()}.${ext || 'bin'}`); fs.writeFileSync(p, file); return p; })()
    : file;
  try {
    if (ext === 'pdf' || looksLikePdf(tmpPath)) return pdfText(tmpPath);
    if (ext === 'docx') return docxText(tmpPath);
    if (['png', 'jpg', 'jpeg', 'tif', 'tiff', 'bmp', 'webp'].includes(ext)) {
      return { text: ocrImage(tmpPath), ocrUsed: true, method: 'image-ocr' };
    }
    // plain text passthrough (but a mislabeled PDF still goes to pdfText)
    const t = fs.readFileSync(tmpPath, 'utf8');
    if (looksLikePdf(tmpPath)) return pdfText(tmpPath);
    return { text: t, ocrUsed: false, method: 'plain-text' };
  } finally {
    if (isBuf) fs.rmSync(tmpPath, { force: true });
  }
}

function looksLikePdf(p: string): boolean {
  try {
    const fd = fs.openSync(p, 'r');
    const b = Buffer.alloc(5);
    fs.readSync(fd, b, 0, 5, 0);
    fs.closeSync(fd);
    return b.toString('latin1') === '%PDF-';
  } catch { return false; }
}

// ---------------------------------------------------------------------
// 2) SECTION EXTRACTION (multi-format, EN + AR)
// ---------------------------------------------------------------------
/** Section header patterns per kind. Order matters: first match wins.
 *  NOTE: no \b after Arabic words (JS \b doesn't bound Arabic letters). */
const SECTION_DEFS: { kind: SectionKind; re: RegExp }[] = [
  { kind: 'contact',    re: /^(?:contact|personal\s+information|contact\s+details)(?:\s|:|$)/i },
  { kind: 'summary',    re: /^(?:professional\s+)?(?:summary|profile|objective|about\s+me|executive\s+summary)(?:\s|:|$)/i },
  { kind: 'summary',    re: /^(?:الملخص|نبذة|الهدف\s*الوظيفي|نبذة\s*عني|ملخص\s*مهني)(?:\s|:|$)/ },
  { kind: 'skills',     re: /^(?:technical\s+)?(?:skills|core\s+skills|key\s+skills|tech(?:nical)?\s+stack|technologies|skills?\s*[-&]\s*tools)(?:\s|:|$)/i },
  { kind: 'skills',     re: /^(?:المهارات\s*التقنية|المهارات|الخبرات\s*التقنية|مهاراتي)(?:\s|:|$)/ },
  { kind: 'experience', re: /^(?:work\s+|professional\s+|employment\s+|career\s+)?(?:experience|history|employment|work\s+history)(?:\s|:|$)/i },
  { kind: 'experience', re: /^(?:الخبرة\s*العملية|الخبرات|خبرة\s*عملية|الخبرة\s*الوظيفية|الخبرات\s*العملية|الخبرة)(?:\s|:|$)/ },
  { kind: 'education',  re: /^(?:education|education\s*&?\s*training|academic\s+background)(?:\s|:|$)/i },
  { kind: 'education',  re: /^(?:التعليم|المؤهلات\s*العلمية|الدراسة|الخلفية\s*الأكاديمية)(?:\s|:|$)/ },
  { kind: 'projects',   re: /^(?:projects|selected\s+projects|personal\s+projects|academic\s+projects)(?:\s|:|$)/i },
  { kind: 'projects',   re: /^(?:المشاريع)(?:\s|:|$)/ },
  { kind: 'certifications', re: /^(?:certifications?|licenses?|courses?|training)(?:\s|:|$)/i },
  { kind: 'certifications', re: /^(?:الشهادات|الدورات|التدريب)(?:\s|:|$)/ },
  { kind: 'languages',  re: /^(?:languages)(?:\s|:|$)/i },
  { kind: 'languages',  re: /^(?:اللغات)(?:\s|:|$)/ },
  { kind: 'awards',     re: /^(?:awards?|honors?|honours?|achievements)(?:\s|:|$)/i },
  { kind: 'awards',     re: /^(?:الجوائز|الإنجازات|الانجازات)(?:\s|:|$)/ },
  { kind: 'publications', re: /^(?:publications?|research)(?:\s|:|$)/i },
  { kind: 'publications', re: /^(?:الأبحاث|المنشورات)(?:\s|:|$)/ },
  { kind: 'volunteer',  re: /^(?:volunteer(?:ing)?|community)(?:\s|:|$)/i },
  { kind: 'volunteer',  re: /^(?:التطوع|العمل\s*التطوعي)(?:\s|:|$)/ },
  { kind: 'interests',   re: /^(?:interests|hobbies|activities)(?:\s|:|$)/i },
  { kind: 'interests',   re: /^(?:الهوايات|الاهتمامات)(?:\s|:|$)/ },
  { kind: 'references', re: /^(?:references?)(?:\s|:|$)/i },
  { kind: 'references', re: /^(?:المراجع)(?:\s|:|$)/ },
];

/**
 * Accepts a header line in ANY of these shapes:
 *   "EXPERIENCE", "Experience:", "[ Experience ]", "| Experience |",
 *   "1. Experience", "1) EXPERIENCE", "# Experience", "## Experience",
 *   "• EXPERIENCE", "– Experience –", "WORK EXPERIENCE  ...",
 *   "الخبرات العملية:", "١. الخبرة العملية"
 * Returns the kind or null.
 */
function classifyHeader(line: string): SectionKind | null {
  let s = line.trim();
  if (!s) return null;
  // strip decoration from both ends: brackets, bars, numbering, bullets, markdown
  s = s.replace(/^[\s\[|({•*–—\-]+/, '');      // leading decoration
  s = s.replace(/[\s\])}|•*–—\-:]+$/, '');      // trailing decoration
  s = s.replace(/^[ivx]+[\s.)-]+/i, '');        // roman numbering
  s = s.replace(/^\d+[\s.)-]+/, '');           // arabic numbering
  s = s.replace(/^[٠-٩]+[\s.)-]+/, '');         // arabic-indic numbering
  s = s.replace(/^#+\s*/, '');                 // markdown
  s = s.trim();
  if (!s || s.length > 60) return null;         // headers are short
  // allow trailing descriptors: "Experience (2015-2020)", "Skills & Tools"
  s = s.replace(/\s*[(].*$/, '').replace(/\s*[-–—&]\s*(tools|and\s+.*)$/i, '').trim();
  for (const d of SECTION_DEFS) if (d.re.test(s)) return d.kind;
  return null;
}

/** A "rule line" (---- or ====) right under a candidate header marks it. */
function isRuleLine(line: string): boolean {
  const t = line.trim();
  return t.length >= 4 && /^[=\-_~*]{4,}$/.test(t);
}

// NOTE: JS \b word-boundary treats Arabic letters as NON-word chars, so
// /^\u0627\u0644\u062e... \b/ never matches Arabic headers. All Arabic
// patterns below therefore use explicit prefixes WITHOUT \b.
const AR = '[\u0600-\u06FF]';                     // any Arabic letter
const RE = (prefix: string, rest: string) =>
  new RegExp('^(?:' + prefix + ')' + rest);       // rest carries its own anchoring

/**
 * Split a CV/JD text into sections.
 * A line is a header when:
 *   (a) classifyHeader(line) hits,
 *   (b) it is short (<= 60 chars), AND
 *   (c) it is header-shaped: ends with ':', OR is decorated (brackets/
 *       pipes/numbering/bullets/markdown), OR is followed by a rule line,
 *       OR is a 1-2-word UPPERCASE Latin header, OR is a standalone known
 *       header word in ANY casing ("Experience", "Volunteering"), OR an
 *       Arabic-only short line matching a known Arabic header.
 * Inline "Skills: a, b" lines ALSO open a section (content after colon).
 * Everything before the first header is the 'contact' preamble.
 */
export function extractSections(text: string): Section[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const sections: Section[] = [];
  let cur: Section = { kind: 'contact', header: '', text: '', startLine: 0 };
  let i = 0;
  const flush = () => { if (cur.text.trim()) sections.push(cur); };
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    const nextIsRule = i + 1 < lines.length && isRuleLine(lines[i + 1]);
    const short = t.length > 0 && t.length <= 60;
    const wordCount = t ? t.replace(/[^\w\s\u0600-\u06FF]/g, ' ').trim().split(/\s+/).length : 0;
    const decorated = /^[([{•*#]|\||^\d+[\s.)-]|^[٠-٩]+[\s.)-]/.test(t);
    const upperLatin = wordCount > 0 && wordCount <= 2 && t === t.toUpperCase() && /[A-Z]/.test(t);
    const arabicOnly = /^[\u0600-\u06FF\s\d٠-٩:،.\-()]+$/.test(t) && wordCount > 0 && wordCount <= 4;

    // inline header: "Skills: Java, Spring" — everything after ':' is content
    const inline = t.match(/^([^:：]{2,40})[:：]\s*(.+)$/);
    if (inline && short) {
      const kind = classifyHeader(inline[1]);
      if (kind) {
        flush();
        cur = { kind, header: t.slice(0, t.indexOf(':') + 1), text: inline[2], startLine: i };
        i++;
        continue;
      }
    }

    const kind = classifyHeader(t);
    const headerish = /[:：]\s*$/.test(t) || nextIsRule || decorated || upperLatin || arabicOnly
      || (kind !== null && wordCount > 0 && wordCount <= 2);
    if (kind && short && headerish) {
      if (nextIsRule) i++;          // rule line under the header is decoration
      flush();
      cur = { kind, header: t, text: '', startLine: i };
      i++;
      continue;
    }
    cur.text += (cur.text ? '\n' : '') + line;
    i++;
  }
  flush();
  return sections.map(s => ({ ...s, text: s.text.replace(/^\n+/, '') }));
}

/**
 * Rebuild a normalized CV text with section tags so downstream
 * ontology extraction keeps its section provenance, e.g.:
 *   ## skills
 *   Python, Docker
 * Headers are preserved on the tag line (no content word is lost).
 */
export function sectionizeText(text: string): string {
  return extractSections(text)
    .map(s => `## ${s.kind} | ${s.header}\n${s.text.trim()}`)
    .join('\n\n');
}

/** All skills-section variants across formats (used to enrich listedTerms). */
export function skillsSections(text: string): string[] {
  return extractSections(text).filter(s => s.kind === 'skills').map(s => s.text);
}

// ---------------------------------------------------------------------
// 3) JD-SIDE SECTION EXTRACTION
// ---------------------------------------------------------------------
export interface JdSections {
  title?: string;
  responsibilities: string;
  requirements: string;
  niceToHave: string;
  fullText: string;
}

/**
 * Extract JD structure: Job Title line, Requirements/Qualifications block,
 * Nice-to-have block. Works with bullets, numbers, headings, Arabic too.
 * Returns fullText when nothing matches (the engine falls back to the
 * plain JD text path).
 */
export function extractJdSections(text: string): JdSections {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: JdSections = { responsibilities: '', requirements: '', niceToHave: '', fullText: text };
  let mode: 'resp' | 'req' | 'nice' | null = null;
  const titleRe = /^(?:job\s*title|position(?:\s*title)?|vacancy|الوظيفة|المسمى الوظيفي|المسمى)\s*[:\-]\s*(.+)$/i;
  const respRe = /^(?:responsibilities|duties|what\s+you.ll\s+do|role\s+summary|المسؤوليات|المهام|مهام\s+الوظيفة)\b/i;
  const reqRe = /^(?:requirements?|qualifications?|must[-\s]have|you\s+(?:have|bring)|what\s+we\s+(?:need|require)|skills\s*(?:&|and)\s*(?:qualifications|required)|المتطلبات|الشروط|المؤهلات\s*المطلوبة|المطلوب)\b/i;
  const niceRe = /^(?:nice\s+to\s+have|preferred|bonus|plus(?:es)?|good\s+to\s+have|desirable|مفضل|إضافية|ميزة\s*إضافية)\b/i;
  for (const l of lines) {
    const tm = l.match(titleRe);
    if (tm) { out.title = tm[1].trim(); continue; }
    const t = l.trim();
    if (respRe.test(t)) { mode = 'resp'; continue; }
    if (niceRe.test(t)) { mode = 'nice'; continue; }
    if (reqRe.test(t)) { mode = 'req'; continue; }
    if (mode === 'resp') out.responsibilities += l + '\n';
    else if (mode === 'req') out.requirements += l + '\n';
    else if (mode === 'nice') out.niceToHave += l + '\n';
  }
  return out;
}
