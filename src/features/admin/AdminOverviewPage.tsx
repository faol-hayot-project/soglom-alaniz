import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CheckCircle2, RefreshCw, TrendingUp, Users } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { AdminFiltersBar } from '@/features/admin/AdminFiltersBar';
import {
  EMPTY_ADMIN_FILTERS,
  fetchAdminAnalyticsDataset,
  type AdminDatasetRow,
  type AdminFilters,
} from '@/features/admin/adminApi';
import { fetchActiveMethodology } from '@/features/test/testApi';
import type { QuestionWithOptions } from '@/lib/database.types';
import { AGE_GROUPS, SEX_OPTIONS, UZBEKISTAN_REGIONS } from '@shared/constants/regions';
import { OBSERVATIONAL_CAVEAT_UZ } from '@shared/constants/domains';

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
}

const PIE_COLORS: Record<string, string> = {
  high: '#16A34A',
  medium: '#0284C7',
  needs_attention: '#D97706',
  incomplete: '#94A3B8',
};

const LEVEL_NAMES: Record<string, string> = {
  high: 'Yuqori (80–100)',
  medium: "O'rta (50–79)",
  needs_attention: "E'tibor talab (0–49)",
  incomplete: "To'liq emas",
};

export function AdminOverviewPage() {
  const [filters, setFilters] = useState<AdminFilters>(EMPTY_ADMIN_FILTERS);
  const [rows, setRows] = useState<AdminDatasetRow[]>([]);
  const [questions, setQuestions] = useState<QuestionWithOptions[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchActiveMethodology()
      .then((m) => setQuestions(m.questions))
      .catch(() => setQuestions([]));
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminAnalyticsDataset(filters);
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ma'lumotlarni yuklashda xatolik");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const uniqueUsers = new Set(rows.map((r) => r.anonymous_code)).size;
    const sttiVals = rows.map((r) => r.stti_score).filter((x): x is number => x !== null);
    const paVals = rows.map((r) => r.pct_physical_activity).filter((x): x is number => x !== null);
    const highCount = rows.filter((r) => r.level === 'high').length;

    const levelCounts = ['high', 'medium', 'needs_attention', 'incomplete'].map((lvl) => ({
      key: lvl,
      name: LEVEL_NAMES[lvl],
      value: rows.filter((r) => r.level === lvl).length,
      color: PIE_COLORS[lvl],
    }));

    // 6 Age Groups comparison
    const byAgeGroup = AGE_GROUPS.map((g) => {
      const sub = rows.filter((r) => r.age_group === g.code);
      return {
        name: g.code,
        count: sub.length,
        stti: avg(sub.map((r) => r.stti_score).filter((x): x is number => x !== null)) ?? 0,
        activity:
          avg(sub.map((r) => r.pct_physical_activity).filter((x): x is number => x !== null)) ?? 0,
      };
    });

    // Sex comparison
    const bySex = SEX_OPTIONS.map((s) => {
      const sub = rows.filter((r) => r.sex === s.value);
      return {
        name: s.labelUz,
        count: sub.length,
        stti: avg(sub.map((r) => r.stti_score).filter((x): x is number => x !== null)) ?? 0,
        activity:
          avg(sub.map((r) => r.pct_physical_activity).filter((x): x is number => x !== null)) ?? 0,
        nutrition:
          avg(sub.map((r) => r.pct_nutrition).filter((x): x is number => x !== null)) ?? 0,
      };
    });

    // Index distribution histogram
    const bins = [
      { range: '0–29', min: 0, max: 30 },
      { range: '30–49', min: 30, max: 50 },
      { range: '50–64', min: 50, max: 65 },
      { range: '65–79', min: 65, max: 80 },
      { range: '80–89', min: 80, max: 90 },
      { range: '90–100', min: 90, max: 100.01 },
    ];
    const histogram = bins.map((b) => ({
      range: b.range,
      count: sttiVals.filter((v) => v >= b.min && v < b.max).length,
    }));

    // Trend over time (by date YYYY-MM-DD)
    const byDateMap = new Map<string, number[]>();
    for (const r of rows) {
      const day = r.completed_at.slice(0, 10);
      const list = byDateMap.get(day) ?? [];
      if (r.stti_score !== null) list.push(r.stti_score);
      byDateMap.set(day, list);
    }
    const trend = [...byDateMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, vals]) => ({
        date,
        count: vals.length,
        avgStti: avg(vals) ?? 0,
      }));

    // Regional comparison (all 14)
    const byRegion = UZBEKISTAN_REGIONS.map((reg) => {
      const sub = rows.filter((r) => r.region_code === reg.code);
      return {
        code: reg.code,
        name: reg.shortNameUz,
        count: sub.length,
        stti: avg(sub.map((r) => r.stti_score).filter((x): x is number => x !== null)) ?? 0,
      };
    }).sort((a, b) => b.stti - a.stti);

    return {
      uniqueUsers,
      completedCount: rows.length,
      avgStti: avg(sttiVals),
      avgActivity: avg(paVals),
      highShare: rows.length > 0 ? Math.round((highCount / rows.length) * 100) : 0,
      levelCounts,
      byAgeGroup,
      bySex,
      histogram,
      trend,
      byRegion,
    };
  }, [rows]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Umumiy tahlil paneli</h1>
          <p className="mt-1 text-sm text-slate-600">
            Real ma&apos;lumotlar bazasidan olingan anonimlashtirilgan sog&apos;lomlik ko&apos;rsatkichlari
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Yangilash
        </Button>
      </div>

      <AdminFiltersBar
        filters={filters}
        questions={questions}
        onChange={setFilters}
        totalMatched={rows.length}
      />

      {error ? <Alert tone="error">{error}</Alert> : null}

      {loading ? (
        <Card className="py-16 text-center">
          <Spinner label="Tahlil ma'lumotlari yuklanmoqda..." />
        </Card>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Jami respondentlar</span>
                <Users className="h-4 w-4 text-blue-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-black text-slate-900">{metrics.uniqueUsers}</p>
              <p className="mt-1 text-xs text-slate-500">
                Yakunlangan testlar: {metrics.completedCount}
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">O&apos;rtacha STTI</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-black text-emerald-700">
                {metrics.avgStti !== null ? metrics.avgStti : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">100 ballik shkala bo&apos;yicha</p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Jismoniy faollik</span>
                <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-black text-blue-700">
                {metrics.avgActivity !== null ? `${metrics.avgActivity}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">1-yo&apos;nalish o&apos;rtacha ko&apos;rsatkichi</p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Yuqori daraja ulushi</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-black text-slate-900">{metrics.highShare}%</p>
              <p className="mt-1 text-xs text-slate-500">80–100 ball olganlar ulushi</p>
            </Card>
          </div>

          {rows.length === 0 ? (
            <Alert tone="info" title="Tanlangan filtr bo'yicha yakunlangan testlar yo'q">
              Hozircha ushbu filtr mezonlariga mos yakunlangan test sessiyasi mavjud emas. Soxta
              ma&apos;lumotlar ko&apos;rsatilmaydi — real respondentlar test topshirishi bilan grafiklar
              avtomatik yangilanadi.
            </Alert>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Level Pie Chart */}
              <Card>
                <h2 className="text-base font-bold text-slate-900">Natija darajalari taqsimoti</h2>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={metrics.levelCounts.filter((x) => x.value > 0)}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={95}
                        label={({ name, percent }) => `${name}: ${Math.round(percent * 100)}%`}
                      >
                        {metrics.levelCounts
                          .filter((x) => x.value > 0)
                          .map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              {/* STTI Index Distribution Histogram */}
              <Card>
                <h2 className="text-base font-bold text-slate-900">STTI indeks taqsimoti (Gistogramma)</h2>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.histogram}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Respondentlar" fill="#0284C7" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              {/* 6 Age Groups Comparison */}
              <Card>
                <h2 className="text-base font-bold text-slate-900">
                  6 ta yosh guruhi bo&apos;yicha taqqoslash (15–18 .. 60+)
                </h2>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.byAgeGroup}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="stti" name="O'rtacha STTI" fill="#16A34A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="activity" name="Jismoniy faollik %" fill="#0284C7" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              {/* Sex Comparison */}
              <Card>
                <h2 className="text-base font-bold text-slate-900">Jinslar kesimida taqqoslash</h2>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.bySex}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="stti" name="STTI" fill="#16A34A" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="activity" name="Faollik %" fill="#0284C7" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="nutrition" name="Ovqatlanish %" fill="#0D9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              {/* Time trend line chart */}
              <Card>
                <h2 className="text-base font-bold text-slate-900">Vaqt bo&apos;yicha dinamika</h2>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={metrics.trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="avgStti"
                        name="O'rtacha STTI"
                        stroke="#16A34A"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              {/* Regional comparison bar chart */}
              <Card>
                <h2 className="text-base font-bold text-slate-900">
                  14 ta hudud bo&apos;yicha STTI taqqoslash
                </h2>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.byRegion} layout="vertical" margin={{ left: 10, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} />
                      <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="stti" name="O'rtacha STTI" fill="#1D4ED8" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          )}

          <Alert tone="info">{OBSERVATIONAL_CAVEAT_UZ}</Alert>
        </>
      )}
    </div>
  );
}
