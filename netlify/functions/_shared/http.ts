import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export const SOURCE = ['en', 'de', 'fr', 'he'];
export const TARGET = ['ru', 'en', 'uk', 'de', 'fr', 'he', 'es'];

/** Supabase client acting as the calling user (RLS applies), or an error response. */
export async function userClient(req: Request): Promise<{ supabase: SupabaseClient; userId: string } | Response> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anon) return json({ error: 'Supabase не настроен на сервере (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)' }, 500);
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Требуется авторизация' }, 401);
  const supabase = createClient(url, anon, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return json({ error: 'Сессия недействительна' }, 401);
  return { supabase, userId: data.user.id };
}
