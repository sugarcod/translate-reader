import { describe, expect, it } from 'vitest';
import { ANKI_HEADERS, ankiFileName, ankiLine, ankiTags, buildAnkiExport, escapeHtml, sanitizeTag, type AnkiWord } from './ankiExport';

const en: AnkiWord = { word: 'house', lemma: 'house', source_language: 'en', translations: ['дом', 'здание'], transcription: '/haʊs/', part_of_speech: 'существительное', context_sentence: 'The house is <big> & "old".', book_title: 'Alice in Wonderland' };
const he: AnkiWord = { word: 'שָׁלוֹם', lemma: 'שלום', word_no_niqqud: 'שלום', source_language: 'he', translations: ['привет', 'мир'], context_sentence: 'שָׁלוֹם עולם', book_title: 'ספר ראשון' };

describe('anki export', () => {
  it('writes native import headers and one tab-separated line per word', () => {
    const out = buildAnkiExport([en, he]);
    const lines = out.trimEnd().split('\n');
    expect(lines.slice(0, 3)).toEqual(ANKI_HEADERS);
    expect(ANKI_HEADERS).toEqual(['#separator:tab', '#html:true', '#tags column:3']);
    expect(lines).toHaveLength(5);
    for (const l of lines.slice(3)) expect(l.split('\t')).toHaveLength(3);
    expect(out.endsWith('\n')).toBe(true);
  });
  it('escapes HTML specials and never lets tabs/newlines break columns', () => {
    const w: AnkiWord = { ...en, word: 'a\tb', translations: ['x\ty', 'line1\nline2'], context_sentence: 'Tom & <Jerry>\n"hi"\t!' };
    const line = ankiLine(w);
    expect(line.split('\t')).toHaveLength(3);
    expect(line).not.toMatch(/[\r\n]/);
    expect(line).toContain('Tom &amp; &lt;Jerry&gt;<br>&quot;hi&quot; !');
    expect(line).toContain('line1<br>line2');
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
  it('renders front with transcription, part of speech and context; back with translations and book', () => {
    const [front, back] = ankiLine(en).split('\t');
    expect(front).toContain('<b style="font-size:1.6em">house</b>');
    expect(front).toContain('[haʊs]');
    expect(front).toContain('<i>существительное</i>');
    expect(front).toContain('&lt;big&gt;');
    expect(back).toContain('дом');
    expect(back).toContain('здание');
    expect(back).toContain('Alice in Wonderland');
    expect(back).not.toContain('лемма'); // lemma equals the word
  });
  it('uses RTL markup for Hebrew and shows the word without niqqud', () => {
    const [front, back, tags] = ankiLine(he).split('\t');
    expect(front.startsWith('<div dir="rtl">')).toBe(true);
    expect(front).toContain('שָׁלוֹם');
    expect(front).toContain('dir="rtl"><i>');
    expect(back).toContain('без огласовок: <span dir="rtl">שלום</span>');
    expect(tags.split(' ')).toContain('he');
    expect(ankiLine(en).split('\t')[0].startsWith('<div>')).toBe(true);
  });
  it('formats tags: translate-reader, language, sanitized book slug', () => {
    expect(ankiTags(en)).toBe('translate-reader en alice_in_wonderland');
    expect(ankiTags(he)).toBe('translate-reader he ספר_ראשון');
    expect(ankiTags({ source_language: 'de', book_title: null })).toBe('translate-reader de');
    expect(sanitizeTag("  Harry Potter & the Philosopher's Stone!! ")).toBe('harry_potter_the_philosophers_stone');
    expect(sanitizeTag('a'.repeat(100))).toHaveLength(40);
  });
  it('names files by count and date', () => {
    const d = new Date('2026-12-12T10:00:00Z');
    expect(ankiFileName([en, he], d)).toBe('translate-reader-anki-2-words-2026-12-12.txt');
    expect(ankiFileName([en], d)).toBe('translate-reader-anki-house-2026-12-12.txt');
  });
});
