import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok123' } } }) } } }));

type Behavior = 'ok' | 'error' | 'hang';
interface FakeVoice { voiceURI: string; name: string; lang: string; localService: boolean; default: boolean }

const spoken: { text: string; lang: string; rate: number; voice?: FakeVoice }[] = [];
const played: { src: string; rate: number }[] = [];
let behavior: Behavior = 'ok';
let audioDelay = 1;
let voices: FakeVoice[] = [];
let current: { onerror?: (e: { error: string }) => void } | null = null;
const fetchCalls: { url: string; body: { text: string; lang: string }; auth?: string }[] = [];

class FakeUtterance {
  text: string; lang = ''; rate = 1; voice?: FakeVoice;
  onstart?: () => void; onend?: () => void; onerror?: (e: { error: string }) => void;
  constructor(text: string) { this.text = text; }
}
class FakeAudio {
  src = ''; playbackRate = 1; defaultPlaybackRate = 1; preservesPitch = false; preload = ''; paused = true;
  onended: (() => void) | null = null; onerror: (() => void) | null = null; onloadedmetadata: (() => void) | null = null;
  play() {
    this.paused = false;
    if (!this.src.startsWith('data:')) {
      played.push({ src: this.src, rate: this.playbackRate });
      setTimeout(() => { if (!this.paused) this.onended?.(); }, audioDelay);
    }
    return Promise.resolve();
  }
  pause() { this.paused = true; }
}

function install() {
  const synth = {
    getVoices: () => voices,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    cancel: () => { const c = current; current = null; c?.onerror?.({ error: 'canceled' }); },
    speak: (u: FakeUtterance) => {
      spoken.push({ text: u.text, lang: u.lang, rate: u.rate, voice: u.voice });
      current = u;
      if (behavior === 'hang') return;
      setTimeout(() => {
        if (current !== u) return;
        if (behavior === 'error') { current = null; u.onerror?.({ error: 'synthesis-failed' }); return; }
        u.onstart?.();
        setTimeout(() => { if (current === u) { current = null; u.onend?.(); } }, 1);
      }, 1);
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:fake-' + Math.random(), revokeObjectURL: () => undefined }));
  vi.stubGlobal('fetch', async (url: string, init: { body: string; headers: Record<string, string> }) => {
    fetchCalls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization });
    return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
  });
}

const load = async () => {
  vi.resetModules();
  return import('./speech');
};

beforeEach(() => {
  spoken.length = 0; played.length = 0; fetchCalls.length = 0; behavior = 'ok'; audioDelay = 1; current = null;
  voices = [{ voiceURI: 'en1', name: 'Google US English', lang: 'en-US', localService: false, default: false }];
  install();
});
afterEach(() => vi.unstubAllGlobals());

const LONG = Array.from({ length: 8 }, (_, i) => 'This is fairly long sentence number ' + i + ', with several clauses; it keeps going and going, so it must be split.').join(' ');

describe('speakText engines', () => {
  it('auto: uses the system voice when one exists for the language (no network)', async () => {
    const { speakText, DEFAULT_TTS_PREFS } = await load();
    const res = await speakText('Hello there.', 'en', { ...DEFAULT_TTS_PREFS, rate: 1.25 });
    expect(res).toMatchObject({ ok: true, engine: 'browser' });
    expect(spoken).toHaveLength(1);
    expect(spoken[0]).toMatchObject({ text: 'Hello there.', rate: 1.25 });
    expect(spoken[0].voice?.voiceURI).toBe('en1');
    expect(spoken[0].lang).toBe('en-US');
    expect(fetchCalls).toHaveLength(0);
  });
  it('auto: falls back to Google /api/tts when no voice exists (Hebrew), with auth and playbackRate', async () => {
    const { speakText, DEFAULT_TTS_PREFS } = await load();
    const res = await speakText('שלום עולם', 'he', { ...DEFAULT_TTS_PREFS, rate: 0.8 });
    expect(res).toMatchObject({ ok: true, engine: 'google' });
    expect(spoken).toHaveLength(0);
    expect(fetchCalls).toEqual([{ url: '/api/tts', body: { text: 'שלום עולם', lang: 'he' }, auth: 'Bearer tok123' }]);
    expect(played).toHaveLength(1);
    expect(played[0].rate).toBe(0.8);
  });
  it("auto: falls back to Google when the system voice fails to speak", async () => {
    behavior = 'error';
    const { speakText, DEFAULT_TTS_PREFS } = await load();
    const res = await speakText('Hello there.', 'en', DEFAULT_TTS_PREFS);
    expect(res).toMatchObject({ ok: true, engine: 'google' });
    expect(fetchCalls).toHaveLength(1);
  });
  it("browser: never touches the network, even without a matching voice", async () => {
    voices = [];
    const { speakText } = await load();
    const res = await speakText('Bonjour', 'fr', { engine: 'browser', rate: 1 });
    expect(res).toMatchObject({ ok: true, engine: 'browser' });
    expect(spoken[0].lang).toBe('fr-FR');
    expect(fetchCalls).toHaveLength(0);
  });
  it("browser: reports an error instead of falling back", async () => {
    behavior = 'error';
    const { speakText } = await load();
    const res = await speakText('Hello', 'en', { engine: 'browser', rate: 1 });
    expect(res.ok).toBe(false);
    expect(fetchCalls).toHaveLength(0);
  });
  it('google: never uses speechSynthesis and chunks long text into <=180 char requests', async () => {
    const { speakText } = await load();
    const res = await speakText(LONG, 'en', { engine: 'google', rate: 1 });
    expect(res).toMatchObject({ ok: true, engine: 'google' });
    expect(spoken).toHaveLength(0);
    expect(fetchCalls.length).toBeGreaterThan(2);
    for (const c of fetchCalls) expect(c.body.text.length).toBeLessThanOrEqual(180);
    expect(fetchCalls.map((c) => c.body.text).join(' ')).toBe(LONG);
    expect(played).toHaveLength(fetchCalls.length);
  });
  it('uses the saved voice for the language', async () => {
    voices.push({ voiceURI: 'en2', name: 'Alex', lang: 'en-US', localService: true, default: false });
    const { speakText } = await load();
    await speakText('Hi', 'en', { engine: 'auto', rate: 1, voices: { en: 'en2' } });
    expect(spoken[0].voice?.voiceURI).toBe('en2');
  });
  it('stopSpeaking cancels playback immediately and clears the speaking key', async () => {
    const { speakText, stopSpeaking } = await load();
    audioDelay = 60;
    const p = speakText(LONG, 'en', { engine: 'google', rate: 1 }, { key: 's1' });
    await new Promise((r) => setTimeout(r, 25));
    expect(played).toHaveLength(1); // first chunk is playing
    stopSpeaking();
    const res = await p;
    expect(res.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 150));
    expect(played).toHaveLength(1); // nothing more plays after stop
    expect(fetchCalls.length).toBeLessThanOrEqual(2); // only the prefetched next chunk was requested
  });
  it('starting a new reading cancels the previous one', async () => {
    voices = [];
    const { speakText } = await load();
    const first = speakText(LONG, 'en', { engine: 'google', rate: 1 }, { key: 'a' });
    await new Promise((r) => setTimeout(r, 3));
    const second = await speakText('Short one.', 'en', { engine: 'google', rate: 1 }, { key: 'b' });
    await first;
    expect(second.ok).toBe(true);
    expect(fetchCalls.some((c) => c.body.text === 'Short one.')).toBe(true);
  });
  it('reports Google errors', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'nope' }), { status: 502 }));
    const { speakText } = await load();
    const res = await speakText('Hello', 'en', { engine: 'google', rate: 1 });
    expect(res).toEqual({ ok: false, error: 'nope' });
  });
});
