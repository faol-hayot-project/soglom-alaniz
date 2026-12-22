import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { clientEnv } from '@/lib/env';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchServerAdminStatus, loginAdminWithCode } from '@/features/admin/adminApi';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { ensureAnonymousSession } = useAuth();
  const redirectState = location.state as { from?: string } | null;

  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!clientEnv.isSupabaseConfigured) return;
    let cancelled = false;

    (async () => {
      try {
        const status = await fetchServerAdminStatus();
        if (!cancelled && status.is_admin) {
          navigate('/admin', { replace: true });
        }
      } catch {
        // Ignore initial unauthenticated status errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  async function handleCodeLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!clientEnv.isSupabaseConfigured) {
      setError(
        "Supabase muhit o'zgaruvchilari (VITE_SUPABASE_URL va VITE_SUPABASE_PUBLISHABLE_KEY) hali sozlanmagan.",
      );
      return;
    }

    if (!accessCode.trim()) {
      setError('Iltimos, admin kirish kodini (parolini) kiriting.');
      return;
    }

    setSubmitting(true);
    try {
      // Works even when Supabase Email Auth is completely disabled (uses Anonymous JWT + server bcrypt RPC)
      await ensureAnonymousSession();

      const result = await loginAdminWithCode(accessCode.trim());
      if (!result.ok) {
        setError(result.error ?? "Admin kirish kodi (parol) noto'g'ri.");
        return;
      }

      navigate(redirectState?.from || '/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kirishda kutilmagan xatolik yuz berdi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-white to-blue-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Platforma bosh sahifasiga qaytish
          </Link>
        </div>

        <Card className="border-slate-200 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <Badge tone="blue">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Himoyalangan hudud
            </Badge>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Admin panelga kirish</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Email yoki login shart emas — faqat administrator maxfiy kirish kodini (parolini)
            kiriting. Tekshiruv server tomonida shifrlangan holda amalga oshiriladi.
          </p>

          {!clientEnv.isSupabaseConfigured ? (
            <Alert tone="warning" className="mt-4">
              Vercel yoki mahalliy muhitda <code>VITE_SUPABASE_URL</code> va{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> sozlanmagan.
            </Alert>
          ) : null}

          {error ? (
            <Alert tone="error" className="mt-4">
              {error}
            </Alert>
          ) : null}

          <form onSubmit={handleCodeLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-code" className="block text-sm font-semibold text-slate-800">
                Admin kirish kodi (parol)
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-code"
                  type={showCode ? 'text' : 'password'}
                  required
                  autoFocus
                  autoComplete="current-password"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="Maxfiy kodni kiriting..."
                  className="block w-full rounded-xl border border-slate-300 py-3 pl-4 pr-11 text-base tracking-wider focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowCode((p) => !p)}
                  aria-label={showCode ? 'Kodni yashirish' : "Kodni ko'rsatish"}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="secondary"
              size="lg"
              className="w-full"
              disabled={submitting || !clientEnv.isSupabaseConfigured}
            >
              {submitting ? 'Serverda tekshirilmoqda...' : 'Admin panelga kirish'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
