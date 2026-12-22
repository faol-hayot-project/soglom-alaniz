import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '@/components/ui/Spinner';
import { getSupabaseClient } from '@/lib/supabase';
import { fetchServerAdminStatus, type ServerAdminStatus } from '@/features/admin/adminApi';
import { useAuth } from '@/features/auth/AuthProvider';

const AdminContext = createContext<ServerAdminStatus | null>(null);

export function useAdminStatus(): ServerAdminStatus {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdminStatus AdminGuard ichida ishlatilishi kerak');
  return ctx;
}

export function AdminGuard({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();
  const [status, setStatus] = useState<ServerAdminStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [needsMfa, setNeedsMfa] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setStatus(null);
      setChecking(false);
      return;
    }

    let cancelled = false;
    setChecking(true);

    (async () => {
      try {
        const serverStatus = await fetchServerAdminStatus();
        if (cancelled) return;

        if (!serverStatus.is_admin) {
          setStatus(serverStatus);
          setChecking(false);
          return;
        }

        // Check Supabase MFA AAL level only for email-based accounts with enrolled TOTP
        if (serverStatus.auth_mode !== 'code') {
          try {
            const supabase = getSupabaseClient();
            const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
            if (
              !cancelled &&
              aalData &&
              aalData.nextLevel === 'aal2' &&
              aalData.currentLevel !== 'aal2'
            ) {
              setNeedsMfa(true);
            } else {
              setNeedsMfa(false);
            }
          } catch {
            if (!cancelled) setNeedsMfa(false);
          }
        } else {
          setNeedsMfa(false);
        }

        if (!cancelled) setStatus(serverStatus);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  if (authLoading || checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Administrator huquqlari serverda tekshirilmoqda..." />
      </div>
    );
  }

  if (!user || !status?.is_admin || needsMfa) {
    return <Navigate to="/admin/login" state={{ from: location.pathname, needsMfa }} replace />;
  }

  return <AdminContext.Provider value={status}>{children}</AdminContext.Provider>;
}
