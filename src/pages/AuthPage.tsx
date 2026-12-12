import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Emblem from '../components/Emblem';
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

  const input = 'min-h-[48px] w-full rounded-lg border border-line bg-white/80 px-4 py-3 outline-none transition placeholder:text-ink-soft/60 focus:border-gold focus:bg-white focus:ring-4 focus:ring-gold/15';

  return (
    <div className="grid min-h-screen md:grid-cols-[1.1fr_1fr]">
      {/* ── showcase: ex-libris bookplate ── */}
      <div className="relative hidden overflow-hidden bg-[#13291f] p-12 text-[#efe6d2] md:flex md:flex-col md:justify-between">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(700px 500px at 20% 10%, rgba(182,129,58,.22), transparent 60%), radial-gradient(600px 600px at 90% 90%, rgba(198,93,59,.18), transparent 60%)' }} />
        {/* astrolabe linework */}
        <div className="pointer-events-none absolute -right-40 top-1/2 h-[720px] w-[720px] -translate-y-1/2 opacity-[.22]">
        <svg viewBox="-200 -200 400 400" className="spin-slow h-full w-full" aria-hidden="true">
          <g fill="none" stroke="#d9b06a" strokeWidth=".8">
            <circle r="190" /><circle r="172" strokeDasharray="2 5" /><circle r="150" /><circle r="110" /><circle r="62" />
            {Array.from({ length: 24 }, (_, i) => <line key={i} x1="0" y1="-190" x2="0" y2="-172" transform={'rotate(' + i * 15 + ')'} />)}
            {Array.from({ length: 12 }, (_, i) => <path key={'p' + i} d="M0 -150 C 40 -100 40 -60 0 -62 C -40 -60 -40 -100 0 -150 Z" transform={'rotate(' + i * 30 + ')'} />)}
            {Array.from({ length: 8 }, (_, i) => <ellipse key={'e' + i} rx="150" ry="52" transform={'rotate(' + i * 22.5 + ')'} />)}
            <path d="M0 -110 L12 -12 L110 0 L12 12 L0 110 L-12 12 L-110 0 L-12 -12 Z" />
          </g>
        </svg>
        </div>
        <div className="relative flex items-center gap-3">
          <Emblem className="h-12 w-12" />
          <div>
            <p className="font-display text-3xl font-semibold italic leading-none">Translate Reader</p>
            <p className="mt-1.5 text-[10px] uppercase tracking-[0.34em] text-[#d9b06a]">ex libris · читальный зал</p>
          </div>
        </div>
        <div className="relative max-w-lg">
          <p className="eyebrow !text-[#d9b06a]">Литературный салон</p>
          <h1 className="mt-4 font-display text-6xl font-semibold leading-[0.95]">Читайте книги<br />в оригинале —<br /><em className="text-[#e7c27f]">перевод на полях.</em></h1>
          <p className="mt-6 max-w-md text-[15px] leading-relaxed text-[#efe6d2]/75">Английский, немецкий, французский и иврит. Наведите на слово — увидите перевод; нажмите 💬 — переведём предложение; 🔊 — прочитаем вслух.</p>
        </div>
        {/* floating multilingual word cards */}
        <div className="relative h-36">
          {[
            { w: 'serendipity', t: 'счастливая случайность', l: 'EN', x: '0%', y: '10%', r: '-4deg', d: '0s' },
            { w: 'Fernweh', t: 'тоска по дальним краям', l: 'DE', x: '30%', y: '45%', r: '3deg', d: '1.2s' },
            { w: 'flâner', t: 'бродить без цели', l: 'FR', x: '56%', y: '0%', r: '-2deg', d: '2.4s' },
            { w: 'סַבְלָנוּת', t: 'терпение', l: 'עברית', x: '78%', y: '50%', r: '5deg', d: '3.6s', he: true },
          ].map((c) => (
            <div key={c.w} className="drift absolute w-44 rounded-md border border-[#d9b06a]/40 bg-[#f7f0e1] px-3 py-2.5 text-ink shadow-[0_18px_30px_-12px_rgba(0,0,0,.6)]" style={{ left: c.x, top: c.y, ['--r' as string]: c.r, animationDelay: c.d }}>
              <span className="absolute right-2 top-1.5 text-[9px] font-bold tracking-widest text-copper">{c.l}</span>
              <p className={'text-lg font-semibold ' + (c.he ? 'font-[family-name:var(--font-hebrew)]' : 'font-display italic')} dir={c.he ? 'rtl' : 'ltr'}>{c.w}</p>
              <div className="my-1 h-px bg-copper/25" />
              <p className="text-xs text-ink-soft">{c.t}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── sign-in card ── */}
      <div className="flex items-center justify-center px-5 py-10 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 md:hidden">
            <Emblem className="h-11 w-11" />
            <span className="font-display text-3xl font-semibold italic">Translate Reader</span>
          </div>
          <div className="paper-card relative p-6 sm:p-8">
            <div className="pointer-events-none absolute inset-[6px] rounded-[10px] border border-gold/30" />
            <p className="eyebrow">{mode === 'signin' ? 'Читательский билет' : 'Новый читатель'}</p>
            <h1 className="mt-2 font-display text-4xl font-semibold leading-tight">{mode === 'signin' ? 'С возвращением' : 'Создать аккаунт'}</h1>
            <p className="mt-2 text-sm text-ink-soft">{mode === 'signin' ? 'Войдите, чтобы продолжить чтение с того же места.' : 'Пара секунд — и можно ставить первую книгу на полку.'}</p>
            {!isSupabaseConfigured && <p className="mt-4 rounded-lg bg-[#f3e2c4] p-3 text-sm">Supabase не настроен — вход недоступен.</p>}
            <button onClick={() => void google()} className="relative mt-6 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-lg border border-line bg-white px-4 py-3 font-semibold shadow-[var(--shadow-paper)] transition hover:border-gold/60">
              <svg className="h-5 w-5" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Войти через Google
            </button>
            <div className="ornament my-6 text-[11px] uppercase tracking-[0.25em]">или по email</div>
            <form onSubmit={(e) => void submit(e)} className="relative space-y-3">
              {mode === 'signup' && <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя" className={input} />}
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="email" className={input} />
              <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Пароль (мин. 6 символов)" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} className={input} />
              {error && <p className="rounded-lg border border-copper/30 bg-copper/10 p-3 text-sm text-[#8a3a20]">{error}</p>}
              {info && <p className="rounded-lg border border-forest/25 bg-accent-soft p-3 text-sm text-forest">{info}</p>}
              <button disabled={busy} className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-lg bg-forest px-4 py-3 font-semibold text-paper shadow-[0_10px_20px_-10px_rgba(30,77,59,.8)] transition hover:bg-forest-deep disabled:opacity-60">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === 'signin' ? 'Войти' : 'Зарегистрироваться'}
              </button>
            </form>
            <p className="relative mt-6 text-center text-sm text-ink-soft">
              {mode === 'signin' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}{' '}
              <button onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')} className="min-h-[44px] font-semibold text-copper underline decoration-gold/50 underline-offset-4 hover:decoration-copper">{mode === 'signin' ? 'Зарегистрироваться' : 'Войти'}</button>
            </p>
          </div>
          <p className="mt-6 text-center font-display text-lg italic text-ink-soft">«Чтение — вот лучшее учение». — А. С. Пушкин</p>
        </div>
      </div>
    </div>
  );
}
