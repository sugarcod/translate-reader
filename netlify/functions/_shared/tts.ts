/** Server-side helpers for /api/tts: input validation and the Google Translate TTS fetch. */

export const TTS_LANGS = ['en', 'de', 'fr', 'he'] as const;
export type TtsLang = (typeof TTS_LANGS)[number];
export const MAX_TTS_CHARS = 200;

const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export type TtsInput = { ok: true; text: string; lang: TtsLang } | { ok: false; error: string };

export function validateTtsInput(text: unknown, lang: unknown): TtsInput {
  if (typeof text !== 'string') return { ok: false, error: 'Поле text обязательно' };
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return { ok: false, error: 'Пустой текст' };
  if (clean.length > MAX_TTS_CHARS) return { ok: false, error: 'Текст длиннее ' + MAX_TTS_CHARS + ' символов — разбейте его на части' };
  if (typeof lang !== 'string' || !(TTS_LANGS as readonly string[]).includes(lang)) return { ok: false, error: 'Неподдерживаемый язык (en, de, fr, he)' };
  return { ok: true, text: clean, lang: lang as TtsLang };
}

export function googleTtsUrl(text: string, lang: TtsLang): string {
  return 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + lang + '&q=' + encodeURIComponent(text);
}

export type TtsResult = { ok: true; audio: ArrayBuffer } | { ok: false; status: number; error: string };

export async function fetchGoogleTts(text: string, lang: TtsLang, fetchImpl: typeof fetch = fetch, timeoutMs = 8000): Promise<TtsResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(googleTtsUrl(text, lang), { headers: { 'User-Agent': USER_AGENT, Accept: 'audio/mpeg,*/*' }, signal: ctrl.signal });
    if (res.status !== 200) return { ok: false, status: 502, error: 'Google TTS ответил статусом ' + res.status };
    const type = res.headers.get('content-type') ?? '';
    if (!type.toLowerCase().includes('audio/mpeg')) return { ok: false, status: 502, error: 'Google TTS вернул неожиданный тип: ' + (type || 'пусто') };
    const audio = await res.arrayBuffer();
    if (!audio.byteLength) return { ok: false, status: 502, error: 'Google TTS вернул пустой ответ' };
    return { ok: true, audio };
  } catch (e) {
    return { ok: false, status: 504, error: 'Google TTS недоступен: ' + (e instanceof Error ? e.message : String(e)) };
  } finally {
    clearTimeout(timer);
  }
}
