import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { z } from 'zod';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  SEX_OPTIONS,
  UZBEKISTAN_REGIONS,
  type RegionCode,
  type SexValue,
} from '@shared/constants/regions';
import type { MinorConsentConfig } from '@/lib/database.types';

export interface DemographicsFormValues {
  age: number;
  sex: SexValue;
  regionCode: RegionCode;
  district: string;
  researchConsent: true;
}

interface DemographicsStepProps {
  minorConsentConfig: MinorConsentConfig;
  initialValues?: Partial<DemographicsFormValues>;
  submitting: boolean;
  errorMessage: string | null;
  onSubmit: (values: DemographicsFormValues) => void;
}

export function DemographicsStep({
  minorConsentConfig,
  initialValues,
  submitting,
  errorMessage,
  onSubmit,
}: DemographicsStepProps) {
  const [ageRaw, setAgeRaw] = useState(initialValues?.age ? String(initialValues.age) : '');
  const [sex, setSex] = useState<SexValue | ''>(initialValues?.sex ?? '');
  const [regionCode, setRegionCode] = useState<RegionCode | ''>(initialValues?.regionCode ?? '');
  const [district, setDistrict] = useState(initialValues?.district ?? '');
  const [researchConsent, setResearchConsent] = useState<boolean>(
    Boolean(initialValues?.researchConsent),
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const minAge = minorConsentConfig.minAge ?? 15;
  const adultAge = minorConsentConfig.adultAge ?? 18;
  const parsedAgeNum = Number(ageRaw);
  const willRequireGuardian =
    minorConsentConfig.required &&
    Number.isInteger(parsedAgeNum) &&
    parsedAgeNum >= minAge &&
    parsedAgeNum < adultAge;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setValidationError(null);

    const schema = z.object({
      age: z
        .number({ invalid_type_error: "Yoshingizni to'g'ri raqamda kiriting" })
        .int('Yosh butun son bo‘lishi kerak')
        .min(minAge, `Ushbu so'rovnoma ${minAge} yosh va undan kattalar uchun mo'ljallangan`)
        .max(100, "Yosh 100 dan oshmasligi kerak"),
      sex: z.enum(['male', 'female', 'prefer_not_to_say'], {
        errorMap: () => ({ message: 'Iltimos, jinsingizni tanlang' }),
      }),
      regionCode: z.enum(
        ['QR', 'AN', 'BU', 'FA', 'JI', 'XO', 'NA', 'NV', 'QA', 'SA', 'SI', 'SU', 'TO', 'TS'],
        { errorMap: () => ({ message: 'Iltimos, hududingizni tanlang' }) },
      ),
      district: z.string().trim().max(100, 'Tuman nomi 100 belgidan oshmasligi kerak'),
      researchConsent: z.literal(true, {
        errorMap: () => ({
          message: "Davom etish uchun ilmiy-statistik tadqiqot roziligini tasdiqlashingiz kerak",
        }),
      }),
    });

    const parsed = schema.safeParse({
      age: ageRaw.trim() === '' ? Number.NaN : Number(ageRaw),
      sex: sex || undefined,
      regionCode: regionCode || undefined,
      district,
      researchConsent: researchConsent || undefined,
    });

    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Ma'lumotlarni tekshiring");
      return;
    }

    onSubmit(parsed.data);
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="green">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          100% anonim · Ism va telefon so&apos;ralmaydi
        </Badge>
        <span className="text-xs font-semibold text-slate-500">1-bosqich · Demografiya</span>
      </div>

      <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900">
        Testni boshlashdan oldingi qisqa ma&apos;lumotlar
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Ushbu ma&apos;lumotlar uyqu me&apos;yorini yoshingizga moslashtirish, shaxsiy 7/30 kunlik
        rejani xavfsiz tuzish hamda O&apos;zbekiston hududlari bo&apos;yicha anonim ilmiy tahlil
        uchun kerak.
      </p>

      {validationError ? (
        <Alert tone="error" className="mt-5">
          {validationError}
        </Alert>
      ) : null}

      {errorMessage ? (
        <Alert tone="error" className="mt-5">
          {errorMessage}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
        {/* Age */}
        <div>
          <label htmlFor="demo-age" className="block text-sm font-semibold text-slate-800">
            Yoshingiz <span className="text-red-600">*</span>
          </label>
          <input
            id="demo-age"
            type="number"
            inputMode="numeric"
            min={minAge}
            max={100}
            value={ageRaw}
            onChange={(e) => setAgeRaw(e.target.value)}
            placeholder={`Masalan, 24 (${minAge}–100)`}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-2xs focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            required
          />
          {willRequireGuardian ? (
            <p className="mt-1.5 text-xs font-medium text-blue-700">
              {adultAge} yoshdan kichik ishtirokchilar uchun keyingi qadamda ota-ona yoki qonuniy
              vakil roziligi tasdiqlanadi.
            </p>
          ) : null}
        </div>

        {/* Sex */}
        <fieldset>
          <legend className="block text-sm font-semibold text-slate-800">
            Jinsingiz <span className="text-red-600">*</span>
          </legend>
          <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
            {SEX_OPTIONS.map((opt) => {
              const selected = sex === opt.value;
              return (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-center justify-center rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${
                    selected
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="sex"
                    value={opt.value}
                    checked={selected}
                    onChange={() => setSex(opt.value)}
                    className="sr-only"
                  />
                  <span>{opt.labelUz}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Region (14) */}
        <div>
          <label htmlFor="demo-region" className="block text-sm font-semibold text-slate-800">
            Hududingiz (O&apos;zbekistonning 14 ta hududi) <span className="text-red-600">*</span>
          </label>
          <select
            id="demo-region"
            value={regionCode}
            onChange={(e) => setRegionCode(e.target.value as RegionCode | '')}
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-2xs focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            required
          >
            <option value="">Hududni tanlang...</option>
            {UZBEKISTAN_REGIONS.map((region) => (
              <option key={region.code} value={region.code}>
                {region.nameUz}
              </option>
            ))}
          </select>
        </div>

        {/* District (optional) */}
        <div>
          <label htmlFor="demo-district" className="block text-sm font-semibold text-slate-800">
            Tuman yoki shahar <span className="font-normal text-slate-500">(ixtiyoriy)</span>
          </label>
          <input
            id="demo-district"
            type="text"
            maxLength={100}
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            placeholder="Masalan, Chilonzor tumani"
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-2xs focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        {/* Research Consent */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={researchConsent}
              onChange={(e) => setResearchConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <span className="text-xs leading-relaxed text-slate-700 sm:text-sm">
              Men{' '}
              <Link to="/privacy" target="_blank" className="font-semibold text-blue-700 underline">
                Maxfiylik siyosati
              </Link>{' '}
              va{' '}
              <Link to="/consent" target="_blank" className="font-semibold text-blue-700 underline">
                Ilmiy tadqiqot roziligi
              </Link>{' '}
              shartlari bilan tanishdim hamda javoblarim anonim holda ilmiy-statistik tahlil uchun
              qayta ishlanishiga roziman. <span className="text-red-600">*</span>
            </span>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" variant="primary" size="lg" disabled={submitting} className="w-full sm:w-auto">
            {submitting
              ? 'Tayyorlanmoqda...'
              : willRequireGuardian
                ? "Ota-ona/vakil roziligiga o'tish"
                : 'Test savollariga o‘tish'}
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </form>
    </Card>
  );
}
