import type { SourceLanguage } from '../languages';

const ABBREVIATIONS: Record<SourceLanguage, string[]> = {
  en: ['mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'mt', 'vs', 'etc', 'e.g', 'i.e', 'cf', 'inc', 'ltd', 'co', 'corp', 'no', 'vol', 'fig', 'gen', 'col', 'lt', 'sgt', 'capt', 'rev', 'hon', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec', 'a.m', 'p.m', 'u.s', 'u.k', 'approx', 'dept', 'est', 'ave', 'blvd'],
  de: ['z.b', 'd.h', 'u.a', 'usw', 'bzw', 'ca', 'vgl', 'evtl', 'ggf', 'dr', 'prof', 'hr', 'fr', 'nr', 'str', 'bzw', 'inkl', 'etc', 'u.s.w', 's', 'sog', 'z.t', 'o.ä', 'u.ä', 'jh', 'mio', 'mrd', 'abs', 'bd', 'chr', 'dgl', 'geb', 'gest', 'max', 'min', 'mind', 'tel', 'v.a', 'zzgl'],
  fr: ['m', 'mm', 'mme', 'mmes', 'mlle', 'mlles', 'dr', 'pr', 'me', 'st', 'ste', 'etc', 'cf', 'ex', 'p.ex', 'av', 'apr', 'bd', 'chap', 'env', 'éd', 'fig', 'n°', 'no', 'p', 'vol', 'janv', 'févr', 'sept', 'oct', 'nov', 'déc', 'c.-à-d', 'cie'],
  he: ['וכו', 'וגו', 'עמ', 'ד"ר', 'פרופ', 'רח', 'מס'],
};

const TERMINATORS = new Set(['.', '!', '?', '…', '\u05C3', '。', '‼', '⁇', '⁈', '⁉']);
const CLOSERS = new Set(['"', "'", '”', '’', '»', '›', ')', ']', '}', '\u05F4']);
const SPACE_RE = /[\s\u00A0\u202F\u2009]/;
const DE_MONTHS = /^(?:januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|jahrhundert|jh)/i;

function isUpperStart(s: string): boolean {
  const ch = s.match(/[\p{L}\p{N}]/u)?.[0];
  if (!ch) return true;
  if (/\p{N}/u.test(ch)) return true;
  if (/[\u0590-\u05FF]/.test(ch)) return true; // Hebrew has no case
  return ch !== ch.toLocaleLowerCase() || ch === ch.toLocaleUpperCase() && ch === ch.toLocaleLowerCase();
}

/** Split one paragraph into sentences. Concatenating the results (joined by the original whitespace) restores the text. */
export function splitSentences(paragraph: string, lang: SourceLanguage): string[] {
  const text = paragraph.replace(/\s+/g, ' ').trim();
  if (!text) return [];
  const abbr = new Set(ABBREVIATIONS[lang]);
  const sentences: string[] = [];
  let start = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (!TERMINATORS.has(ch)) {
      i++;
      continue;
    }
    let end = i + 1;
    while (end < text.length && TERMINATORS.has(text[end])) end++;
    // absorb closing quotes/brackets, allowing a (narrow) space before French »
    let look = end;
    while (look < text.length) {
      if (CLOSERS.has(text[look])) {
        look++;
        end = look;
      } else if (SPACE_RE.test(text[look]) && look + 1 < text.length && (text[look + 1] === '»' || text[look + 1] === '›')) {
        look++;
      } else break;
    }
    if (end >= text.length) break;
    if (!SPACE_RE.test(text[end])) {
      i = end;
      continue; // 3.14, e.g., www.site.com
    }
    const rest = text.slice(end).trimStart();
    if (ch === '.') {
      const before = text.slice(start, i);
      const lastWord = (before.match(/(\S+)$/)?.[1] ?? '').replace(/^[(\["'«„“‘]+/, '');
      const lw = lastWord.toLocaleLowerCase();
      if (abbr.has(lw) || abbr.has(lw.replace(/\.$/, ''))) { i = end; continue; }
      if (/^\p{Lu}$/u.test(lastWord) && lang !== 'he') { i = end; continue; } // initials: J. R. R. Tolkien
      if (/^(?:\p{L}\.){1,}\p{L}$/u.test(lastWord)) { i = end; continue; } // U.S.A
      if (lang === 'de' && /^\d+$/.test(lastWord) && (DE_MONTHS.test(rest) || !isUpperStart(rest))) { i = end; continue; }
    }
    if (!isUpperStart(rest) && !/^[«"“„‘'(\[—–-]/.test(rest)) {
      i = end;
      continue;
    }
    sentences.push(text.slice(start, end).trim());
    start = end;
    i = end;
  }
  const tail = text.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences.filter(Boolean);
}
