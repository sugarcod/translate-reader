import type { SourceLanguage } from '../languages';
import { stripNiqqud } from './hebrew';

const APOSTROPHES_RE = /[\u2019\u2018\u02BC\u0060\u00B4]/g;
const HEBREW_PUNCT_IN_WORD_RE = /[\u05F3\u05F4"']/g;

/**
 * Normalized dictionary key for a surface word: NFC, unified apostrophes, locale lower case,
 * and for Hebrew — niqqud removed (Hebrew has no letter case).
 */
export function normalizeWord(word: string, lang: SourceLanguage): string {
  let w = word.normalize('NFC').replace(APOSTROPHES_RE, "'").trim();
  if (lang === 'he') {
    w = stripNiqqud(w).replace(HEBREW_PUNCT_IN_WORD_RE, (ch, offset: number, s: string) =>
      // keep geresh/gershayim inside acronyms such as צה"ל or ג'ירפה
      offset > 0 && offset < s.length - 1 ? (ch === '"' ? '\u05F4' : ch === "'" ? '\u05F3' : ch) : '',
    );
    return w;
  }
  w = w.toLocaleLowerCase(lang);
  // strip leading/trailing apostrophes and hyphens left over from tokenization
  w = w.replace(/^['-]+|['-]+$/g, (m, offset: number) => (lang === 'fr' && offset > 0 && m === "'" ? m : ''));
  return w;
}

export function wordNoNiqqud(word: string, lang: SourceLanguage): string | null {
  return lang === 'he' ? stripNiqqud(word.normalize('NFC')) : null;
}
