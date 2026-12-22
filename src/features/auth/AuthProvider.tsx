import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { clientEnv } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';
import type { UserProfileRow } from '@/lib/database.types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfileRow | null;
  loading: boolean;
  ensureAnonymousSession: () => Promise<{ user: User; profile: UserProfileRow }>;
  refreshProfile: () => Promise<UserProfileRow | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchOrCreateProfile(user: User): Promise<UserProfileRow> {
  const supabase = getSupabaseClient();
  const { data: existing, error: fetchError } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Foydalanuvchi profilini yuklashda xato: ${fetchError.message}`);
  }
  if (existing) {
    return existing as UserProfileRow;
  }

  const isAnon = Boolean((user as { is_anonymous?: boolean }).is_anonymous);
  const { data: created, error: insertError } = await supabase
    .from('users')
    .insert({ id: user.id, is_anonymous: isAnon })
    .select('*')
    .single();

  if (insertError) {
    // Handle concurrent creation race safely
    const { data: retry, error: retryErr } = await supabase
      .from('users')
      .select('*')
      .eq('id', user.id)
      .single();
    if (retryErr || !retry) {
      throw new Error(`Anonim profil yaratishda xato: ${insertError.message}`);
    }
    return retry as UserProfileRow;
  }

  return created as UserProfileRow;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfileRow | null>(null);
  const [loading, setLoading] = useState<boolean>(clientEnv.isSupabaseConfigured);

  useEffect(() => {
    if (!clientEnv.isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        if (data.session?.user) {
          try {
            const p = await fetchOrCreateProfile(data.session.user);
            if (mounted) setProfile(p);
          } catch {
            if (mounted) setProfile(null);
          }
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (!nextSession?.user) {
        setProfile(null);
        return;
      }
      fetchOrCreateProfile(nextSession.user)
        .then((p) => {
          if (mounted) setProfile(p);
        })
        .catch(() => {
          if (mounted) setProfile(null);
        });
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const ensureAnonymousSession = useCallback(async () => {
    const supabase = getSupabaseClient();
    const { data: existingData } = await supabase.auth.getSession();

    if (existingData.session?.user) {
      const p = await fetchOrCreateProfile(existingData.session.user);
      setSession(existingData.session);
      setProfile(p);
      return { user: existingData.session.user, profile: p };
    }

    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data.user || !data.session) {
      throw new Error(
        error?.message ||
          "Anonim sessiya ochib bo'lmadi. Supabase loyihasida Anonymous Sign-Ins yoqilganini tekshiring.",
      );
    }

    const p = await fetchOrCreateProfile(data.user);
    setSession(data.session);
    setProfile(p);
    return { user: data.user, profile: p };
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return null;
    const p = await fetchOrCreateProfile(session.user);
    setProfile(p);
    return p;
  }, [session?.user]);

  const signOut = useCallback(async () => {
    if (!clientEnv.isSupabaseConfigured) return;
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      ensureAnonymousSession,
      refreshProfile,
      signOut,
    }),
    [session, profile, loading, ensureAnonymousSession, refreshProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth AuthProvider ichida ishlatilishi kerak');
  }
  return ctx;
}
