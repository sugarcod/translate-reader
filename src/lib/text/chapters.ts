export interface RawChapter {
  title: string;
  paragraphs: string[];
}

const HEADING_RES: RegExp[] = [
  /^(?:chapter|part|book|prologue|epilogue|preface|introduction|afterword|interlude)\b[\s\S]{0,80}$/i,
  /^(?:kapitel|teil|buch|prolog|epilog|vorwort|nachwort|einleitung)\b[\s\S]{0,80}$/i,
  /^(?:chapitre|partie|livre|prologue|épilogue|préface|introduction|avant-propos)\b[\s\S]{0,80}$/i,
  /^(?:פרק|חלק|ספר|פרולוג|אפילוג|הקדמה|מבוא)(?:\s[\s\S]{0,60})?$/,
  /^(?:глава|часть|пролог|эпилог|предисловие)\b[\s\S]{0,80}$/i,
  /^(?:[IVXLCDM]+|\d{1,3})\.?$/,
  /^(?:[IVXLCDM]+|\d{1,3})[.:)]\s+\S[\s\S]{0,60}$/,
  /^\d+\s*$/,
];

export function isHeading(line: string): boolean {
  const l = line.trim();
  if (!l || l.length > 90) return false;
  if (/[.,;:!?]$/.test(l) && !/^(?:[IVXLCDM]+|\d{1,3})\.$/.test(l)) return false;
  if (HEADING_RES.some((re) => re.test(l))) return true;
  // SHORT ALL-CAPS line (Latin) — typical of plain-text headings
  const letters = l.replace(/[^\p{L}]/gu, '');
  return letters.length >= 3 && l.split(/\s+/).length <= 8 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
}

const MAX_CHAPTER_WORDS = 4000;

/** Split very long chapters (or one flat text) into readable parts. */
export function chunkChapters(chapters: RawChapter[]): RawChapter[] {
  const out: RawChapter[] = [];
  for (const ch of chapters) {
    const words = ch.paragraphs.reduce((a, p) => a + p.split(/\s+/).length, 0);
    if (words <= MAX_CHAPTER_WORDS * 1.5) {
      out.push(ch);
      continue;
    }
    let part: string[] = [];
    let count = 0;
    let n = 1;
    for (const p of ch.paragraphs) {
      part.push(p);
      count += p.split(/\s+/).length;
      if (count >= MAX_CHAPTER_WORDS) {
        out.push({ title: ch.title + ' · часть ' + n++, paragraphs: part });
        part = [];
        count = 0;
      }
    }
    if (part.length) out.push({ title: n > 1 ? ch.title + ' · часть ' + n : ch.title, paragraphs: part });
  }
  return out;
}

/** Turn plain text (paragraphs separated by blank lines or line breaks) into chapters by heading detection. */
export function detectChapters(text: string, fallbackTitle = 'Текст'): RawChapter[] {
  const normalized = text.replace(/\r\n?/g, '\n').replace(/\u00AD/g, '');
  const hasBlankLines = /\n\s*\n/.test(normalized);
  const blocks = hasBlankLines ? normalized.split(/\n\s*\n+/) : normalized.split('\n');
  const chapters: RawChapter[] = [];
  let current: RawChapter = { title: fallbackTitle, paragraphs: [] };
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (isHeading(lines[0])) {
      if (current.paragraphs.length) chapters.push(current);
      let title = lines[0];
      let restLines = lines.slice(1);
      // "CHAPTER I" followed by a subtitle line
      if (restLines.length && restLines[0].length < 70 && !/[.!?]$/.test(restLines[0]) && /^(?:chapter|kapitel|chapitre|פרק|глава|[IVXLCDM]+\.?$|\d+\.?$)/i.test(title)) {
        title += '. ' + restLines[0];
        restLines = restLines.slice(1);
      }
      current = { title, paragraphs: [] };
      if (restLines.length) current.paragraphs.push(restLines.join(' '));
      continue;
    }
    // unwrap hard-wrapped lines inside a paragraph; join hyphenated breaks
    const para = lines.reduce((acc, l) => (acc ? (acc.endsWith('-') && /^\p{Ll}/u.test(l) ? acc.slice(0, -1) + l : acc + ' ' + l) : l), '');
    current.paragraphs.push(para);
  }
  if (current.paragraphs.length) chapters.push(current);
  if (!chapters.length) return [];
  return chunkChapters(chapters);
}
