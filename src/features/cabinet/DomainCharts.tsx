import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '@/components/ui/Card';
import { LIFESTYLE_DOMAINS, type DomainKey } from '@shared/constants/domains';
import type { DiagnosticResultRow } from '@/lib/database.types';

interface DomainChartsProps {
  result: DiagnosticResultRow;
}

function getBarColor(pct: number): string {
  if (pct >= 80) return '#16A34A';
  if (pct >= 50) return '#0284C7';
  return '#D97706';
}

export function DomainCharts({ result }: DomainChartsProps) {
  const chartData = LIFESTYLE_DOMAINS.map((d) => {
    const pct = result.domain_percentages[d.key as DomainKey];
    const score = result.domain_scores[d.key as DomainKey];
    return {
      key: d.key,
      name: d.shortNameUz,
      fullName: d.nameUz,
      percentage: pct !== null && pct !== undefined ? Number(pct) : 0,
      hasData: pct !== null && pct !== undefined,
      score: score !== null && score !== undefined ? Number(score) : 0,
      maxScore: d.maxScore,
    };
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Radar chart by domain */}
      <Card>
        <h3 className="text-base font-bold text-slate-900">
          Yo&apos;nalishlar muvozanati (Radar diagramma)
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Har bir yo&apos;nalish 0% dan 100% gacha normallashtirilgan holda ko&apos;rsatilgan
        </p>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={chartData} outerRadius="74%">
              <PolarGrid stroke="#e2e8f0" />
              <PolarAngleAxis
                dataKey="name"
                tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
              />
              <PolarRadiusAxis
                angle={30}
                domain={[0, 100]}
                tick={{ fill: '#64748b', fontSize: 10 }}
              />
              <Radar
                name="Foiz (%)"
                dataKey="percentage"
                stroke="#16A34A"
                fill="#16A34A"
                fillOpacity={0.28}
                strokeWidth={2}
              />
              <Tooltip
                formatter={(val: number, _name, props) => {
                  const payload = props?.payload as (typeof chartData)[number] | undefined;
                  if (payload && !payload.hasData) return ["Ma'lumot yo'q", payload.fullName];
                  return [`${val}% (${payload?.score ?? 0} / ${payload?.maxScore ?? 0} ball)`, 'Natija'];
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Bar chart by domain */}
      <Card>
        <h3 className="text-base font-bold text-slate-900">
          Yo&apos;nalishlar bo&apos;yicha taqqoslash (Ustunli diagramma)
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Yashil: 80%+ (Yuqori) · Ko&apos;k: 50–79% (O&apos;rta) · Sariq: 0–49% (E&apos;tibor talab)
        </p>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20, top: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                type="category"
                dataKey="name"
                width={112}
                tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
              />
              <Tooltip
                formatter={(val: number, _name, props) => {
                  const payload = props?.payload as (typeof chartData)[number] | undefined;
                  if (payload && !payload.hasData) return ["Javob berilmagan", payload.fullName];
                  return [`${val}% (${payload?.score ?? 0} / ${payload?.maxScore ?? 0} ball)`, payload?.fullName ?? ''];
                }}
              />
              <Bar dataKey="percentage" radius={[0, 8, 8, 0]} barSize={22}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.key}
                    fill={entry.hasData ? getBarColor(entry.percentage) : '#cbd5e1'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
