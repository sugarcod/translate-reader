import { describe, expect, it } from 'vitest';
import { fetchGoogleTts, googleTtsUrl, MAX_TTS_CHARS, validateTtsInput } from '../functions/_shared/tts';

const mp3 = (status = 200, type = 'audio/mpeg', bytes = 8) => async () => new Response(new Uint8Array(bytes), { status, headers: { 'content-type': type } });

describe('validateTtsInput', () => {
  it('trims and accepts supported languages', () => {
    expect(validateTtsInput('  Hello   world  ', 'en')).toEqual({ ok: true, text: 'Hello world', lang: 'en' });
    expect(validateTtsInput('שלום', 'he').ok).toBe(true);
  });
  it('rejects empty, too long, non-string and unknown languages', () => {
    expect(validateTtsInput('   ', 'en').ok).toBe(false);
    expect(validateTtsInput('a'.repeat(MAX_TTS_CHARS + 1), 'en').ok).toBe(false);
    expect(validateTtsInput('a'.repeat(MAX_TTS_CHARS), 'en').ok).toBe(true);
    expect(validateTtsInput(42, 'en').ok).toBe(false);
    expect(validateTtsInput('hi', 'ru').ok).toBe(false);
    expect(validateTtsInput('hi', undefined).ok).toBe(false);
  });
});

describe('fetchGoogleTts', () => {
  it('builds the expected URL', () => {
    expect(googleTtsUrl('a b&c', 'de')).toBe('https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=de&q=a%20b%26c');
  });
  it('returns audio for 200 audio/mpeg', async () => {
    const r = await fetchGoogleTts('hi', 'en', mp3() as unknown as typeof fetch);
    expect(r.ok && r.audio.byteLength).toBe(8);
  });
  it('fails on non-200, wrong content type, empty body and network errors', async () => {
    expect((await fetchGoogleTts('hi', 'en', mp3(429) as unknown as typeof fetch)).ok).toBe(false);
    expect((await fetchGoogleTts('hi', 'en', mp3(200, 'text/html') as unknown as typeof fetch)).ok).toBe(false);
    expect((await fetchGoogleTts('hi', 'en', mp3(200, 'audio/mpeg', 0) as unknown as typeof fetch)).ok).toBe(false);
    const boom = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    const r = await fetchGoogleTts('hi', 'en', boom);
    expect(r.ok).toBe(false);
  });
});
