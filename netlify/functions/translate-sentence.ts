import { json, TARGET, userClient } from './_shared/http';
import { translateTexts } from './_shared/translator';

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const auth = await userClient(req);
  if (auth instanceof Response) return auth;
  const { supabase } = auth;

  let body: { sentenceId?: string; target?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Некорректный JSON' }, 400);
  }
  const { sentenceId, target } = body;
  if (!sentenceId || !target || !TARGET.includes(target)) return json({ error: 'Некорректный запрос' }, 400);

  const cached = await supabase.from('sentence_translations').select('translation, provider').eq('sentence_id', sentenceId).eq('target_language', target).maybeSingle();
  if (cached.data) return json({ translation: cached.data.translation, provider: cached.data.provider, cached: true });

  // RLS guarantees the sentence belongs to the caller
  const { data: sentence, error } = await supabase.from('sentences').select('id, text, books!inner(source_language)').eq('id', sentenceId).maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!sentence) return json({ error: 'Предложение не найдено' }, 404);
  const books = sentence.books as unknown as { source_language: string } | { source_language: string }[];
  const source = Array.isArray(books) ? books[0]?.source_language : books.source_language;

  try {
    const { results, provider } = await translateTexts([sentence.text], source, target);
    const translation = results[0]?.trim();
    if (!translation) return json({ error: 'Переводчик вернул пустой ответ' }, 502);
    await supabase.from('sentence_translations').upsert({ sentence_id: sentenceId, target_language: target, translation, provider }, { onConflict: 'sentence_id,target_language' });
    return json({ translation, provider, cached: false });
  } catch (e) {
    return json({ error: 'Не удалось перевести: ' + (e instanceof Error ? e.message : String(e)) }, 502);
  }
};
