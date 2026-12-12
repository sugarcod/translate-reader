import type { SourceLanguage } from '../languages';
import { normalizeWord } from './normalize';
import { lemmatize } from './lemmatize';

export type TokenKind = 'w' | 'p' | 's';

/** Compact token stored in sentences.tokens (jsonb). t = exact text, n = normalized key, l = lemma. */
export interface Token {
  t: string;
  k: TokenKind;
  n?: string;
  l?: string;
}

// letters + combining marks (niqqud included), digits; apostrophes / hyphens / gershayim inside words.
const WORD_CORE = "[\\p{L}\\p{M}\\p{N}]";
const WORD_RE_BY_LANG: Record<SourceLanguage, RegExp> = {
  // don't, well-known, o'clock
  en: new RegExp(WORD_CORE + "+(?:['’\\-]" + WORD_CORE + "+)*", 'gu'),
  de: new RegExp(WORD_CORE + "+(?:['’\\-]" + WORD_CORE + "+)*", 'gu'),
  // French elision: l'homme → "l'" + "homme"; aujourd'hui stays whole
  fr: new RegExp("(?:aujourd['’]hui|prud['’]hom\\p{L}*|(?:[ljmtsdcn]|qu|jusqu|lorsqu|puisqu|quoiqu)['’](?=\\p{L})|" + WORD_CORE + "+(?:-" + WORD_CORE + "+)*)", 'giu'),
  // Hebrew: geresh/gershayim (׳ ״ ' ") between letters belong to the word: צה"ל, ג'ירפה
  he: new RegExp(WORD_CORE + "+(?:[\"'\\u05F3\\u05F4]" + WORD_CORE + "+)*[\\u05F3']?", 'gu'),
};

export function tokenize(sentence: string, lang: SourceLanguage): Token[] {
  const tokens: Token[] = [];
  const re = new RegExp(WORD_RE_BY_LANG[lang].source, WORD_RE_BY_LANG[lang].flags);
  let last = 0;
  const pushGap = (gap: string) => {
    // split gap into whitespace and punctuation runs, preserving exact characters
    for (const m of gap.matchAll(/(\s+)|([^\s]+)/gu)) {
      if (m[1]) tokens.push({ t: m[1], k: 's' });
      else tokens.push({ t: m[2], k: 'p' });
    }
  };
  for (const m of sentence.matchAll(re)) {
    const idx = m.index ?? 0;
    if (idx > last) pushGap(sentence.slice(last, idx));
    const word = m[0];
    if (/^\p{N}+$/u.test(word)) {
      tokens.push({ t: word, k: 'p' }); // bare numbers are not translated
    } else {
      const n = normalizeWord(word, lang);
      const l = lemmatize(n, lang);
      tokens.push(l !== n ? { t: word, k: 'w', n, l } : { t: word, k: 'w', n });
    }
    last = idx + word.length;
  }
  if (last < sentence.length) pushGap(sentence.slice(last));
  return tokens;
}

export function wordCount(tokens: Token[]): number {
  return tokens.reduce((acc, t) => acc + (t.k === 'w' ? 1 : 0), 0);
}
