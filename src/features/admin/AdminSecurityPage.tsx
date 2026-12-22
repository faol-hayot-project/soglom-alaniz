import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { getSupabaseClient } from '@/lib/supabase';
import { useAdminStatus } from '@/features/admin/AdminGuard';
import { fetchAdminAuditLogs, rotateAdminAccessCode } from '@/features/admin/adminApi';
import type { AdminAuditLogRow } from '@/lib/database.types';

interface MfaFactorItem {
  id: string;
  friendly_name?: string;
  status: string;
}

export function AdminSecurityPage() {
  const admin = useAdminStatus();

  const [currentCode, setCurrentCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [rotating, setRotating] = useState(false);
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const [codeErr, setCodeErr] = useState<string | null>(null);

  const [factors, setFactors] = useState<MfaFactorItem[]>([]);
  const [enrolling, setEnrolling] = useState<{
    factorId: string;
    qrSvg: string;
    secret: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);
  const [mfaErr, setMfaErr] = useState<string | null>(null);

  const [logs, setLogs] = useState<AdminAuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const auditRows = await fetchAdminAuditLogs(100);
      setLogs(auditRows);

      if (admin.auth_mode !== 'code') {
        const supabase = getSupabaseClient();
        const { data: factorData } = await supabase.auth.mfa.listFactors();
        setFactors((factorData?.totp ?? []) as MfaFactorItem[]);
      }
    } finally {
      setLoading(false);
    }
  }, [admin.auth_mode]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleRotateCode(e: FormEvent) {
    e.preventDefault();
    setCodeErr(null);
    setCodeMsg(null);

    if (newCode.trim().length < 6) {
      setCodeErr("Yangi kirish kodi kamida 6 ta belgidan iborat bo'lishi kerak.");
      return;
    }
    if (newCode.trim() !== confirmCode.trim()) {
      setCodeErr('Yangi kirish kodi va tasdiqlash maydoni mos kelmadi.');
      return;
    }

    setRotating(true);
    try {
      const res = await rotateAdminAccessCode(currentCode.trim(), newCode.trim());
      if (!res.ok) {
        setCodeErr(res.error ?? "Kirish kodini o'zgartirib bo'lmadi.");
        return;
      }
      setCurrentCode('');
      setNewCode('');
      setConfirmCode('');
      setCodeMsg(
        "Admin kirish kodi muvaffaqiyatli yangilandi va boshqa qurilmalardagi sessiyalar yopildi!",
      );
      await loadAll();
    } finally {
      setRotating(false);
    }
  }

  async function startEnrollTotp() {
    setMfaErr(null);
    setMfaMsg(null);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'STTI Admin Authenticator',
    });
    if (error || !data) {
      setMfaErr(error?.message ?? "MFA ni boshlab bo'lmadi");
      return;
    }
    setEnrolling({
      factorId: data.id,
      qrSvg: data.totp.qr_code,
      secret: data.totp.secret,
    });
  }

  async function confirmEnrollTotp(e: FormEvent) {
    e.preventDefault();
    if (!enrolling) return;
    setMfaErr(null);
    const supabase = getSupabaseClient();
    const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({
      factorId: enrolling.factorId,
    });
    if (chErr || !challenge) {
      setMfaErr(chErr?.message ?? 'MFA chaqiruv xatosi');
      return;
    }
    const { error: verErr } = await supabase.auth.mfa.verify({
      factorId: enrolling.factorId,
      challengeId: challenge.id,
      code: verifyCode.trim(),
    });
    if (verErr) {
      setMfaErr("Kod noto'g'ri. Authenticator ilovasidagi joriy 6 xonali kodni kiriting.");
      return;
    }
    setEnrolling(null);
    setVerifyCode('');
    setMfaMsg('Ikki bosqichli tasdiqlash (TOTP MFA) muvaffaqiyatli faollashtirildi!');
    await loadAll();
  }

  async function removeFactor(factorId: string) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      setMfaErr(error.message);
      return;
    }
    setMfaMsg("MFA faktori o'chirildi.");
    await loadAll();
  }

  if (loading) {
    return (
      <Card className="py-16 text-center">
        <Spinner label="Xavfsizlik va audit jurnali yuklanmoqda..." />
      </Card>
    );
  }

  const verifiedFactors = factors.filter((f) => f.status === 'verified');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Admin xavfsizligi va Audit jurnali
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Admin kirish kodini boshqaring va barcha administrator amallarini kuzating.
        </p>
      </div>

      {/* Code-only Auth Status & Passcode Rotation */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Admin maxfiy kirish kodi (Parol)
            </h2>
          </div>
          <Badge tone="green">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Serverda bcrypt bilan himoyalangan
          </Badge>
        </div>

        <p className="text-xs text-slate-600">
          Kod orqali sessiyalar 12 soat davomida faol bo&apos;ladi, brute-force cheklovi bilan
          himoyalangan va &laquo;Chiqish&raquo; bosilganda darhol serverda bekor qilinadi.
          {admin.expires_at
            ? ` Joriy sessiya muddati: ${new Date(admin.expires_at).toLocaleString('uz-UZ')}.`
            : ''}
        </p>

        {codeErr ? <Alert tone="error">{codeErr}</Alert> : null}
        {codeMsg ? <Alert tone="success">{codeMsg}</Alert> : null}

        {admin.role === 'super_admin' ? (
          <form onSubmit={handleRotateCode} className="grid gap-3 sm:grid-cols-3 pt-1">
            <div>
              <label htmlFor="curr-code" className="block text-xs font-semibold text-slate-700">
                Joriy admin kodi
              </label>
              <input
                id="curr-code"
                type="password"
                required
                value={currentCode}
                onChange={(e) => setCurrentCode(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Joriy kod"
              />
            </div>
            <div>
              <label htmlFor="new-code" className="block text-xs font-semibold text-slate-700">
                Yangi admin kodi (kamida 6 belgi)
              </label>
              <input
                id="new-code"
                type="password"
                required
                minLength={6}
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Yangi maxfiy kod"
              />
            </div>
            <div>
              <label htmlFor="confirm-code" className="block text-xs font-semibold text-slate-700">
                Yangi kodni tasdiqlang
              </label>
              <input
                id="confirm-code"
                type="password"
                required
                minLength={6}
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Qayta kiriting"
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" variant="secondary" size="sm" disabled={rotating}>
                {rotating ? 'Yangilanmoqda...' : "Admin kodini o'zgartirish"}
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      {/* TOTP MFA Management (shown for email-authenticated admin accounts) */}
      {admin.auth_mode !== 'code' ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900">
                Ikki bosqichli tasdiqlash (TOTP MFA)
              </h2>
            </div>
            <Badge tone={verifiedFactors.length > 0 ? 'green' : 'amber'}>
              {verifiedFactors.length > 0 ? 'Faollashtirilgan' : 'Hali ulanmagan'}
            </Badge>
          </div>

          {mfaErr ? <Alert tone="error">{mfaErr}</Alert> : null}
          {mfaMsg ? <Alert tone="success">{mfaMsg}</Alert> : null}

          {verifiedFactors.length > 0 ? (
            <div className="space-y-2">
              {verifiedFactors.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                    <span className="font-semibold">{f.friendly_name || 'TOTP Authenticator'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeFactor(f.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Uzish
                  </button>
                </div>
              ))}
            </div>
          ) : !enrolling ? (
            <div>
              <p className="text-sm text-slate-600">
                Google Authenticator, Authy yoki 1Password ilovasi orqali admin hisobingizni qo&apos;shimcha
                himoya qiling.
              </p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => void startEnrollTotp()}>
                TOTP MFA ni ulash
              </Button>
            </div>
          ) : null}

          {enrolling ? (
            <form onSubmit={confirmEnrollTotp} className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-4">
              <p className="text-sm font-semibold text-slate-900">
                1. Authenticator ilovasida QR kodni skanerlang (yoki kalitni qo&apos;lda kiriting):
              </p>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <img
                  src={enrolling.qrSvg}
                  alt="TOTP MFA QR kod"
                  className="h-40 w-40 rounded-lg border border-slate-200 bg-white p-2"
                />
                <div className="text-xs space-y-2">
                  <p className="text-slate-600">Qo&apos;lda kiritish kaliti (Secret):</p>
                  <code className="block rounded bg-white px-3 py-2 font-mono text-xs border border-slate-200 break-all">
                    {enrolling.secret}
                  </code>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    2. 6 xonali kodni kiriting
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tracking-widest"
                    placeholder="123456"
                  />
                </div>
                <Button type="submit" variant="primary" size="sm">
                  Tasdiqlash
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setEnrolling(null)}>
                  Bekor qilish
                </Button>
              </div>
            </form>
          ) : null}
        </Card>
      ) : null}

      {/* Immutable Audit Log */}
      <Card>
        <h2 className="text-base font-bold text-slate-900">
          Administrator amallari audit jurnali (<code>admin_audit_log</code>)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Faqat qo&apos;shish (append-only) rejimida saqlanadi — kirishlar, kod o&apos;zgarishlari,
          metodika tahrirlari va hisobotlar qayd etiladi.
        </p>

        {logs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Hozircha audit yozuvlari mavjud emas.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Vaqt</th>
                  <th className="px-3 py-2">Amal</th>
                  <th className="px-3 py-2">Obyekt</th>
                  <th className="pl-3 py-2">Tafsilotlar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-slate-500">
                      {new Date(row.created_at).toLocaleString('uz-UZ')}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-blue-800">{row.action}</td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {row.entity_type} {row.entity_id ? `#${row.entity_id}` : ''}
                    </td>
                    <td className="pl-3 py-2.5 font-mono text-[11px] text-slate-600 max-w-md truncate">
                      {row.diff_after ? JSON.stringify(row.diff_after) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
