import { supabase } from './supabase';
import type { DictionaryWord } from './types';
import type { UniqueWord } from './text/process';

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

async function post<T>(path: string, body: unknown, attempts = 3): Promise<T> {
  let lastError: Error = new Error('Запрос не выполнен');
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(path, { method: 'POST', headers: await authHeaders(), body: JSON.stringify(body) });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (res.ok) return data;
      lastError = new Error(data.error || 'Ошибка сервера ' + res.status);
      if (res.status < 500 && res.status !== 429) break;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
    }
    await new Promise((r) => setTimeout(r, 600 * 2 ** i));
  }
  throw lastError;
}

export async function translateWordsBatch(source: string, target: string, words: Pick<UniqueWord, 'normalized' | 'lemma' | 'original' | 'noNiqqud'>[]): Promise<DictionaryWord[]> {
  const res = await post<{ words: DictionaryWord[] }>('/api/translate-words', { source, target, words });
  return res.words ?? [];
}

export async function translateSentence(sentenceId: string, target: string): Promise<string> {
  const res = await post<{ translation: string }>('/api/translate-sentence', { sentenceId, target });
  return res.translation;
}

/** Fetch dictionary rows for many normalized words (chunked to keep URLs short). */
export async function fetchDictionary(source: string, target: string, words: string[]): Promise<DictionaryWord[]> {
  const out: DictionaryWord[] = [];
  for (let i = 0; i < words.length; i += 150) {
    const chunk = words.slice(i, i + 150);
    const { data, error } = await supabase
      .from('dictionary_words')
      .select('*')
      .eq('source_language', source)
      .eq('target_language', target)
      .in('word_normalized', chunk);
    if (error) throw error;
    out.push(...((data ?? []) as DictionaryWord[]));
  }
  return out;
}

/** Ensure translations exist for the given words: dedupe against DB, translate the rest in batches. */
export async function ensureTranslations(
  source: string,
  target: string,
  words: Pick<UniqueWord, 'normalized' | 'lemma' | 'original' | 'noNiqqud'>[],
  onProgress?: (done: number, total: number) => void,
  batchSize = 60,
): Promise<Map<string, DictionaryWord>> {
  const map = new Map<string, DictionaryWord>();
  const existing = await fetchDictionary(source, target, words.map((w) => w.normalized));
  for (const d of existing) if (d.translations?.length) map.set(d.word_normalized, d);
  const missing = words.filter((w) => !map.has(w.normalized));
  onProgress?.(words.length - missing.length, words.length);
  for (let i = 0; i < missing.length; i += batchSize) {
    const batch = missing.slice(i, i + batchSize);
    try {
      const rows = await translateWordsBatch(source, target, batch);
      for (const r of rows) map.set(r.word_normalized, r);
    } catch (e) {
      console.warn('Word batch failed', e);
    }
    onProgress?.(words.length - missing.length + Math.min(i + batchSize, missing.length), words.length);
  }
  return map;
}
