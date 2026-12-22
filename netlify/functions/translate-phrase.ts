import { json, TARGET, userClient } from './_shared/http';
import { translateTexts } from './_shared/translator';

export default async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const auth = await userClient(req);
  if (auth instanceof Response) return auth;

  let body: { text?: string; source?: string; target?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Некорректный JSON' }, 400);
  }
  const { text, source, target } = body;
  if (!text?.trim() || !source || !target || !TARGET.includes(target)) {
    return json({ error: 'Некорректный запрос' }, 400);
  }

  try {
    const { results, provider } = await translateTexts([text.trim()], source, target);
    const translation = results[0]?.trim();
    if (!translation) return json({ error: 'Переводчик вернул пустой ответ' }, 502);
    return json({ translation, provider });
  } catch (e) {
    return json({ error: 'Не удалось перевести: ' + (e instanceof Error ? e.message : String(e)) }, 502);
  }
};
