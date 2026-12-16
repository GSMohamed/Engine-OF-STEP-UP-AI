// =====================================================================
// test-ingest.ts — P8 ingest contracts (local, offline).
//
// Run: npx tsx test-ingest.ts
//
// Clauses:
//   [1] multi-format section headers (13 kinds x EN shapes) parse
//   [2] Arabic section headers parse (with decoration + Arabic numbering)
//   [3] numbered / bracketed / bulleted / markdown / rule-line variants
//   [4] skillsSections collects ALL skills sections (incl. "TECH STACK")
//   [5] PDF embedded-text path (real PDF, no OCR)
//   [6] PDF OCR fallback path (image-only PDF, ara+eng)
//   [7] DOCX path (OOXML via zlib, no external dep)
//   [8] image OCR path (png with Arabic + English text)
//   [9] JD section extraction (title + responsibilities + requirements)
//   [10] sectionizeText round-trip keeps all content words
//   [11] OCR Arabic CV sanity: recognizable skill tokens survive
//   [12] fail-closed: garbage input to extractRawText throws cleanly
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { extractRawText, extractSections, sectionizeText, skillsSections, extractJdSections, type Section } from './ingest';

const PASS: string[] = [], FAIL: string[] = [];
const check = (name: string, cond: boolean, detail = '') => {
  (cond ? PASS : FAIL).push(name);
  console.log(`  ${cond ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

function kindsOf(sections: Section[]): string[] { return sections.map(s => s.kind); }

async function main() {
  console.log('== P8 ingest contract tests ==');

  // ---- [1] English multi-format headers -----------------------------
  const enCv = `John Smith
john@example.com | +20 100 000 0000

SUMMARY:
Backend engineer with 6 years building APIs.

TECHNICAL SKILLS
Python, Django, PostgreSQL, Docker, Kubernetes, AWS

[ Experience ]
- Senior Backend Developer at Acme (2021 - Present)
- Backend Developer at Beta (2018 - 2021)

EDUCATION
B.Sc. Computer Science, Cairo University (2014 - 2018)

1. Projects
Realtime chat microservice (WebSockets, Redis)

Certifications:
AWS Solutions Architect Associate

LANGUAGES
Arabic (native), English (fluent)

| AWARDS |
Employee of the year 2022

Volunteering
Taught Python to 40 students

INTERESTS:
Chess, robotics

References
Available upon request`;
  const enSecs = extractSections(enCv);
  const enKinds = kindsOf(enSecs);
  check('[1] English headers: 12 sections parsed', enKinds.length >= 12, `kinds=${enKinds.length} ${enKinds.join(',')}`);
  check('[1] summary section present', enKinds.includes('summary'));
  check('[1] skills section present', enKinds.includes('skills'));
  check('[1] experience section present (bracketed)', enKinds.includes('experience'));
  check('[1] education section present', enKinds.includes('education'));
  check('[1] projects (numbered) present', enKinds.includes('projects'));
  check('[1] certifications (colon style) present', enKinds.includes('certifications'));
  check('[1] languages present', enKinds.includes('languages'));
  check('[1] awards (bar style) present', enKinds.includes('awards'));
  check('[1] volunteer present', enKinds.includes('volunteer'));
  check('[1] interests present', enKinds.includes('interests'));
  check('[1] references present', enKinds.includes('references'));
  const skillsSec = enSecs.find(s => s.kind === 'skills');
  check('[1] skills content carries Python+Docker', !!skillsSec && /Python/.test(skillsSec.text) && /Docker/.test(skillsSec.text));

  // ---- [2] Arabic headers -------------------------------------------
  const arCv = `محمد أحمد
mohamed@example.com

الملخص المهني:
مهندس backend بخبرة 6 سنوات في بناء واجهات APIs.

المهارات التقنية:
Python، Django، PostgreSQL، Docker، Kubernetes

٢. الخبرة العملية
- مطور backend أول في شركة X (2021 - حتى الآن)

التعليم
بكالوريوس علوم الحاسب - جامعة القاهرة

المشاريع:
خدمة توصيل رسائل فورية

الشهادات
AWS Solutions Architect

اللغات:
العربية (اللغة الأم)، الإنجليزية (جيد جدا)`;
  const arSecs = extractSections(arCv);
  const arKinds = kindsOf(arSecs);
  check('[2] Arabic headers parsed >= 6 sections', arKinds.length >= 6, `kinds=${arKinds.join(',')}`);
  check('[2] Arabic skills section present', arKinds.includes('skills') && /Python/.test(arSecs.find(s => s.kind === 'skills')!.text));
  check('[2] Arabic experience (Arabic numbering) present', arKinds.includes('experience'));
  check('[2] Arabic education present', arKinds.includes('education'));
  check('[2] Arabic projects present', arKinds.includes('projects'));
  check('[2] Arabic languages present', arKinds.includes('languages'));

  // ---- [3] decoration variants ---------------------------------------
  const deco = `x
## Experience
a

** skills:
b

---
# Projects
c`;
  const decoKinds = kindsOf(extractSections(deco));
  check('[3] markdown ## experience', decoKinds.includes('experience'));
  check('[3] bold skills line', decoKinds.includes('skills'));
  check('[3] hash projects', decoKinds.includes('projects'));

  // ---- [4] multiple skills sections -----------------------------------
  const two = `a
Skills: Java, Spring
Experience
b
Technical Skills: Kotlin, Ktor`;
  const sk = skillsSections(two);
  check('[4] both skills sections collected', sk.length === 2, `n=${sk.length}`);
  check('[4] second skills has Kotlin', sk.length > 1 && /Kotlin/.test(sk[1]));

  // ---- [5] PDF embedded text -------------------------------------------
  // build a real PDF with a text layer via enscript-like minimal PDF writer
  const pdfEmbed = makeTextPdf([
    'Ahmed Ali',
    'SUMMARY:',
    'Data engineer with 5 years in ETL and pipelines.',
    'TECHNICAL SKILLS',
    'Python, Airflow, Spark, Snowflake, dbt',
    'EXPERIENCE',
    'Data Engineer at Nile (2021 - Present)',
    'EDUCATION',
    'B.Sc. Statistics',
  ]);
  fs.writeFileSync('/tmp/t-embed.pdf', pdfEmbed);
  const emb = extractRawText('/tmp/t-embed.pdf');
  check('[5] embedded-text PDF: no OCR needed', emb.method === 'pdf-embedded' && !emb.ocrUsed, `method=${emb.method}`);
  check('[5] embedded text has SKILLS header + skills', /TECHNICAL SKILLS/i.test(emb.text) && /Airflow/.test(emb.text));
  const embSecs = kindsOf(extractSections(emb.text));
  check('[5] sections parse from embedded PDF', embSecs.includes('skills') && embSecs.includes('experience') && embSecs.includes('education'), embSecs.join(','));

  // ---- [6] PDF OCR fallback -------------------------------------------
  // image-only PDF: render text to PDF then rasterize to an image PDF via
  // tesseract's own pdf output (single command, fully local)
  const png1 = makeTextImage('Profession\nPython developer\nTECHNICAL SKILLS\nDjango, Flask');
  fs.writeFileSync('/tmp/t-img1.png', png1);
  execFileSync('tesseract', ['/tmp/t-img1.png', '/tmp/t-ocr', '-l', 'eng', 'pdf', '--tessdata-dir', path.join(__dirname, 'tessdata-local')]);
  const ocrRes = extractRawText('/tmp/t-ocr.pdf');
  check('[6] image-only PDF -> OCR used', ocrRes.method === 'pdf-ocr' && ocrRes.ocrUsed, `method=${ocrRes.method}`);
  check('[6] OCR recovers the skills line', /Django/.test(ocrRes.text), JSON.stringify(ocrRes.text.slice(0, 120)));
  const ocrSecs = kindsOf(extractSections(ocrRes.text));
  check('[6] sections parse from OCR text', ocrSecs.includes('skills'), ocrSecs.join(','));

  // ---- [7] DOCX --------------------------------------------------------
  const docx = makeDocx([
    ['Sara Hassan', 'p'],
    ['SKILLS', 'p'],
    ['TypeScript, React, Node.js, GraphQL', 'p'],
    ['Experience', 'p'],
    ['Frontend Developer at Zed (2020 - Present)', 'p'],
  ]);
  fs.writeFileSync('/tmp/t-cv.docx', docx);
  const dx = extractRawText('/tmp/t-cv.docx');
  check('[7] docx method', dx.method === 'docx');
  check('[7] docx text has all paragraphs', /TypeScript/.test(dx.text) && /Zed/.test(dx.text));
  const dxSecs = kindsOf(extractSections(dx.text));
  check('[7] docx sections parse (skills + experience)', dxSecs.includes('skills') && dxSecs.includes('experience'), dxSecs.join(','));

  // ---- [8] image OCR (png with AR+EN) ------------------------------------
  const png2 = makeArImage('الطول (cm) Height\nName: Omar Nasser\nTitle: DevOps Engineer\nالخبرات العملية\nKubernetes - Terraform - Ansible');
  fs.writeFileSync('/tmp/t-img2.png', png2);
  const img = extractRawText('/tmp/t-img2.png');
  check('[8] image -> image-ocr', img.method === 'image-ocr' && img.ocrUsed);
  check('[8] OCR reads English skill tokens', /Kubernetes/.test(img.text) || /Terraform/.test(img.text), JSON.stringify(img.text.slice(0, 100)));
  check('[8] OCR reads some Arabic', /[\u0600-\u06FF]/.test(img.text));

  // ---- [9] JD sections ---------------------------------------------------
  const jd = `Job Title: Senior Data Engineer
We are hiring!

Responsibilities:
- Build and maintain ETL pipelines
- Own the data platform

Requirements:
- 5+ years of Python
- Strong SQL and Spark

Nice to have:
- Airflow experience`;
  const jds = extractJdSections(jd);
  check('[9] JD title parsed', jds.title === 'Senior Data Engineer', jds.title);
  check('[9] responsibilities block', /ETL pipelines/.test(jds.responsibilities));
  check('[9] requirements block', /Spark/.test(jds.requirements));
  check('[9] nice-to-have block', /Airflow/.test(jds.niceToHave));

  // ---- [10] sectionize round-trip ------------------------------------------
  const rt = sectionizeText(enCv);
  const rtWords = new Set(rt.toLowerCase().match(/[a-z]{4,}/g) || []);
  const srcWords = new Set(enCv.toLowerCase().match(/[a-z]{4,}/g) || []);
  const missing = [...srcWords].filter(w => !rtWords.has(w));
  check('[10] sectionize keeps every word', missing.length === 0, `missing=${missing.slice(0, 5).join(',')}`);

  // ---- [11] OCR Arabic CV end-to-end ---------------------------------------
  const png3 = makeArImage('Name: Mahmoud Adel\nالمهارات التقنية\nPython - Django - PostgreSQL - Docker\nالخبرة العملية\nمطور برمجيات 2019 - 2025');
  fs.writeFileSync('/tmp/t-img3.png', png3);
  const ar = extractRawText('/tmp/t-img3.png');
  const arImgSecs = extractSections(ar.text);
  check('[11] OCR Arabic CV: skills section found', arImgSecs.some(s => s.kind === 'skills'), kindsOf(arImgSecs).join(','));
  check('[11] OCR Arabic CV: >= 1 English skill survives', /Python|Django|Docker/.test(ar.text));

  // ---- [12] fail-closed ------------------------------------------------------
  let threw = false;
  try {
    // a .docx-named buffer that is NOT a zip must throw (docxText throws)
    const bad = Buffer.from('garbage not a zip at all \x00\x01\x02');
    fs.writeFileSync('/tmp/t-bad.docx', bad);
    extractRawText('/tmp/t-bad.docx');
  } catch { threw = true; }
  check('[12] garbage docx throws cleanly', threw);

  console.log(`\n== P8 ingest: ${PASS.length} passed, ${FAIL.length} failed ==`);
  if (FAIL.length) { console.log('FAILED:', FAIL); process.exit(1); }
}

// ---------------- helpers: local test-file makers ---------------------
function makeTextPdf(lines: string[]): Buffer {
  // minimal single-page PDF with Helvetica text; page width 612 x 792
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const content = lines.map((l, i) => `BT /F1 12 Tf 50 ${740 - 18 * i} Td (${esc(l)}) Tj ET`).join('\n');
  const objs: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

function makeTextImage(text: string): Buffer {
  // rasterize a text PDF page to png (poppler is guaranteed here)
  const pdf = makeTextPdf(text.split('\n'));
  fs.writeFileSync('/tmp/t-tmp.pdf', pdf);
  execFileSync('pdftoppm', ['-png', '-r', '150', '/tmp/t-tmp.pdf', '/tmp/t-tmp']);
  const png = fs.readFileSync('/tmp/t-tmp-1.png');
  fs.rmSync('/tmp/t-tmp-1.png', { force: true });
  return png;
}

/** Arabic-capable image via Pillow (FreeSerif + raqm shaping), for OCR tests. */
function makeArImage(text: string): Buffer {
  const script = `
from PIL import Image, ImageDraw, ImageFont
import sys
font = ImageFont.truetype('/usr/share/fonts/truetype/freefont/FreeSerif.ttf', 40)
lines = ${JSON.stringify(text)}.split('\\n')
img = Image.new('RGB', (1400, 90 * len(lines) + 40), 'white')
d = ImageDraw.Draw(img)
for i, l in enumerate(lines):
    d.text((40, 20 + 90 * i), l, font=font, fill='black')
img.save('/tmp/t-ar-img.png')
`;
  fs.writeFileSync('/tmp/t-ar-img.py', script);
  execFileSync('python3', ['/tmp/t-ar-img.py']);
  return fs.readFileSync('/tmp/t-ar-img.png');
}

function makeDocx(paras: [string, string][]): Buffer {
  // minimal OOXML zip: [Content_Types].xml + _rels/.rels + word/document.xml
  const files: [string, string][] = [
    ['[Content_Types].xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.map(([t]) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`],
  ];
  return makeZip(files);
}

function makeZip(files: [string, string][]): Buffer {
  // minimal zip writer (store + deflate via zlib.deflateRawSync)
  const { deflateRawSync } = require('node:zlib') as typeof import('node:zlib');
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nameB = Buffer.from(name, 'utf8');
    const dataB = Buffer.from(content, 'utf8');
    const comp = deflateRawSync(dataB);
    const crc = crc32(dataB);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);           // version
    local.writeUInt16LE(0, 6);            // flags
    local.writeUInt16LE(8, 8);            // deflate
    local.writeUInt16LE(0, 10); local.writeUInt16LE(0, 12); // time/date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(dataB.length, 22);
    local.writeUInt16LE(nameB.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameB, comp);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(comp.length, 20);
    cd.writeUInt32LE(dataB.length, 24);
    cd.writeUInt16LE(nameB.length, 28);
    cd.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([cd, nameB]));
    offset += local.length + nameB.length + comp.length;
  }
  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, eocd]);
}

function crc32(buf: Buffer): number {
  let c: number;
  if (!crcTable) {
    crcTable = [];
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
let crcTable: number[] | undefined;

main().catch(e => { console.error(e); process.exit(1); });
