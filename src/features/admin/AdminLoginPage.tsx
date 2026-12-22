import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getSupabaseClient } from '@/lib/supabase';
import { fetchServerAdminStatus } from '@/features/admin/adminApi';

// Fixed internal admin identity mapped to Supabase Auth; the secret access code/password
// is NEVER stored on the frontend — verified strictly server-side by Supabase Auth + Postgres RLS.
const DEFAULT_ADMIN_EMAIL =
  (import.meta.env.VITE_ADMIN_EMAIL as string | undefined)?.trim() || 'admin@soglom.uz';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectState = location.state as { from?: string; needsMfa?: boolean } | null;

  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [useCustomEmail, setUseCustomEmail] = useState(false);
  const [customEmail, setCustomEmail] = useState('');

  const [mfaCode, setMfaCode] = useState('');
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaStep, setMfaStep] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    let cancelled = false;

    (async () => {
      if (redirectState?.needsMfa) {
        const { data } = await supabase.auth.mfa.listFactors();
        const totp = data?.totp?.find((f) => f.status === 'verified');
        if (!cancelled && totp) {
          setMfaFactorId(totp.id);
          setMfaStep(true);
        }
        return;
      }

      const status = await fetchServerAdminStatus();
      if (cancelled || !status.is_admin) return;
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!cancelled && !(aal?.nextLevel === 'aal2' && aal.currentLevel !== 'aal2')) {
        navigate('/admin', { replace: true });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [redirectState?.needsMfa, navigate]);

  async function handleCodeLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!accessCode.trim()) {
      setError('Iltimos, admin kirish kodini (parolini) kiriting.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const targetEmail = useCustomEmail ? customEmail.trim() : DEFAULT_ADMIN_EMAIL;

      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: targetEmail,
        password: accessCode,
      });

      if (signInErr) {
        setError("Kirish kodi (parol) noto'g'ri yoki admin hisobi hali yaratilmagan.");
        return;
      }

      // Server-side admin role verification (PostgreSQL public.admin_users)
      const status = await fetchServerAdminStatus();
      if (!status.is_admin) {
        await supabase.auth.signOut();
        setError(
          "Ushbu hisobda faol administrator huquqi tasdiqlanmagan (public.admin_users tekshiruvi).",
        );
        return;
      }

      // If TOTP MFA is enrolled, require 6-digit code
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aalData?.nextLevel === 'aal2' && aalData.currentLevel !== 'aal2') {
        const { data: factors } = await supabase.auth.mfa.listFactors();
        const totp = factors?.totp?.find((f) => f.status === 'verified');
        if (totp) {
          setMfaFactorId(totp.id);
          setMfaStep(true);
          return;
        }
      }

      navigate(redirectState?.from || '/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kirishda kutilmagan xatolik');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMfaVerify(e: FormEvent) {
    e.preventDefault();
    if (!mfaFactorId) return;
    setError(null);
    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
        factorId: mfaFactorId,
      });
      if (chErr || !challenge) {
        setError(`MFA chaqiruvi xatosi: ${chErr?.message ?? ''}`);
        return;
      }

      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.id,
        code: mfaCode.trim(),
      });
      if (verErr) {
        setError("Tasdiqlash kodi noto'g'ri. Authenticator ilovasidagi 6 xonali kodni kiriting.");
        return;
      }

      navigate(redirectState?.from || '/admin', { replace: true });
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
              {mfaStep ? <KeyRound className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </span>
            <Badge tone="blue">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Himoyalangan hudud
            </Badge>
          </div>

          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
            {mfaStep ? 'Ikki bosqichli tasdiqlash (MFA)' : 'Admin panelga kirish'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {mfaStep
              ? 'Authenticator ilovasidagi 6 xonali TOTP kodni kiriting.'
              : 'Administrator maxfiy kirish kodini (parolini) kiriting. Tekshiruv server tomonida amalga oshiriladi.'}
          </p>

          {error ? (
            <Alert tone="error" className="mt-4">
              {error}
            </Alert>
          ) : null}

          {!mfaStep ? (
            <form onSubmit={handleCodeLogin} className="mt-6 space-y-4">
              {useCustomEmail ? (
                <div>
                  <label htmlFor="admin-email" className="block text-sm font-semibold text-slate-800">
                    Boshqa admin emaili
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={customEmail}
                    onChange={(e) => setCustomEmail(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                    placeholder="researcher@soglom.uz"
                  />
                </div>
              ) : null}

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
                disabled={submitting}
              >
                {submitting ? 'Serverda tekshirilmoqda...' : 'Admin panelga kirish'}
              </Button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setUseCustomEmail((p) => !p)}
                  className="text-xs font-medium text-slate-500 hover:text-blue-700 underline underline-offset-4 cursor-pointer"
                >
                  {useCustomEmail
                    ? 'Faqat asosiy admin kodi bilan kirish'
                    : "Boshqa tadqiqotchi/admin hisobi bilan kirish"}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleMfaVerify} className="mt-6 space-y-4">
              <div>
                <label htmlFor="mfa-code" className="block text-sm font-semibold text-slate-800">
                  6 xonali MFA kodi
                </label>
                <input
                  id="mfa-code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-lg font-bold tracking-[0.4em]"
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                size="lg"
                className="w-full"
                disabled={submitting}
              >
                {submitting ? 'Tasdiqlanmoqda...' : 'Kodni tasdiqlash'}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
