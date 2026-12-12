/** Hebrew helpers: niqqud (vowel points) and cantillation marks live in U+0591–U+05C7. */
export const NIQQUD_RE = /[\u0591-\u05C7]/g;
const HEBREW_LETTER_RE = /[\u05D0-\u05EA]/;

export function stripNiqqud(text: string): string {
  // Keep maqaf (U+05BE), sof pasuq (U+05C3), paseq (U+05C0) and nun hafukha (U+05C6) as they are punctuation;
  // everything else in the block is a diacritic.
  return text.replace(NIQQUD_RE, (ch) => (ch === '\u05BE' || ch === '\u05C0' || ch === '\u05C3' || ch === '\u05C6' ? ch : ''));
}

export function hasNiqqud(text: string): boolean {
  return /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/.test(text);
}

export function isHebrew(text: string): boolean {
  return HEBREW_LETTER_RE.test(text);
}

const FINAL_FORMS: Record<string, string> = { 'כ': 'ך', 'מ': 'ם', 'נ': 'ן', 'פ': 'ף', 'צ': 'ץ' };
const NON_FINAL: Record<string, string> = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

/** Make sure the last letter uses its final (sofit) form and inner letters don't. */
export function fixFinalLetters(word: string): string {
  if (!word) return word;
  const chars = [...word];
  for (let i = 0; i < chars.length - 1; i++) {
    if (NON_FINAL[chars[i]]) chars[i] = NON_FINAL[chars[i]];
  }
  const last = chars.length - 1;
  if (FINAL_FORMS[chars[last]]) chars[last] = FINAL_FORMS[chars[last]];
  return chars.join('');
}
