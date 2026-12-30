import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { clearAllKeksFromDevice, clearKekFromDevice } from '../utils/safeWordCrypto';
import { clearLocalUserDataKeys } from '../utils/storage';
import { deriveAndCacheUserKek } from '../utils/supabaseData';

const NAV_STATE_SESSION_KEY = 'cyber_ctrl_nav_state';

function clearSessionNavState(): void {
  try {
    window.sessionStorage.removeItem(NAV_STATE_SESSION_KEY);
    for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith('cyber_ctrl_check_draft_')) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export interface SignUpResult {
  needsEmailVerification: boolean;
  alreadyRegisteredHint: boolean;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signingOut: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (fullName: string, email: string, password: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  // Prevents onAuthStateChange from racing ahead of password-based KEK derivation during signIn/signUp
  const manualAuthInFlightRef = useRef(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted || manualAuthInFlightRef.current) return;
      setSession((prev) => {
        if (
          prev?.user?.id === nextSession?.user?.id &&
          prev?.access_token === nextSession?.access_token
        ) {
          return prev;
        }
        return nextSession ?? null;
      });
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    manualAuthInFlightRef.current = true;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      if (!data.session || !data.user) {
        throw new Error('Authentication succeeded without an active session.');
      }

      const fullName =
        typeof data.user.user_metadata?.full_name === 'string'
          ? data.user.user_metadata.full_name
          : '';
      await deriveAndCacheUserKek(
        data.user.id,
        password,
        data.user.email ?? email.trim(),
        fullName,
      );
      clearSessionNavState();
      setSession(data.session);
    } finally {
      manualAuthInFlightRef.current = false;
    }
  }, []);

  const signUp = useCallback(
    async (fullName: string, email: string, password: string): Promise<SignUpResult> => {
      const supabase = getSupabaseClient();
      manualAuthInFlightRef.current = true;
      try {
        const cleanEmail = email.trim();
        const cleanName = fullName.trim();
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { full_name: cleanName },
            emailRedirectTo:
              typeof window !== 'undefined' ? window.location.origin : undefined,
          },
        });
        if (error) throw error;

        if (data.session && data.user) {
          await deriveAndCacheUserKek(data.user.id, password, cleanEmail, cleanName);
          clearSessionNavState();
          setSession(data.session);
          return { needsEmailVerification: false, alreadyRegisteredHint: false };
        }

        const alreadyRegisteredHint =
          Boolean(data.user) &&
          Array.isArray(data.user?.identities) &&
          data.user.identities.length === 0;

        return {
          needsEmailVerification: true,
          alreadyRegisteredHint,
        };
      } finally {
        manualAuthInFlightRef.current = false;
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    setSigningOut(true);
    const currentUserId = session?.user?.id;
    try {
      if (currentUserId) {
        await clearKekFromDevice(currentUserId);
      } else {
        await clearAllKeksFromDevice();
      }
      clearLocalUserDataKeys();
      clearSessionNavState();
      if (isSupabaseConfigured) {
        const supabase = getSupabaseClient();
        await supabase.auth.signOut();
      }
      setSession(null);
    } finally {
      setSigningOut(false);
    }
  }, [session?.user?.id]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        signingOut,
        isConfigured: isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
