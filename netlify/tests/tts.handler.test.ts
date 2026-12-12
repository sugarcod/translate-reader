import { describe, expect, it, vi } from 'vitest';

let authed = true;
vi.mock('../functions/_shared/http', async (orig) => {
  const real = await orig<typeof import('../functions/_shared/http')>();
  return { ...real, userClient: async () => (authed ? { supabase: {}, userId: 'u1' } : real.json({ error: 'Требуется авторизация' }, 401)) };
});
import handler from '../functions/tts';

const mp3 = () => vi.stubGlobal('fetch', async () => new Response(new Uint8Array([0xff, 0xfb, 1, 2]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }));
const post = (body: unknown) => new Request('https://x.test/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

describe('/api/tts handler', () => {
  it('401 without a valid session', async () => {
    authed = false;
    const res = await handler(post({ text: 'hi', lang: 'en' }));
    expect(res.status).toBe(401);
    authed = true;
  });
  it('405 for other methods', async () => {
    expect((await handler(new Request('https://x.test/api/tts', { method: 'PUT' }))).status).toBe(405);
  });
  it('400 for bad input', async () => {
    expect((await handler(post({ text: '', lang: 'en' }))).status).toBe(400);
    expect((await handler(post({ text: 'hi', lang: 'ru' }))).status).toBe(400);
    expect((await handler(post({ text: 'x'.repeat(201), lang: 'en' }))).status).toBe(400);
    expect((await handler(new Request('https://x.test/api/tts', { method: 'POST', body: 'not json' }))).status).toBe(400);
  });
  it('returns audio/mpeg with private cache headers (POST and GET)', async () => {
    mp3();
    for (const req of [post({ text: 'Hello world', lang: 'en' }), new Request('https://x.test/api/tts?text=' + encodeURIComponent('שלום עולם') + '&lang=he')]) {
      const res = await handler(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('audio/mpeg');
      expect(res.headers.get('cache-control')).toBe('private, max-age=86400');
      expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(3);
    }
  });
});
