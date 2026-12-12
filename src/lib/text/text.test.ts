import { describe, expect, it } from 'vitest';
import { splitSentences } from './segment';
import { tokenize } from './tokenize';
import { lemmatize } from './lemmatize';
import { stripNiqqud, hasNiqqud, fixFinalLetters } from './hebrew';
import { normalizeWord } from './normalize';
import { detectChapters } from './chapters';
import { processChapters } from './process';

describe('splitSentences', () => {
  it('splits English and respects abbreviations and initials', () => {
    expect(splitSentences('Mr. Smith met Dr. Watson at 5 p.m. on Baker St. today. It was raining! Was it cold?', 'en')).toEqual([
      'Mr. Smith met Dr. Watson at 5 p.m. on Baker St. today.',
      'It was raining!',
      'Was it cold?',
    ]);
    expect(splitSentences('J. R. R. Tolkien wrote books. They are long.', 'en')).toEqual(['J. R. R. Tolkien wrote books.', 'They are long.']);
  });
  it('does not split decimals and absorbs closing quotes', () => {
    expect(splitSentences('Pi is 3.14 roughly. "Really?" she asked. "Yes." He nodded.', 'en')).toEqual([
      'Pi is 3.14 roughly.',
      '"Really?" she asked.',
      '"Yes."',
      'He nodded.',
    ]);
  });
  it('handles German abbreviations and ordinals', () => {
    expect(splitSentences('Wir kaufen z.B. Äpfel usw. für den 3. Mai. Dann gehen wir nach Hause.', 'de')).toEqual([
      'Wir kaufen z.B. Äpfel usw. für den 3. Mai.',
      'Dann gehen wir nach Hause.',
    ]);
  });
  it('handles French spaced punctuation and guillemets', () => {
    expect(splitSentences('« Bonjour ! » dit M. Dupont. Comment allez-vous ? Très bien.', 'fr')).toEqual([
      '« Bonjour ! » dit M. Dupont.',
      'Comment allez-vous ?',
      'Très bien.',
    ]);
  });
  it('splits Hebrew (no letter case)', () => {
    expect(splitSentences('שלום, מה שלומך? אני בסדר. תודה רבה!', 'he')).toEqual(['שלום, מה שלומך?', 'אני בסדר.', 'תודה רבה!']);
  });
});

describe('tokenize', () => {
  it('preserves exact text and classifies tokens', () => {
    const s = 'Hello,  world! Don\'t stop — well-known 42 cats.';
    const tokens = tokenize(s, 'en');
    expect(tokens.map((t) => t.t).join('')).toBe(s);
    const words = tokens.filter((t) => t.k === 'w').map((t) => t.t);
    expect(words).toEqual(['Hello', 'world', "Don't", 'stop', 'well-known', 'cats']);
    expect(tokens.find((t) => t.t === 'cats')).toMatchObject({ n: 'cats', l: 'cat' });
    expect(tokens.find((t) => t.t === '42')?.k).toBe('p');
  });
  it('splits French elisions', () => {
    const words = tokenize("L'homme qu'il aime est aujourd'hui là.", 'fr').filter((t) => t.k === 'w');
    expect(words.map((t) => t.t)).toEqual(["L'", 'homme', "qu'", 'il', 'aime', 'est', "aujourd'hui", 'là']);
    expect(words[0]).toMatchObject({ n: "l'", l: 'le' });
  });
  it('keeps Hebrew niqqud in text but strips it in the key', () => {
    const tokens = tokenize('שָׁלוֹם, צה"ל!', 'he');
    expect(tokens.map((t) => t.t).join('')).toBe('שָׁלוֹם, צה"ל!');
    const words = tokens.filter((t) => t.k === 'w');
    expect(words[0].t).toBe('שָׁלוֹם');
    expect(words[0].n).toBe('שלום');
    expect(words[1].t).toBe('צה"ל');
  });
  it('lowercases German nouns in the key', () => {
    const w = tokenize('Die Häuser sind schön.', 'de').filter((t) => t.k === 'w');
    expect(w.map((t) => t.n)).toEqual(['die', 'häuser', 'sind', 'schön']);
    expect(w[2].l).toBe('sein');
  });
});

describe('lemmatize', () => {
  it('English', () => {
    expect(lemmatize('went', 'en')).toBe('go');
    expect(lemmatize('cities', 'en')).toBe('city');
    expect(lemmatize('running', 'en')).toBe('run');
    expect(lemmatize('making', 'en')).toBe('make');
    expect(lemmatize('walked', 'en')).toBe('walk');
    expect(lemmatize('boxes', 'en')).toBe('box');
    expect(lemmatize('children', 'en')).toBe('child');
    expect(lemmatize('this', 'en')).toBe('this');
  });
  it('German', () => {
    expect(lemmatize('ist', 'de')).toBe('sein');
    expect(lemmatize('gemacht', 'de')).toBe('machen');
    expect(lemmatize('zeitungen', 'de')).toBe('zeitung');
  });
  it('French', () => {
    expect(lemmatize('sont', 'fr')).toBe('être');
    expect(lemmatize('parlons', 'fr')).toBe('parler');
    expect(lemmatize('chevaux', 'fr')).toBe('cheval');
    expect(lemmatize('maisons', 'fr')).toBe('maison');
  });
  it('Hebrew prefixes and plurals', () => {
    expect(lemmatize('והספרים', 'he')).toBe('ספר');
    expect(lemmatize('בבית', 'he')).toBe('בית');
    expect(lemmatize('של', 'he')).toBe('של');
  });
});

describe('hebrew helpers', () => {
  it('strips niqqud and cantillation', () => {
    expect(stripNiqqud('בְּרֵאשִׁית בָּרָא')).toBe('בראשית ברא');
    expect(hasNiqqud('שָׁלוֹם')).toBe(true);
    expect(hasNiqqud('שלום')).toBe(false);
    expect(normalizeWord('הַסֵּפֶר', 'he')).toBe('הספר');
  });
  it('keeps maqaf as punctuation', () => {
    expect(stripNiqqud('בֵּית־סֵפֶר')).toBe('בית־ספר');
  });
  it('fixes final letters', () => {
    expect(fixFinalLetters('ספרימ')).toBe('ספרים');
    expect(fixFinalLetters('מלכ')).toBe('מלך');
  });
});

describe('chapters & pipeline', () => {
  it('detects headings in plain text', () => {
    const text = 'CHAPTER I\nThe Beginning\n\nIt was a dark night. The wind howled.\n\nShe waited.\n\nChapter 2\n\nMorning came.';
    const ch = detectChapters(text);
    expect(ch.map((c) => c.title)).toEqual(['CHAPTER I. The Beginning', 'Chapter 2']);
    expect(ch[0].paragraphs).toEqual(['It was a dark night. The wind howled.', 'She waited.']);
  });
  it('processes chapters into sentences, tokens and unique words', () => {
    const book = processChapters([{ title: 'One', paragraphs: ['The cat sat. The cat ran!', 'Dogs bark.'] }], 'en');
    expect(book.sentenceCount).toBe(3);
    expect(book.chapters[0].sentences.map((s) => s.paragraphIndex)).toEqual([0, 0, 1]);
    expect(book.wordCount).toBe(8);
    expect(book.uniqueWords.find((u) => u.normalized === 'cat')?.count).toBe(2);
    expect(book.uniqueWords.find((u) => u.normalized === 'dogs')?.lemma).toBe('dog');
  });
});
