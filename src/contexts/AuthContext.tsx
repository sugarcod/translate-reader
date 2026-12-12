import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { DEFAULT_READER_SETTINGS, type Profile, type ReaderSettings } from '../lib/types';
import { DEFAULT_TARGET_LANGUAGE, type TargetLanguage } from '../lib/languages';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  targetLanguage: TargetLanguage;
  readerSettings: ReaderSettings;
  updateProfile: (patch: Partial<Omit<Profile, 'id'>>) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      return;
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (data) {
      setProfile(data as Profile);
      return;
    }
    // trigger normally creates it; create defensively if missing
    const { data: created } = await supabase
      .from('profiles')
      .upsert({ id: user.id, email: user.email, display_name: user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? null, avatar_url: user.user_metadata?.avatar_url ?? null })
      .select('*')
      .maybeSingle();
    setProfile((created as Profile) ?? null);
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      await loadProfile(data.session?.user ?? null).catch(() => undefined);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setTimeout(() => void loadProfile(s?.user ?? null).catch(() => undefined), 0);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const updateProfile = useCallback(
    async (patch: Partial<Omit<Profile, 'id'>>) => {
      if (!session?.user) return;
      setProfile((p) => (p ? { ...p, ...patch } : p));
      const { error } = await supabase.from('profiles').update(patch).eq('id', session.user.id);
      if (error) throw error;
    },
    [session],
  );

  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      targetLanguage: profile?.target_language ?? DEFAULT_TARGET_LANGUAGE,
      readerSettings: { ...DEFAULT_READER_SETTINGS, ...(profile?.reader_settings ?? {}) },
      updateProfile,
      refreshProfile: () => loadProfile(session?.user ?? null),
      signOut: async () => {
        await supabase.auth.signOut();
        setProfile(null);
      },
    }),
    [session, profile, loading, updateProfile, loadProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
