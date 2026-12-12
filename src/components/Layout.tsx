import { NavLink, Outlet } from 'react-router-dom';
import { BookOpen, GraduationCap, Library, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';

const links = [
  { to: '/', label: 'Библиотека', icon: Library, end: true },
  { to: '/vocabulary', label: 'Словарь', icon: GraduationCap, end: false },
  { to: '/profile', label: 'Профиль', icon: UserRound, end: false },
];

export default function Layout() {
  const { profile, signOut } = useAuth();
  return (
    <div className="min-h-screen pb-20 md:pb-0">
      {!isSupabaseConfigured && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">Supabase не настроен: задайте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.</div>
      )}
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-paper"><BookOpen className="h-5 w-5" /></span>
            <span className="font-serif text-xl font-semibold tracking-tight">Translate Reader</span>
          </NavLink>
          <nav className="hidden items-center gap-1 md:flex">
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => 'flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ' + (isActive ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-paper-2')}>
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-line" />
            ) : (
              <span className="grid h-9 w-9 place-items-center rounded-full bg-accent-soft font-semibold text-accent">{(profile?.display_name ?? '?').slice(0, 1).toUpperCase()}</span>
            )}
            <button onClick={() => void signOut()} title="Выйти" className="rounded-full p-2 text-ink-soft hover:bg-paper-2"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-paper/95 backdrop-blur md:hidden">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => 'flex flex-1 flex-col items-center gap-1 py-2.5 text-xs ' + (isActive ? 'text-accent' : 'text-ink-soft')}>
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
