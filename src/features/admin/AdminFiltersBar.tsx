import { Filter, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  EMPTY_ADMIN_FILTERS,
  type AdminFilters,
} from '@/features/admin/adminApi';
import {
  AGE_GROUPS,
  SEX_OPTIONS,
  UZBEKISTAN_REGIONS,
  type AgeGroupCode,
  type RegionCode,
  type SexValue,
} from '@shared/constants/regions';
import type { SttiLevel } from '@shared/constants/domains';
import type { QuestionWithOptions } from '@/lib/database.types';

interface AdminFiltersBarProps {
  filters: AdminFilters;
  questions: QuestionWithOptions[];
  onChange: (next: AdminFilters) => void;
  totalMatched: number;
}

export function AdminFiltersBar({
  filters,
  questions,
  onChange,
  totalMatched,
}: AdminFiltersBarProps) {
  const selectedQuestion = questions.find((q) => q.variable_name === filters.questionVar) ?? null;

  function patch<K extends keyof AdminFilters>(key: K, value: AdminFilters[K]) {
    const next = { ...filters, [key]: value };
    if (key === 'questionVar') {
      next.answerCode = '';
    }
    onChange(next);
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Filter className="h-4 w-4 text-blue-600" aria-hidden="true" />
          Ko&apos;p mezonli filtrlar
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
            {totalMatched} ta sessiya
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange({ ...EMPTY_ADMIN_FILTERS })}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Tozalash
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Hudud (14)</label>
          <select
            value={filters.regionCode}
            onChange={(e) => patch('regionCode', e.target.value as RegionCode | '')}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Barcha hududlar</option>
            {UZBEKISTAN_REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.nameUz}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600">Tuman / shahar</label>
          <input
            type="text"
            value={filters.district}
            onChange={(e) => patch('district', e.target.value)}
            placeholder="Masalan, Chilonzor..."
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600">Yosh guruhi</label>
          <select
            value={filters.ageGroup}
            onChange={(e) => patch('ageGroup', e.target.value as AgeGroupCode | '')}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Barcha yoshlar</option>
            {AGE_GROUPS.map((g) => (
              <option key={g.code} value={g.code}>
                {g.labelUz}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600">Jins</label>
          <select
            value={filters.sex}
            onChange={(e) => patch('sex', e.target.value as SexValue | '')}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Barchasi</option>
            {SEX_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.labelUz}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600">Sana (dan)</label>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => patch('dateFrom', e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600">Sana (gacha)</label>
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => patch('dateTo', e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600">Natija darajasi</label>
          <select
            value={filters.level}
            onChange={(e) => patch('level', e.target.value as SttiLevel | '')}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Barcha darajalar</option>
            <option value="high">Yuqori (80–100)</option>
            <option value="medium">O&apos;rta (50–79)</option>
            <option value="needs_attention">E&apos;tibor talab (0–49)</option>
            <option value="incomplete">To&apos;liq emas</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Min yosh</label>
            <input
              type="number"
              min={15}
              max={100}
              value={filters.minAge}
              onChange={(e) => patch('minAge', e.target.value)}
              placeholder="15"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Max yosh</label>
            <input
              type="number"
              min={15}
              max={100}
              value={filters.maxAge}
              onChange={(e) => patch('maxAge', e.target.value)}
              placeholder="100"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>
        </div>

        {/* Specific question & answer filter */}
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-600">
            Muayyan savol bo&apos;yicha filtr
          </label>
          <select
            value={filters.questionVar}
            onChange={(e) => patch('questionVar', e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Savol tanlanmagan</option>
            {questions.map((q) => (
              <option key={q.id} value={q.variable_name}>
                Q{q.question_number}: {q.text_uz.slice(0, 75)}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-600">Javob varianti</label>
          <select
            disabled={!selectedQuestion}
            value={filters.answerCode}
            onChange={(e) => patch('answerCode', e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
          >
            <option value="">Barcha javoblar</option>
            {selectedQuestion?.answer_options.map((o) => (
              <option key={o.id} value={String(o.option_code)}>
                [{o.option_code}] {o.label_uz}
              </option>
            ))}
            {selectedQuestion ? <option value="98">[98] O&apos;tkazib yuborilgan</option> : null}
          </select>
        </div>
      </div>
    </Card>
  );
}
