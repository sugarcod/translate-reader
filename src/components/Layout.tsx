import { NavLink, Outlet } from 'react-router-dom';
import { GraduationCap, Library, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import Emblem from './Emblem';

const links = [
  { to: '/', label: 'Библиотека', icon: Library, end: true },
  { to: '/vocabulary', label: 'Словарь', icon: GraduationCap, end: false },
  { to: '/profile', label: 'Профиль', icon: UserRound, end: false },
];

export default function Layout() {
  const { profile, signOut } = useAuth();
  return (
    <div className="min-h-screen pb-24 md:pb-0">
      {!isSupabaseConfigured && (
        <div className="bg-[#f3e2c4] px-4 py-2 text-center text-sm text-ink">Supabase не настроен: задайте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.</div>
      )}
      <header className="sticky top-0 z-30 border-b border-line bg-paper/75 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:h-[72px]">
          <NavLink to="/" className="flex min-w-0 items-center gap-3">
            <Emblem className="h-10 w-10 shrink-0 drop-shadow-sm" />
            <span className="min-w-0 leading-none">
              <span className="block truncate font-display text-[1.55rem] font-semibold italic tracking-tight text-ink">Translate Reader</span>
              <span className="mt-1 hidden text-[10px] uppercase tracking-[0.32em] text-gold sm:block">ex libris · читальный зал</span>
            </span>
          </NavLink>
          <nav className="hidden items-center gap-1 rounded-full border border-line bg-white/60 p-1 shadow-[var(--shadow-paper)] md:flex">
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => 'nav-pill flex min-h-[40px] items-center gap-2 rounded-full px-4 text-sm font-semibold transition ' + (isActive ? 'active bg-paper text-ink' : 'text-ink-soft hover:text-ink')}>
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover ring-2 ring-gold/40 ring-offset-2 ring-offset-paper" />
            ) : (
              <span className="grid h-10 w-10 place-items-center rounded-full border border-gold/50 bg-white font-display text-lg font-semibold italic text-forest">{(profile?.display_name ?? '?').slice(0, 1).toUpperCase()}</span>
            )}
            <button onClick={() => void signOut()} title="Выйти" className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full text-ink-soft transition hover:bg-paper-2 hover:text-copper"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 md:py-10">
        <Outlet />
      </main>
      <nav className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex rounded-2xl border border-line bg-white/85 p-1 shadow-[var(--shadow-lift)] backdrop-blur-xl md:hidden">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => 'relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition ' + (isActive ? 'bg-forest text-paper shadow-sm' : 'text-ink-soft')}>
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
