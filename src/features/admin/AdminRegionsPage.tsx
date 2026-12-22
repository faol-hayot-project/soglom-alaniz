import { useEffect, useMemo, useState } from 'react';
import { Award, MapPin, TrendingDown } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import {
  fetchAdminAnalyticsDataset,
  type AdminDatasetRow,
} from '@/features/admin/adminApi';
import { UzbekistanMap, type RegionMapDatum } from '@/features/admin/UzbekistanMap';
import {
  AGE_GROUPS,
  SEX_OPTIONS,
  UZBEKISTAN_REGIONS,
  type RegionCode,
} from '@shared/constants/regions';
import { LIFESTYLE_DOMAINS } from '@shared/constants/domains';

type MetricMode = 'stti' | 'activity' | 'nutrition' | 'sport';

const METRIC_LABELS: Record<MetricMode, string> = {
  stti: "O'rtacha STTI (0–100)",
  activity: 'Jismoniy faollik (%)',
  nutrition: 'Ovqatlanish madaniyati (%)',
  sport: 'Muntazam sport ulushi (%)',
};

function mean(arr: number[]): number | null {
  if (arr.length === 0) return null;
  return Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100;
}

export function AdminRegionsPage() {
  const [rows, setRows] = useState<AdminDatasetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metricMode, setMetricMode] = useState<MetricMode>('stti');
  const [selectedRegion, setSelectedRegion] = useState<RegionCode | null>('TS');

  useEffect(() => {
    fetchAdminAnalyticsDataset()
      .then((data) => setRows(data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Xatolik'))
      .finally(() => setLoading(false));
  }, []);

  const regionalStats = useMemo(() => {
    const nationalStti = mean(rows.map((r) => r.stti_score).filter((x): x is number => x !== null));
    const nationalActivity = mean(
      rows.map((r) => r.pct_physical_activity).filter((x): x is number => x !== null),
    );

    const perRegion = UZBEKISTAN_REGIONS.map((reg) => {
      const sub = rows.filter((r) => r.region_code === reg.code);
      const count = sub.length;
      const avgStti = mean(sub.map((r) => r.stti_score).filter((x): x is number => x !== null));
      const avgActivity = mean(
        sub.map((r) => r.pct_physical_activity).filter((x): x is number => x !== null),
      );
      const avgNutrition = mean(
        sub.map((r) => r.pct_nutrition).filter((x): x is number => x !== null),
      );
      const avgSleep = mean(sub.map((r) => r.pct_sleep).filter((x): x is number => x !== null));
      const avgHarmful = mean(
        sub.map((r) => r.pct_harmful_habits).filter((x): x is number => x !== null),
      );
      const avgMental = mean(
        sub.map((r) => r.pct_mental_wellbeing).filter((x): x is number => x !== null),
      );
      const avgMotivation = mean(
        sub.map((r) => r.pct_motivation).filter((x): x is number => x !== null),
      );

      // Sport participation: Q5 (q05_sport_participation) score >= 4 (weekly 1-2x or 3+x)
      const q5Answered = sub.filter(
        (r) => r.answers?.q05_sport_participation && r.answers.q05_sport_participation.score !== null,
      );
      const sportActiveCount = q5Answered.filter(
        (r) => (r.answers.q05_sport_participation.score ?? 0) >= 4,
      ).length;
      const sportPct =
        q5Answered.length > 0 ? Math.round((sportActiveCount / q5Answered.length) * 1000) / 10 : null;

      const ageDist = AGE_GROUPS.map((g) => ({
        code: g.code,
        count: sub.filter((r) => r.age_group === g.code).length,
      }));

      const sexDist = SEX_OPTIONS.map((s) => {
        const c = sub.filter((r) => r.sex === s.value).length;
        return {
          value: s.value,
          labelUz: s.labelUz,
          count: c,
          pct: count > 0 ? Math.round((c / count) * 100) : 0,
        };
      });

      const domainAverages = [
        { key: 'physical_activity', label: 'Jismoniy faollik', val: avgActivity },
        { key: 'nutrition', label: 'Ovqatlanish', val: avgNutrition },
        { key: 'sleep', label: 'Uyqu', val: avgSleep },
        { key: 'harmful_habits', label: 'Zararli odatlar', val: avgHarmful },
        { key: 'mental_wellbeing', label: 'Ruhiy holat', val: avgMental },
        { key: 'motivation', label: 'Motivatsiya', val: avgMotivation },
      ];

      const weakestDomain =
        domainAverages
          .filter((d) => d.val !== null)
          .sort((a, b) => (a.val ?? 101) - (b.val ?? 101))[0] ?? null;

      const metricValue =
        metricMode === 'stti'
          ? avgStti
          : metricMode === 'activity'
            ? avgActivity
            : metricMode === 'nutrition'
              ? avgNutrition
              : sportPct;

      return {
        ...reg,
        count,
        avgStti,
        avgActivity,
        avgNutrition,
        sportPct,
        metricValue,
        sttiDelta:
          avgStti !== null && nationalStti !== null
            ? Math.round((avgStti - nationalStti) * 100) / 100
            : null,
        ageDist,
        sexDist,
        domainAverages,
        weakestDomain,
      };
    });

    const withData = perRegion.filter((r) => r.count > 0 && r.avgActivity !== null);
    const highestActivity = [...withData].sort((a, b) => (b.avgActivity ?? 0) - (a.avgActivity ?? 0))[0] ?? null;
    const lowestActivity = [...withData].sort((a, b) => (a.avgActivity ?? 0) - (b.avgActivity ?? 0))[0] ?? null;
    const highestNutrition =
      [...perRegion.filter((r) => r.avgNutrition !== null)].sort(
        (a, b) => (b.avgNutrition ?? 0) - (a.avgNutrition ?? 0),
      )[0] ?? null;
    const highestSport =
      [...perRegion.filter((r) => r.sportPct !== null)].sort(
        (a, b) => (b.sportPct ?? 0) - (a.sportPct ?? 0),
      )[0] ?? null;

    const mapByCode = new Map<RegionCode, RegionMapDatum>();
    for (const r of perRegion) {
      mapByCode.set(r.code, {
        code: r.code,
        nameUz: r.nameUz,
        count: r.count,
        metricValue: r.metricValue,
        avgStti: r.avgStti,
        avgActivity: r.avgActivity,
      });
    }

    return {
      nationalStti,
      nationalActivity,
      perRegion,
      mapByCode,
      highestActivity,
      lowestActivity,
      highestNutrition,
      highestSport,
    };
  }, [rows, metricMode]);

  const activeRegionDetail =
    regionalStats.perRegion.find((r) => r.code === selectedRegion) ?? regionalStats.perRegion[0];

  if (loading) {
    return (
      <Card className="py-16 text-center">
        <Spinner label="14 ta hudud tahlili va xarita yuklanmoqda..." />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Hududiy tahlil va O&apos;zbekiston interaktiv xaritasi (14 hudud)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Faqat administratorlar uchun. Istalgan hududni xaritadan bosing — batafsil kesim ochiladi.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(METRIC_LABELS) as MetricMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setMetricMode(mode)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                metricMode === mode
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {METRIC_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {/* Top regional highlight cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-emerald-200/80">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <Award className="h-4 w-4" aria-hidden="true" />
            Eng yuqori jismoniy faollik
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {regionalStats.highestActivity?.shortNameUz ?? "Ma'lumot yo'q"}
          </p>
          <p className="text-xs text-slate-500">
            {regionalStats.highestActivity
              ? `${regionalStats.highestActivity.avgActivity}% (n=${regionalStats.highestActivity.count})`
              : 'Respondentlar kutilmoqda'}
          </p>
        </Card>

        <Card className="border-amber-200/80">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
            <TrendingDown className="h-4 w-4" aria-hidden="true" />
            Targ&apos;ibot eng zarur hudud (faollik)
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {regionalStats.lowestActivity?.shortNameUz ?? "Ma'lumot yo'q"}
          </p>
          <p className="text-xs text-slate-500">
            {regionalStats.lowestActivity
              ? `${regionalStats.lowestActivity.avgActivity}% (n=${regionalStats.lowestActivity.count})`
              : 'Respondentlar kutilmoqda'}
          </p>
        </Card>

        <Card>
          <div className="text-xs font-semibold text-blue-700">Eng yuqori ovqatlanish madaniyati</div>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {regionalStats.highestNutrition?.shortNameUz ?? "Ma'lumot yo'q"}
          </p>
          <p className="text-xs text-slate-500">
            {regionalStats.highestNutrition ? `${regionalStats.highestNutrition.avgNutrition}%` : '—'}
          </p>
        </Card>

        <Card>
          <div className="text-xs font-semibold text-emerald-700">Eng yuqori sport ishtiroki (Q5)</div>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {regionalStats.highestSport?.shortNameUz ?? "Ma'lumot yo'q"}
          </p>
          <p className="text-xs text-slate-500">
            {regionalStats.highestSport ? `${regionalStats.highestSport.sportPct}%` : '—'}
          </p>
        </Card>
      </div>

      {/* Interactive Map + Clicked Region Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <UzbekistanMap
            dataByRegion={regionalStats.mapByCode}
            selectedRegion={selectedRegion}
            metricLabel={METRIC_LABELS[metricMode]}
            onSelectRegion={(code) => setSelectedRegion(code)}
          />
        </Card>

        <Card className="lg:col-span-5">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Tanlangan hudud tafsilotlari
              </div>
              <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                {activeRegionDetail.nameUz}
              </h2>
            </div>
            <Badge tone={activeRegionDetail.count > 0 ? 'green' : 'slate'}>
              n = {activeRegionDetail.count}
            </Badge>
          </div>

          {activeRegionDetail.count === 0 ? (
            <p className="mt-6 text-sm text-slate-500">
              Ushbu hududdan hali yakunlangan test sessiyasi qayd etilmagan.
            </p>
          ) : (
            <div className="mt-4 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-50/70 p-3">
                  <div className="text-xs text-emerald-900">O&apos;rtacha STTI</div>
                  <div className="mt-0.5 text-2xl font-black text-emerald-800">
                    {activeRegionDetail.avgStti ?? '—'}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Respublika ({regionalStats.nationalStti ?? '—'}) ga nisbatan:{' '}
                    <strong>
                      {activeRegionDetail.sttiDelta !== null
                        ? `${activeRegionDetail.sttiDelta >= 0 ? '+' : ''}${activeRegionDetail.sttiDelta}`
                        : '—'}
                    </strong>
                  </div>
                </div>

                <div className="rounded-xl bg-blue-50/70 p-3">
                  <div className="text-xs text-blue-900">Faollik · Sport (Q5)</div>
                  <div className="mt-0.5 text-2xl font-black text-blue-800">
                    {activeRegionDetail.avgActivity ?? '—'}%
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Muntazam sport: <strong>{activeRegionDetail.sportPct ?? '—'}%</strong>
                  </div>
                </div>
              </div>

              {/* Sex ratio */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Jins nisbati
                </p>
                <div className="mt-1.5 grid grid-cols-3 gap-2 text-center text-xs">
                  {activeRegionDetail.sexDist.map((s) => (
                    <div key={s.value} className="rounded-lg bg-slate-50 p-2">
                      <div className="font-bold text-slate-900">{s.pct}%</div>
                      <div className="text-[11px] text-slate-500">
                        {s.labelUz} ({s.count})
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Age distribution */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Yosh taqsimoti
                </p>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-xs">
                  {activeRegionDetail.ageDist.map((a) => (
                    <div key={a.code} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <span className="text-slate-600">{a.code}</span>
                      <span className="font-bold text-slate-900">{a.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Domain scores */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  6 yo&apos;nalish natijalari
                </p>
                <div className="mt-1.5 space-y-1.5">
                  {activeRegionDetail.domainAverages.map((d) => (
                    <div key={d.key} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700">{d.label}</span>
                      <span className="font-bold text-slate-900">
                        {d.val !== null ? `${d.val}%` : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {activeRegionDetail.weakestDomain ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <strong>Targ&apos;ibot ustuvorligi:</strong> Ushbu hududda eng past o&apos;rtacha
                  yo&apos;nalish — <strong>{activeRegionDetail.weakestDomain.label}</strong> (
                  {activeRegionDetail.weakestDomain.val}%).
                </div>
              ) : null}
            </div>
          )}
        </Card>
      </div>

      {/* Full 14-Region Comparative Table */}
      <Card>
        <h2 className="text-base font-bold text-slate-900">
          O&apos;zbekistonning barcha 14 ta hududi bo&apos;yicha qiyosiy jadval
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-semibold">Hudud</th>
                <th className="px-3 py-2.5 font-semibold text-right">Respondent (n)</th>
                <th className="px-3 py-2.5 font-semibold text-right">O&apos;rtacha STTI</th>
                <th className="px-3 py-2.5 font-semibold text-right">Faollik %</th>
                <th className="px-3 py-2.5 font-semibold text-right">Sport (Q5) %</th>
                <th className="px-3 py-2.5 font-semibold text-right">Ovqatlanish %</th>
                <th className="pl-3 py-2.5 font-semibold">Ustuvor targ&apos;ibot yo&apos;nalishi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {regionalStats.perRegion.map((r) => (
                <tr
                  key={r.code}
                  onClick={() => setSelectedRegion(r.code)}
                  className={`cursor-pointer transition-colors hover:bg-blue-50/60 ${
                    selectedRegion === r.code ? 'bg-blue-50/80 font-semibold' : ''
                  }`}
                >
                  <td className="py-2.5 pr-3 text-slate-900">
                    {r.nameUz} <span className="text-slate-400">({r.code})</span>
                  </td>
                  <td className="px-3 py-2.5 text-right">{r.count}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700">
                    {r.avgStti ?? '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {r.avgActivity !== null ? `${r.avgActivity}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {r.sportPct !== null ? `${r.sportPct}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {r.avgNutrition !== null ? `${r.avgNutrition}%` : '—'}
                  </td>
                  <td className="pl-3 py-2.5 text-amber-900">
                    {r.weakestDomain
                      ? `${r.weakestDomain.label} (${r.weakestDomain.val}%)`
                      : LIFESTYLE_DOMAINS[0].shortNameUz && '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
