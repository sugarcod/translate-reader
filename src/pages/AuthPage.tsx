import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { BookOpen, Loader2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export default function AuthPage() {
  const { session } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (session) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { display_name: name || email.split('@')[0] }, emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (!data.session) setInfo('Мы отправили письмо для подтверждения. Перейдите по ссылке и войдите.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(/invalid login/i.test(msg) ? 'Неверный email или пароль' : /already registered/i.test(msg) ? 'Пользователь с таким email уже зарегистрирован' : msg);
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
    if (error) setError(error.message);
  };

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink p-12 text-paper md:flex md:flex-col md:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent"><BookOpen className="h-5 w-5" /></span>
          <span className="font-serif text-2xl font-semibold">Translate Reader</span>
        </div>
        <div>
          <p className="font-serif text-4xl leading-tight">Читайте книги в оригинале —<br /><em className="text-amber-200">перевод всегда под рукой.</em></p>
          <p className="mt-6 max-w-md text-paper/70">Английский, немецкий, французский и иврит. Наведите на слово — увидите перевод, нажмите 💬 — переведём предложение целиком.</p>
        </div>
        <div className="flex gap-3 text-3xl">🇬🇧 🇩🇪 🇫🇷 🇮🇱</div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <h1 className="font-serif text-3xl font-semibold">{mode === 'signin' ? 'С возвращением' : 'Создать аккаунт'}</h1>
          <p className="mt-2 text-sm text-ink-soft">{mode === 'signin' ? 'Войдите, чтобы продолжить чтение.' : 'Пара секунд — и можно загружать первую книгу.'}</p>
          {!isSupabaseConfigured && <p className="mt-4 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Supabase не настроен — вход недоступен.</p>}
          <button onClick={() => void google()} className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl border border-line bg-white px-4 py-3 font-medium shadow-sm transition hover:bg-paper-2">
            <svg className="h-5 w-5" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
            Войти через Google
          </button>
          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-ink-soft"><span className="h-px flex-1 bg-line" />или по email<span className="h-px flex-1 bg-line" /></div>
          <form onSubmit={(e) => void submit(e)} className="space-y-3">
            {mode === 'signup' && (
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя" className="w-full rounded-xl border border-line bg-white px-4 py-3 outline-none focus:border-accent" />
            )}
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="email" className="w-full rounded-xl border border-line bg-white px-4 py-3 outline-none focus:border-accent" />
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Пароль (мин. 6 символов)" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} className="w-full rounded-xl border border-line bg-white px-4 py-3 outline-none focus:border-accent" />
            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {info && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{info}</p>}
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 font-semibold text-white transition hover:bg-orange-900 disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'signin' ? 'Войти' : 'Зарегистрироваться'}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-ink-soft">
            {mode === 'signin' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}{' '}
            <button onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')} className="font-semibold text-accent hover:underline">{mode === 'signin' ? 'Зарегистрироваться' : 'Войти'}</button>
          </p>
        </div>
      </div>
    </div>
  );
}
