import { json, SOURCE, TARGET, userClient } from './_shared/http';
import { translateWords } from './_shared/translator';

interface WordInput {
  normalized: string;
  lemma?: string;
  original?: string;
  noNiqqud?: string | null;
}

const MAX_WORDS = 80;

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const auth = await userClient(req);
  if (auth instanceof Response) return auth;
  const { supabase } = auth;

  let body: { source?: string; target?: string; words?: WordInput[] };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Некорректный JSON' }, 400);
  }
  const { source, target } = body;
  if (!source || !SOURCE.includes(source) || !target || !TARGET.includes(target)) return json({ error: 'Неподдерживаемая языковая пара' }, 400);
  const words = (body.words ?? []).filter((w) => w && typeof w.normalized === 'string' && w.normalized.length > 0 && w.normalized.length < 80).slice(0, MAX_WORDS);
  if (!words.length) return json({ words: [] });

  // dedupe against the global dictionary first
  const { data: existing, error: selErr } = await supabase
    .from('dictionary_words')
    .select('*')
    .eq('source_language', source)
    .eq('target_language', target)
    .in('word_normalized', words.map((w) => w.normalized));
  if (selErr) return json({ error: selErr.message }, 500);
  const have = new Set((existing ?? []).filter((r) => r.translations?.length).map((r) => r.word_normalized));
  const missing = words.filter((w) => !have.has(w.normalized));
  if (!missing.length) return json({ words: existing, translated: 0 });

  if (source === target) {
    return json({ words: existing, translated: 0 });
  }

  const { results, provider } = await translateWords(missing.map((w) => w.normalized), source, target);
  const rows = missing
    .map((w) => {
      const r = results.get(w.normalized);
      return {
        source_language: source,
        target_language: target,
        word_normalized: w.normalized,
        word_original: w.original ?? w.normalized,
        lemma: w.lemma ?? w.normalized,
        word_no_niqqud: source === 'he' ? w.noNiqqud ?? w.normalized : null,
        transcription: r?.transcription ?? null,
        part_of_speech: r?.partOfSpeech ?? null,
        translations: r?.translations ?? [],
        provider,
      };
    })
    .filter((r) => r.translations.length > 0);

  let saved = rows;
  if (rows.length) {
    const { data, error } = await supabase.from('dictionary_words').upsert(rows, { onConflict: 'source_language,target_language,word_normalized' }).select('*');
    if (error) return json({ error: error.message, words: [...(existing ?? []), ...rows] }, 500);
    saved = data ?? rows;
  }
  return json({ words: [...(existing ?? []).filter((r) => have.has(r.word_normalized)), ...saved], translated: rows.length, provider });
};
