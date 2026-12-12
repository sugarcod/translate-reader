import { json, userClient } from './_shared/http';
import { fetchGoogleTts, validateTtsInput } from './_shared/tts';

/**
 * GET/POST /api/tts  { text, lang: en|de|fr|he }  →  audio/mpeg
 * Requires a valid Supabase access token, so it can't be used as an open proxy.
 */
export default async (req: Request) => {
  if (req.method !== 'POST' && req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  const auth = await userClient(req);
  if (auth instanceof Response) return auth;

  let text: unknown;
  let lang: unknown;
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams;
    text = q.get('text');
    lang = q.get('lang');
  } else {
    try {
      const body = (await req.json()) as { text?: unknown; lang?: unknown };
      text = body.text;
      lang = body.lang;
    } catch {
      return json({ error: 'Некорректный JSON' }, 400);
    }
  }
  const input = validateTtsInput(text, lang);
  if (!input.ok) return json({ error: input.error }, 400);

  const result = await fetchGoogleTts(input.text, input.lang);
  if (!result.ok) return json({ error: result.error }, result.status);
  return new Response(result.audio, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(result.audio.byteLength),
      'Cache-Control': 'private, max-age=86400',
    },
  });
};
