import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { appConfig } from '@/app/configuration/appConfig';
import { getSupabaseClient } from '@/services/supabase/client';
import { setActiveLearnerId } from '@/services/storage/learnerStorage';
import { retryLessonProgress } from '@/services/supabase/learningData';
import { importGuestSnapshot } from '@/services/supabase/guestAccountImport';
import { retryLearnerAccountSettings } from '@/services/supabase/learnerAccountData';
import { refreshLearnerCustomVocabulary, retryLearnerContentFavorites, retryLearnerContentProgress } from '@/services/supabase/learnerContentSync';

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  passwordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<{ confirmationRequired: boolean }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error('خدمة الحسابات غير مهيأة. أضف بيانات Supabase أولًا.');
  return client;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [passwordRecovery, setPasswordRecovery] = useState(() => typeof window !== 'undefined' && window.location.hash.includes('type=recovery'));

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setLoading(false);
      return;
    }
    let active = true;
    void client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) console.error('Supabase session restore failed:', error.message);
      setActiveLearnerId(data.session?.user.id ?? null);
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
      if (active) {
        if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
        if (event === 'SIGNED_OUT') setPasswordRecovery(false);
        setActiveLearnerId(nextSession?.user.id ?? null);
        setSession(nextSession);
        setLoading(false);
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) return;
    let active = true;
    void importGuestSnapshot(userId).then((result) => {
      if (active && result) console.info('Guest data import verified:', result.importedItems + result.replayedItems);
    }).catch((error: unknown) => {
      if (active) console.error('Guest data import paused; local guest data was retained:', error);
    }).finally(() => {
      if (!active) return;
      void refreshLearnerCustomVocabulary(userId).catch((error: unknown) => {
        if (active) console.error('Custom vocabulary sync remains queued for retry:', error);
      });
    });
    void retryLessonProgress(userId).catch((error: unknown) => {
      if (active) console.error('Lesson progress sync remains queued for retry:', error);
    });
    void retryLearnerAccountSettings(userId).catch((error: unknown) => {
      if (active) console.error('Account settings sync remains queued for retry:', error);
    });
    void retryLearnerContentFavorites(userId).catch((error: unknown) => {
      if (active) console.error('Content favorites sync remains queued for retry:', error);
    });
    void retryLearnerContentProgress(userId).catch((error: unknown) => {
      if (active) console.error('Content progress sync remains queued for retry:', error);
    });
    void refreshLearnerCustomVocabulary(userId).catch((error: unknown) => {
      if (active) console.error('Custom vocabulary sync remains queued for retry:', error);
    });
    const retryPending = () => {
      if (!active) return;
      void retryLessonProgress(userId).catch((error: unknown) => {
        if (active) console.error('Lesson progress retry failed:', error);
      });
      void retryLearnerAccountSettings(userId).catch((error: unknown) => {
        if (active) console.error('Account settings retry failed:', error);
      });
      void retryLearnerContentFavorites(userId).catch((error: unknown) => {
        if (active) console.error('Content favorites retry failed:', error);
      });
      void retryLearnerContentProgress(userId).catch((error: unknown) => {
        if (active) console.error('Content progress retry failed:', error);
      });
      void refreshLearnerCustomVocabulary(userId).catch((error: unknown) => {
        if (active) console.error('Custom vocabulary retry failed:', error);
      });
    };
    const retryWhenVisible = () => {
      if (document.visibilityState === 'visible') retryPending();
    };
    window.addEventListener('online', retryPending);
    document.addEventListener('visibilitychange', retryWhenVisible);
    return () => {
      active = false;
      window.removeEventListener('online', retryPending);
      document.removeEventListener('visibilitychange', retryWhenVisible);
    };
  }, [session?.user.id]);

  const value = useMemo<AuthContextValue>(() => ({
    configured: appConfig.supabase.isConfigured,
    loading,
    session,
    user: session?.user ?? null,
    passwordRecovery,
    async signIn(email, password) {
      const { error } = await requireClient().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    },
    async signUp(email, password, displayName) {
      const { data, error } = await requireClient().auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: displayName.trim() } },
      });
      if (error) throw error;
      return { confirmationRequired: !data.session };
    },
    async signOut() {
      const { error } = await requireClient().auth.signOut();
      if (error) throw error;
    },
    async sendPasswordReset(email) {
      const { error } = await requireClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      });
      if (error) throw error;
    },
    async updatePassword(password) {
      const { error } = await requireClient().auth.updateUser({ password });
      if (error) throw error;
      setPasswordRecovery(false);
    },
  }), [loading, passwordRecovery, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
