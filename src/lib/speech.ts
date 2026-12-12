import { useEffect, useState, useSyncExternalStore } from 'react';
import { SOURCE_LANGUAGES, type SourceLanguage } from './languages';
import { supabase } from './supabase';
import type { TtsEngine } from './types';

/* ───────────────────────── prefs ───────────────────────── */

export const TTS_RATE_MIN = 0.6;
export const TTS_RATE_MAX = 1.5;

export interface TtsPrefs {
  engine: TtsEngine;
  rate: number;
  voices?: Partial<Record<SourceLanguage, string>>;
}

export const DEFAULT_TTS_PREFS: TtsPrefs = { engine: 'auto', rate: 1, voices: {} };

export function clampRate(rate: unknown): number {
  const n = typeof rate === 'number' ? rate : Number(rate);
  if (!Number.isFinite(n)) return 1;
  return Math.min(TTS_RATE_MAX, Math.max(TTS_RATE_MIN, Math.round(n * 100) / 100));
}

export function ttsPrefsFrom(s: { ttsEngine?: TtsEngine; ttsRate?: number; ttsVoices?: Partial<Record<SourceLanguage, string>> } | null | undefined): TtsPrefs {
  const engine: TtsEngine = s?.ttsEngine === 'browser' || s?.ttsEngine === 'google' ? s.ttsEngine : 'auto';
  return { engine, rate: clampRate(s?.ttsRate ?? 1), voices: s?.ttsVoices ?? {} };
}

/* ───────────────────────── chunking ───────────────────────── */

const SENTENCE_PIECE_RE = /[^.!?…׃。]+[.!?…׃。]+["'”’»)\]]*\s*|[^.!?…׃。]+$/g;
const CLAUSE_PIECE_RE = /[^,;:،—–]+[,;:،—–]*\s*|[^,;:،—–]+$/g;

function pack(pieces: string[], maxLen: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const raw of pieces) {
    const piece = raw.trim();
    if (!piece) continue;
    if (!cur) cur = piece;
    else if (cur.length + 1 + piece.length <= maxLen) cur += ' ' + piece;
    else {
      out.push(cur);
      cur = piece;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function splitByWords(text: string, maxLen: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const pieces: string[] = [];
  for (const w of words) {
    if (w.length <= maxLen) pieces.push(w);
    else for (let i = 0; i < w.length; i += maxLen) pieces.push(w.slice(i, i + maxLen)); // absurdly long "word"
  }
  return pack(pieces, maxLen);
}

/**
 * Split text into chunks of at most `maxLen` characters for TTS engines with request limits.
 * Prefers sentence boundaries, then clause punctuation (, ; : —), then word boundaries.
 * Joining the chunks with a space gives back the whitespace-normalized text.
 */
export function chunkTextForTts(text: string, maxLen = 180): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const sentences = clean.match(SENTENCE_PIECE_RE) ?? [clean];
  const pieces: string[] = [];
  for (const s of sentences) {
    const t = s.trim();
    if (t.length <= maxLen) {
      pieces.push(t);
      continue;
    }
    const clauses = pack(t.match(CLAUSE_PIECE_RE) ?? [t], maxLen);
    for (const c of clauses) {
      if (c.length <= maxLen) pieces.push(c);
      else pieces.push(...splitByWords(c, maxLen));
    }
  }
  return pack(pieces, maxLen);
}

/* ───────────────────────── voices ───────────────────────── */

export interface VoiceLike {
  voiceURI: string;
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

const LANG_PREFIXES: Record<SourceLanguage, string[]> = {
  en: ['en', 'eng'],
  de: ['de', 'deu', 'ger'],
  fr: ['fr', 'fra', 'fre'],
  he: ['he', 'iw', 'heb'], // Android / older engines still report Hebrew as "iw"
};

/** "en_US", "en-GB", "iw-IL", "heb-ISR" … → does the voice speak this language? */
export function voiceMatchesLang(voiceLang: string, lang: SourceLanguage): boolean {
  const primary = (voiceLang || '').toLowerCase().replace(/_/g, '-').split('-')[0];
  return LANG_PREFIXES[lang].includes(primary);
}

export function voiceScore(v: VoiceLike): number {
  const name = v.name.toLowerCase();
  let score = 0;
  if (/natural|neural|premium|enhanced/.test(name)) score += 4;
  if (name.includes('google')) score += 3;
  if (v.localService) score += 2;
  if (v.default) score += 1;
  return score;
}

/** Voices for a language, best first (natural / Google / local), stable for equal scores. */
export function filterVoices<T extends VoiceLike>(voices: readonly T[], lang: SourceLanguage): T[] {
  return voices
    .map((v, i) => ({ v, i }))
    .filter(({ v }) => voiceMatchesLang(v.lang, lang))
    .sort((a, b) => voiceScore(b.v) - voiceScore(a.v) || a.v.name.localeCompare(b.v.name) || a.i - b.i)
    .map(({ v }) => v);
}

/** The saved voice if it is still installed, otherwise the best match for the language (or undefined). */
export function pickVoice<T extends VoiceLike>(voices: readonly T[], lang: SourceLanguage, preferredURI?: string): T | undefined {
  const list = filterVoices(voices, lang);
  return (preferredURI ? list.find((v) => v.voiceURI === preferredURI) : undefined) ?? list[0];
}

const hasSynth = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

export function getVoicesNow(): SpeechSynthesisVoice[] {
  return hasSynth() ? window.speechSynthesis.getVoices() : [];
}

/** getVoices() is empty until the async "voiceschanged" event on Chrome (desktop + Android): wait for it. */
export function loadVoices(timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> {
  if (!hasSynth()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearInterval(poll);
      synth.removeEventListener('voiceschanged', onChange);
      resolve(synth.getVoices());
    };
    const onChange = () => {
      if (synth.getVoices().length) finish();
    };
    synth.addEventListener('voiceschanged', onChange);
    const poll = setInterval(onChange, 150); // some engines never fire the event
    const timer = setTimeout(finish, timeoutMs);
  });
}

/** React hook: installed voices, kept fresh on `voiceschanged`. */
export function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getVoicesNow());
  useEffect(() => {
    if (!hasSynth()) return;
    const synth = window.speechSynthesis;
    const update = () => setVoices(synth.getVoices());
    synth.addEventListener('voiceschanged', update);
    void loadVoices().then(setVoices);
    return () => synth.removeEventListener('voiceschanged', update);
  }, []);
  return voices;
}

/* ───────────────────────── playback state ───────────────────────── */

let speakingKey: string | null = null;
const listeners = new Set<() => void>();
function setSpeakingKey(k: string | null) {
  if (speakingKey === k) return;
  speakingKey = k;
  listeners.forEach((l) => l());
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
/** Key of whatever is being read aloud right now (e.g. a sentence id), or null. */
export function useSpeakingKey(): string | null {
  return useSyncExternalStore(subscribe, () => speakingKey, () => null);
}

let session = 0;
let cancelCurrent: (() => void) | null = null;
let audioEl: HTMLAudioElement | null = null;
let audioUnlocked = false;
let activeUtterance: SpeechSynthesisUtterance | null = null; // keep a reference: Chrome may GC it and drop onend

const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

function getAudio(): HTMLAudioElement {
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.preload = 'auto';
  }
  return audioEl;
}

/** Must run synchronously inside the user's click: lets iOS/Android Chrome play audio after the async fetch. */
function unlockAudio() {
  if (audioUnlocked || typeof Audio === 'undefined') return;
  audioUnlocked = true;
  try {
    const a = getAudio();
    a.src = SILENT_WAV;
    void a.play().catch(() => {
      audioUnlocked = false;
    });
  } catch {
    audioUnlocked = false;
  }
}

export function stopSpeaking() {
  session++;
  const c = cancelCurrent;
  cancelCurrent = null;
  c?.();
  if (hasSynth()) window.speechSynthesis.cancel();
  if (audioEl) audioEl.pause();
  setSpeakingKey(null);
}

/* ───────────────────────── engines ───────────────────────── */

function speakUtterance(text: string, lang: SourceLanguage, voice: SpeechSynthesisVoice | undefined, rate: number, allowStartTimeout: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const synth = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang || SOURCE_LANGUAGES[lang].speech;
    if (voice) u.voice = voice;
    u.rate = clampRate(rate);
    let started = false;
    let startTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = (err?: Error) => {
      clearTimeout(startTimer);
      cancelCurrent = null;
      if (activeUtterance === u) activeUtterance = null;
      if (err) reject(err);
      else resolve();
    };
    u.onstart = () => {
      started = true;
      clearTimeout(startTimer);
    };
    u.onend = () => finish();
    u.onerror = (e) => (e.error === 'canceled' || e.error === 'interrupted' ? finish() : finish(new Error('speechSynthesis: ' + e.error)));
    cancelCurrent = () => finish();
    if (allowStartTimeout) startTimer = setTimeout(() => !started && (synth.cancel(), finish(new Error('speechSynthesis не запустился'))), 6000);
    activeUtterance = u;
    synth.speak(u);
  });
}

const audioCache = new Map<string, Blob>();

async function fetchGoogleAudio(text: string, lang: SourceLanguage): Promise<Blob> {
  const key = lang + '|' + text;
  const hit = audioCache.get(key);
  if (hit) return hit;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ text, lang }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Google TTS: ошибка ' + res.status);
  }
  const blob = await res.blob();
  if (audioCache.size >= 60) audioCache.delete(audioCache.keys().next().value as string);
  audioCache.set(key, blob);
  return blob;
}

function playBlob(blob: Blob, rate: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const a = getAudio();
    const url = URL.createObjectURL(blob);
    const r = clampRate(rate);
    const done = (err?: Error) => {
      a.onended = a.onerror = a.onloadedmetadata = null;
      cancelCurrent = null;
      URL.revokeObjectURL(url);
      if (err) reject(err);
      else resolve();
    };
    a.src = url;
    a.defaultPlaybackRate = r;
    a.playbackRate = r;
    a.preservesPitch = true;
    a.onloadedmetadata = () => {
      a.playbackRate = r;
    };
    a.onended = () => done();
    a.onerror = () => done(new Error('Не удалось воспроизвести аудио'));
    cancelCurrent = () => {
      a.pause();
      done();
    };
    a.play().catch((e) => done(e instanceof Error ? e : new Error(String(e))));
  });
}

async function playGoogle(chunks: string[], lang: SourceLanguage, rate: number, my: number) {
  const pending: Promise<Blob>[] = [];
  const load = (i: number) => {
    if (i < chunks.length && !pending[i]) {
      pending[i] = fetchGoogleAudio(chunks[i], lang);
      pending[i].catch(() => undefined); // avoid unhandled rejections for prefetched chunks that get cancelled
    }
  };
  load(0);
  for (let i = 0; i < chunks.length; i++) {
    load(i + 1); // prefetch the next chunk while this one plays
    const blob = await pending[i];
    if (session !== my) return;
    await playBlob(blob, rate);
    if (session !== my) return;
  }
}

async function playBrowser(chunks: string[], lang: SourceLanguage, voice: SpeechSynthesisVoice | undefined, rate: number, my: number, allowStartTimeout: boolean) {
  for (let i = 0; i < chunks.length; i++) {
    if (session !== my) return;
    await speakUtterance(chunks[i], lang, voice, rate, allowStartTimeout && i === 0);
  }
}

export interface SpeakResult {
  ok: boolean;
  engine?: 'browser' | 'google';
  error?: string;
}

/**
 * Read text aloud. engine: 'auto' → system voice for the language if one exists (falls back to Google on failure),
 * 'browser' → always speechSynthesis, 'google' → always /api/tts. Starting a new reading cancels the previous one.
 * Call it directly from a click handler (the first lines run synchronously to satisfy autoplay policies).
 */
export async function speakText(text: string, lang: SourceLanguage, prefs: TtsPrefs = DEFAULT_TTS_PREFS, opts: { key?: string } = {}): Promise<SpeakResult> {
  if (prefs.engine !== 'browser') unlockAudio();
  stopSpeaking();
  const my = session;
  const chunks = chunkTextForTts(text);
  if (!chunks.length) return { ok: true };
  setSpeakingKey(opts.key ?? 'speech');
  const rate = clampRate(prefs.rate);
  try {
    let engine: 'browser' | 'google' = prefs.engine === 'google' ? 'google' : 'browser';
    let voice: SpeechSynthesisVoice | undefined;
    if (prefs.engine !== 'google') {
      const voices = await loadVoices();
      if (session !== my) return { ok: true };
      voice = pickVoice(voices, lang, prefs.voices?.[lang]);
      if (prefs.engine === 'auto' && !voice) engine = 'google';
    }
    if (engine === 'browser') {
      if (!hasSynth()) throw new Error('Этот браузер не поддерживает синтез речи — выберите Google TTS в настройках');
      try {
        await playBrowser(chunks, lang, voice, rate, my, prefs.engine === 'auto');
        return { ok: true, engine };
      } catch (e) {
        if (prefs.engine !== 'auto' || session !== my) throw e;
        window.speechSynthesis.cancel();
        engine = 'google'; // auto mode: the system voice failed — try online
      }
    }
    await playGoogle(chunks, lang, rate, my);
    return { ok: true, engine };
  } catch (e) {
    if (session !== my) return { ok: true };
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (session === my) setSpeakingKey(null);
  }
}

export const canSpeak = () => true; // Google TTS is always available as an online fallback

/** Fire-and-forget helper for simple pronounce buttons. */
export function speak(text: string, lang: SourceLanguage, prefs: TtsPrefs = DEFAULT_TTS_PREFS, key = 'word') {
  void speakText(text, lang, prefs, { key });
}
