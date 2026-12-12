/* Translation providers: DeepL → Google Cloud → free (Google public endpoint → MyMemory). */

export interface WordTranslation {
  translations: string[];
  partOfSpeech?: string;
  transcription?: string;
}

export type Provider = 'deepl' | 'google-cloud' | 'google-free' | 'mymemory';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url: string, init: RequestInit = {}, retries = 2, timeoutMs = 8000): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error('HTTP ' + res.status);
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep(retryAfter > 0 ? Math.min(retryAfter * 1000, 3000) : 400 * 2 ** attempt);
        continue;
      }
      return res;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      await sleep(300 * 2 ** attempt);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Request failed');
}

export function activeProvider(): Provider {
  if (process.env.DEEPL_API_KEY) return 'deepl';
  if (process.env.GOOGLE_TRANSLATE_API_KEY) return 'google-cloud';
  return 'google-free';
}

const DEEPL_TARGET: Record<string, string> = { ru: 'RU', en: 'EN-US', uk: 'UK', de: 'DE', fr: 'FR', he: 'HE', es: 'ES' };

async function deeplTranslate(texts: string[], source: string, target: string): Promise<string[]> {
  const key = process.env.DEEPL_API_KEY!;
  const host = key.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
  const res = await fetchWithRetry(host + '/v2/translate', {
    method: 'POST',
    headers: { Authorization: 'DeepL-Auth-Key ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: texts, source_lang: source.toUpperCase(), target_lang: DEEPL_TARGET[target] ?? target.toUpperCase() }),
  });
  if (!res.ok) throw new Error('DeepL error ' + res.status + ': ' + (await res.text()).slice(0, 200));
  const json = (await res.json()) as { translations: { text: string }[] };
  return json.translations.map((t) => t.text);
}

async function googleCloudTranslate(texts: string[], source: string, target: string): Promise<string[]> {
  const res = await fetchWithRetry('https://translation.googleapis.com/language/translate/v2?key=' + encodeURIComponent(process.env.GOOGLE_TRANSLATE_API_KEY!), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: texts, source, target, format: 'text' }),
  });
  if (!res.ok) throw new Error('Google Cloud error ' + res.status + ': ' + (await res.text()).slice(0, 200));
  const json = (await res.json()) as { data: { translations: { translatedText: string }[] } };
  return json.data.translations.map((t) => t.translatedText);
}

type GoogleFreeResponse = [Array<[string | null, string | null, unknown?, string?, ...unknown[]]> | null, Array<[string, string[], Array<[string, string[], unknown, number?]>?]> | null, ...unknown[]];

async function googleFreeRaw(text: string, source: string, target: string, detailed: boolean): Promise<GoogleFreeResponse> {
  const params = new URLSearchParams({ client: 'gtx', sl: source === 'he' ? 'iw' : source, tl: target === 'he' ? 'iw' : target, q: text });
  let url = 'https://translate.googleapis.com/translate_a/single?' + params.toString() + '&dt=t';
  if (detailed) url += '&dt=bd&dt=rm';
  const res = await fetchWithRetry(url, { headers: { 'User-Agent': 'Mozilla/5.0 TranslateReader' } }, 2, 6000);
  if (!res.ok) throw new Error('Google free endpoint error ' + res.status);
  return (await res.json()) as GoogleFreeResponse;
}

function googleFreeText(data: GoogleFreeResponse): string {
  return (data[0] ?? []).map((seg) => (typeof seg[0] === 'string' ? seg[0] : '')).join('');
}

async function myMemoryTranslate(text: string, source: string, target: string): Promise<string> {
  const url = 'https://api.mymemory.translated.net/get?' + new URLSearchParams({ q: text.slice(0, 480), langpair: source + '|' + target }).toString();
  const res = await fetchWithRetry(url, {}, 1, 6000);
  if (!res.ok) throw new Error('MyMemory error ' + res.status);
  const json = (await res.json()) as { responseData?: { translatedText?: string }; responseStatus?: number };
  const t = json.responseData?.translatedText;
  if (!t || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(t)) throw new Error('MyMemory limit reached');
  return t;
}

/** Translate whole texts (sentences or batches of words), preserving order. */
export async function translateTexts(texts: string[], source: string, target: string): Promise<{ results: string[]; provider: Provider }> {
  const provider = activeProvider();
  if (provider === 'deepl') return { results: await deeplTranslate(texts, source, target), provider };
  if (provider === 'google-cloud') return { results: await googleCloudTranslate(texts, source, target), provider };
  const results: string[] = [];
  let used: Provider = 'google-free';
  for (const text of texts) {
    try {
      results.push(googleFreeText(await googleFreeRaw(text, source, target, false)));
    } catch {
      results.push(await myMemoryTranslate(text, source, target));
      used = 'mymemory';
    }
  }
  return { results, provider: used };
}

/** Run async jobs with limited concurrency, stopping new jobs once the deadline passes. */
async function pool<T>(items: T[], limit: number, deadline: number, job: (item: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length && Date.now() < deadline) {
      const item = items[i++];
      try {
        await job(item);
      } catch {
        /* individual failures fall back to batch results */
      }
    }
  });
  await Promise.all(workers);
}

const POS_RU: Record<string, string> = {
  noun: 'существительное', verb: 'глагол', adjective: 'прилагательное', adverb: 'наречие', pronoun: 'местоимение',
  preposition: 'предлог', conjunction: 'союз', interjection: 'междометие', article: 'артикль', particle: 'частица',
  numeral: 'числительное', abbreviation: 'сокращение', phrase: 'фраза', prefix: 'приставка', suffix: 'суффикс',
};
export const localizePos = (pos?: string) => (pos ? POS_RU[pos.toLowerCase()] ?? pos : undefined);

async function englishDictionary(word: string): Promise<{ ipa?: string; pos?: string }> {
  const res = await fetchWithRetry('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word), {}, 0, 3500);
  if (!res.ok) return {};
  const json = (await res.json()) as Array<{ phonetic?: string; phonetics?: { text?: string }[]; meanings?: { partOfSpeech?: string }[] }>;
  const e = json[0];
  return { ipa: e?.phonetic || e?.phonetics?.find((p) => p.text)?.text, pos: e?.meanings?.[0]?.partOfSpeech };
}

/**
 * Translate individual words. Fast path: one batched request per provider (newline-joined);
 * then, within the time budget, enrich each word with dictionary alternatives, part of speech
 * and transcription (free Google endpoint "bd"/"rm" + dictionaryapi.dev for English).
 */
export async function translateWords(words: string[], source: string, target: string, budgetMs = 7000): Promise<{ results: Map<string, WordTranslation>; provider: Provider }> {
  const deadline = Date.now() + budgetMs;
  const out = new Map<string, WordTranslation>();
  const provider = activeProvider();

  // 1) batch translation
  try {
    if (provider === 'deepl' || provider === 'google-cloud') {
      const { results } = await translateTexts(words, source, target);
      words.forEach((w, i) => out.set(w, { translations: results[i] ? [results[i]] : [] }));
    } else {
      for (let i = 0; i < words.length; i += 60) {
        const chunk = words.slice(i, i + 60);
        const data = await googleFreeRaw(chunk.join('\n'), source, target, false);
        const lines = googleFreeText(data).split('\n');
        if (lines.length === chunk.length) chunk.forEach((w, j) => out.set(w, { translations: lines[j]?.trim() ? [lines[j].trim()] : [] }));
      }
    }
  } catch {
    /* fall through to per-word */
  }

  // 2) per-word enrichment (free Google endpoint gives alternatives + POS + transliteration)
  let used: Provider = provider;
  await pool(words, 6, deadline, async (w) => {
    const entry = out.get(w) ?? { translations: [] };
    try {
      const data = await googleFreeRaw(w, source, target, true);
      const main = googleFreeText(data).trim();
      const dict = data[1] ?? [];
      const alternatives = dict.flatMap((d) => d[1] ?? []).slice(0, 8);
      const merged = [...entry.translations, main, ...alternatives].map((t) => t.trim()).filter((t) => t && t.toLowerCase() !== w.toLowerCase());
      entry.translations = [...new Set(merged)].slice(0, 8);
      if (dict[0]?.[0]) entry.partOfSpeech = localizePos(dict[0][0]);
      const rm = (data[0] ?? []).find((seg) => seg[0] === null && typeof seg[3] === 'string');
      if (rm && typeof rm[3] === 'string' && source === 'he') entry.transcription = rm[3];
    } catch {
      if (!entry.translations.length) {
        try {
          entry.translations = [await myMemoryTranslate(w, source, target)];
          used = 'mymemory';
        } catch {
          /* give up on this word */
        }
      }
    }
    if (source === 'en' && Date.now() < deadline - 1000) {
      try {
        const d = await englishDictionary(w);
        if (d.ipa) entry.transcription = d.ipa;
        if (d.pos && !entry.partOfSpeech) entry.partOfSpeech = localizePos(d.pos);
      } catch {
        /* optional */
      }
    }
    out.set(w, entry);
  });
  return { results: out, provider: used };
}
