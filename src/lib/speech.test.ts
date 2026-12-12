import { describe, expect, it } from 'vitest';
import { chunkTextForTts, clampRate, filterVoices, pickVoice, ttsPrefsFrom, voiceMatchesLang, type VoiceLike } from './speech';

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('chunkTextForTts', () => {
  it('returns short text as a single chunk and empty input as none', () => {
    expect(chunkTextForTts('Hello world.')).toEqual(['Hello world.']);
    expect(chunkTextForTts('   ')).toEqual([]);
    expect(chunkTextForTts('  a   b  ')).toEqual(['a b']);
  });
  it('splits long text on sentence boundaries within maxLen', () => {
    const s = 'The quick brown fox jumps over the lazy dog. '.repeat(10).trim();
    const chunks = chunkTextForTts(s, 100);
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(100);
      expect(c.endsWith('.')).toBe(true); // never cut a sentence in the middle when it fits
    }
    expect(chunks.join(' ')).toBe(s);
  });
  it('breaks one very long sentence on commas, then on words, and never loses text', () => {
    const clauses = Array.from({ length: 12 }, (_, i) => 'clause number ' + i + ' goes here').join(', ') + '.';
    const byComma = chunkTextForTts(clauses, 80);
    for (const c of byComma) expect(c.length).toBeLessThanOrEqual(80);
    expect(byComma.slice(0, -1).every((c) => c.endsWith(','))).toBe(true);
    expect(byComma.join(' ')).toBe(clauses);

    const noPunct = Array.from({ length: 80 }, (_, i) => 'word' + i).join(' ');
    const byWord = chunkTextForTts(noPunct, 50);
    for (const c of byWord) expect(c.length).toBeLessThanOrEqual(50);
    expect(byWord.join(' ')).toBe(noPunct);
  });
  it('hard-splits a single absurdly long token', () => {
    const chunks = chunkTextForTts('x'.repeat(450), 180);
    expect(chunks.map((c) => c.length)).toEqual([180, 180, 90]);
  });
  it('handles Hebrew text and sof pasuq / question marks', () => {
    const he = 'שלום, מה שלומך היום? אני בסדר גמור, תודה רבה! ' .repeat(8).trim();
    const chunks = chunkTextForTts(he, 100);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(100);
    expect(chunks.join(' ')).toBe(norm(he));
    expect(chunkTextForTts('בראשית ברא אלהים׃ ויאמר אלהים יהי אור׃', 25)).toEqual(['בראשית ברא אלהים׃', 'ויאמר אלהים יהי אור׃']);
  });
  it('keeps closing quotes with their sentence (French guillemets, German)', () => {
    const fr = '« Bonjour, comment allez-vous ? » demanda-t-il. « Très bien, merci ! » répondit-elle.';
    const chunks = chunkTextForTts(fr, 50);
    expect(chunks.join(' ')).toBe(fr);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(50);
  });
});

describe('voice filtering and matching', () => {
  const v = (name: string, lang: string, extra: Partial<VoiceLike> = {}): VoiceLike => ({ voiceURI: name, name, lang, localService: false, default: false, ...extra });
  const voices: VoiceLike[] = [
    v('Alex', 'en-US', { localService: true }),
    v('Google US English', 'en-US'),
    v('Microsoft Aria Online (Natural)', 'en_US'),
    v('Anna', 'de-DE', { localService: true }),
    v('Thomas', 'fr-FR', { localService: true }),
    v('Carmit', 'he-IL', { localService: true }),
    v('Android Hebrew', 'iw_IL'),
    v('Hebrew 3-letter', 'heb-ISR'),
    v('Español', 'es-ES'),
  ];
  it('matches language prefixes in all common formats (incl. Android underscores and legacy iw)', () => {
    expect(voiceMatchesLang('en-GB', 'en')).toBe(true);
    expect(voiceMatchesLang('en_US', 'en')).toBe(true);
    expect(voiceMatchesLang('iw-IL', 'he')).toBe(true);
    expect(voiceMatchesLang('he', 'he')).toBe(true);
    expect(voiceMatchesLang('de-AT', 'fr')).toBe(false);
    expect(voiceMatchesLang('', 'en')).toBe(false);
    expect(voiceMatchesLang('eng-USA', 'en')).toBe(true);
  });
  it('keeps only the requested language', () => {
    expect(filterVoices(voices, 'de').map((x) => x.name)).toEqual(['Anna']);
    expect(filterVoices(voices, 'he').map((x) => x.name).sort()).toEqual(['Android Hebrew', 'Carmit', 'Hebrew 3-letter']);
    expect(filterVoices(voices, 'fr')).toHaveLength(1);
  });
  it('ranks natural / Google / local voices first', () => {
    expect(filterVoices(voices, 'en').map((x) => x.name)).toEqual(['Microsoft Aria Online (Natural)', 'Google US English', 'Alex']);
  });
  it('picks the saved voice when installed, otherwise the best match, otherwise undefined', () => {
    expect(pickVoice(voices, 'en', 'Alex')?.name).toBe('Alex');
    expect(pickVoice(voices, 'en', 'Removed Voice')?.name).toBe('Microsoft Aria Online (Natural)');
    expect(pickVoice(voices, 'en')?.name).toBe('Microsoft Aria Online (Natural)');
    expect(pickVoice(voices, 'he', 'Android Hebrew')?.name).toBe('Android Hebrew');
    expect(pickVoice([v('Anna', 'de-DE')], 'he')).toBeUndefined();
    expect(pickVoice(voices, 'en', 'Anna')?.lang.startsWith('en')).toBe(true); // a saved voice of another language is ignored
  });
});

describe('prefs', () => {
  it('clamps the rate to 0.6–1.5', () => {
    expect(clampRate(0.1)).toBe(0.6);
    expect(clampRate(3)).toBe(1.5);
    expect(clampRate(1.234)).toBe(1.23);
    expect(clampRate('abc')).toBe(1);
    expect(clampRate(undefined)).toBe(1);
  });
  it('normalizes saved settings with sane defaults', () => {
    expect(ttsPrefsFrom(undefined)).toEqual({ engine: 'auto', rate: 1, voices: {} });
    expect(ttsPrefsFrom({ ttsEngine: 'google', ttsRate: 9, ttsVoices: { he: 'x' } })).toEqual({ engine: 'google', rate: 1.5, voices: { he: 'x' } });
    expect(ttsPrefsFrom({ ttsEngine: 'weird' as never })).toMatchObject({ engine: 'auto' });
  });
});
