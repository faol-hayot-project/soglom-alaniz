import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, ShieldAlert } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { MinorConsentConfig } from '@/lib/database.types';

export type GuardianRole = 'ota' | 'ona' | 'qonuniy_vakil';

interface MinorConsentStepProps {
  age: number;
  config: MinorConsentConfig;
  submitting: boolean;
  errorMessage: string | null;
  onBack: () => void;
  onConfirm: (guardianRole: GuardianRole) => void;
}

const GUARDIAN_ROLES: { value: GuardianRole; labelUz: string }[] = [
  { value: 'ota', labelUz: 'Ota' },
  { value: 'ona', labelUz: 'Ona' },
  { value: 'qonuniy_vakil', labelUz: 'Qonuniy vakil (vasiy / homiy)' },
];

export function MinorConsentStep({
  age,
  config,
  submitting,
  errorMessage,
  onBack,
  onConfirm,
}: MinorConsentStepProps) {
  const [role, setRole] = useState<GuardianRole | ''>('');
  const [confirmed, setConfirmed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!role) {
      setLocalError('Iltimos, rozilik beruvchi qonuniy vakil maqomini tanlang.');
      return;
    }
    if (!confirmed) {
      setLocalError('Davom etish uchun ota-ona yoki qonuniy vakil roziligini tasdiqlang.');
      return;
    }
    onConfirm(role);
  }

  return (
    <Card className="mx-auto max-w-2xl border-blue-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="blue">
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Voyaga yetmagan ishtirokchi ({age} yosh)
        </Badge>
        <span className="text-xs font-semibold text-slate-500">Huquqiy rozilik bosqichi</span>
      </div>

      <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900">
        {config.titleUz}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{config.bodyUz}</p>

      {localError ? (
        <Alert tone="error" className="mt-5">
          {localError}
        </Alert>
      ) : null}

      {errorMessage ? (
        <Alert tone="error" className="mt-5">
          {errorMessage}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        <fieldset>
          <legend className="block text-sm font-semibold text-slate-800">
            Rozilik beruvchi shaxs maqomi <span className="text-red-600">*</span>
          </legend>
          <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
            {GUARDIAN_ROLES.map((item) => {
              const selected = role === item.value;
              return (
                <label
                  key={item.value}
                  className={`flex cursor-pointer items-center justify-center rounded-xl border px-3.5 py-3 text-center text-sm font-medium transition-colors ${
                    selected
                      ? 'border-blue-600 bg-blue-50 text-blue-900 ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="guardianRole"
                    value={item.value}
                    checked={selected}
                    onChange={() => setRole(item.value)}
                    className="sr-only"
                  />
                  <span>{item.labelUz}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-blue-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs leading-relaxed text-slate-800 sm:text-sm">
              Men voyaga yetmagan ishtirokchining ota-onasi yoki qonuniy vakili sifatida ushbu
              anonim sog&apos;lom turmush tarzi so&apos;rovnomasida qatnashishga, ma&apos;lumotlar
              ism-sharifsiz ilmiy tahlil qilinishiga va natija tibbiy tashxis emasligiga rozilik
              bildiraman.
            </span>
          </label>
        </div>

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
          <Button type="button" variant="outline" onClick={onBack} disabled={submitting}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Orqaga
          </Button>
          <Button type="submit" variant="primary" size="lg" disabled={submitting}>
            {submitting ? 'Sessiya ochilmoqda...' : 'Rozilikni tasdiqlash va testni boshlash'}
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </form>
    </Card>
  );
}
