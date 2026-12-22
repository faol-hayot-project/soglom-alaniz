import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileCode2, FileSpreadsheet, FileText, FlaskConical } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import {
  fetchAdminAnalyticsDataset,
  type AdminDatasetRow,
} from '@/features/admin/adminApi';
import { fetchActiveMethodology } from '@/features/test/testApi';
import type { QuestionWithOptions } from '@/lib/database.types';
import {
  LIFESTYLE_DOMAINS,
  OBSERVATIONAL_CAVEAT_UZ,
  type DomainKey,
} from '@shared/constants/domains';
import { AGE_GROUPS, REGION_BY_CODE, UZBEKISTAN_REGIONS } from '@shared/constants/regions';
import {
  compareMultipleGroups,
  compareTwoGroups,
  computeCorrelation,
  computeDescriptiveStats,
  computeReliability,
} from '@shared/statistics/engine';
import {
  buildCodebookCsv,
  buildCsvString,
  buildResearchWorkbookXlsx,
  buildSpssCodebook,
  buildSpssSyntaxScript,
  buildStructuredReportPdf,
} from '@shared/exports/generators';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function getDomainValue(row: AdminDatasetRow, domain: DomainKey): number | null {
  switch (domain) {
    case 'physical_activity':
      return row.pct_physical_activity;
    case 'nutrition':
      return row.pct_nutrition;
    case 'sleep':
      return row.pct_sleep;
    case 'harmful_habits':
      return row.pct_harmful_habits;
    case 'mental_wellbeing':
      return row.pct_mental_wellbeing;
    case 'motivation':
      return row.pct_motivation;
  }
}

export function AdminSciencePage() {
  const [rows, setRows] = useState<AdminDatasetRow[]>([]);
  const [questions, setQuestions] = useState<QuestionWithOptions[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [corrMode, setCorrMode] = useState<'pearson' | 'spearman'>('spearman');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    Promise.all([fetchAdminAnalyticsDataset(), fetchActiveMethodology()])
      .then(([dataset, methodology]) => {
        setRows(dataset);
        setQuestions(methodology.questions);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Yuklashda xato'))
      .finally(() => setLoading(false));
  }, []);

  const analysis = useMemo(() => {
    // 1. Domain descriptive statistics
    const sttiDesc = computeDescriptiveStats(
      rows.map((r) => r.stti_score).filter((x): x is number => x !== null),
    );
    const domainDescs = LIFESTYLE_DOMAINS.map((d) => ({
      domain: d,
      stats: computeDescriptiveStats(
        rows.map((r) => getDomainValue(r, d.key)).filter((x): x is number => x !== null),
      ),
    }));

    // 2. Per-question descriptive stats & top frequency
    const questionDescs = questions.map((q) => {
      const scores: number[] = [];
      const codeCounts = new Map<number, number>();
      let missing = 0;

      for (const r of rows) {
        const cell = r.answers?.[q.variable_name];
        if (!cell || cell.score === null || cell.is_skipped || cell.is_prefer_not) {
          missing++;
        } else {
          scores.push(Number(cell.score));
          codeCounts.set(cell.spss_code, (codeCounts.get(cell.spss_code) ?? 0) + 1);
        }
      }

      let topCode: number | null = null;
      let topCount = 0;
      for (const [code, cnt] of codeCounts.entries()) {
        if (cnt > topCount) {
          topCount = cnt;
          topCode = code;
        }
      }

      return {
        question: q,
        stats: computeDescriptiveStats(scores),
        missing,
        topCode,
        topPct: scores.length > 0 ? Math.round((topCount / scores.length) * 1000) / 10 : null,
      };
    });

    // 3. Domain-to-domain correlation matrix
    const corrMatrix = LIFESTYLE_DOMAINS.map((d1) =>
      LIFESTYLE_DOMAINS.map((d2) => {
        const xs: number[] = [];
        const ys: number[] = [];
        for (const r of rows) {
          const v1 = getDomainValue(r, d1.key);
          const v2 = getDomainValue(r, d2.key);
          if (v1 !== null && v2 !== null) {
            xs.push(v1);
            ys.push(v2);
          }
        }
        return computeCorrelation(xs, ys);
      }),
    );

    // 4. Reliability (Cronbach's alpha & McDonald's omega): overall & per-domain
    const overallItemMatrix = rows.map((r) =>
      questions.map((q) => {
        const c = r.answers?.[q.variable_name];
        return c && c.score !== null ? Number(c.score) : null;
      }),
    );
    const overallReliability = computeReliability(overallItemMatrix);

    const domainReliability = LIFESTYLE_DOMAINS.map((d) => {
      const domainQs = questions.filter((q) => q.domain === d.key);
      const mat = rows.map((r) =>
        domainQs.map((q) => {
          const c = r.answers?.[q.variable_name];
          return c && c.score !== null ? Number(c.score) : null;
        }),
      );
      return { domain: d, reliability: computeReliability(mat) };
    });

    // 5. Six Preset Hypotheses from docs/SPEC.md
    // H1: Age groups vs Physical activity
    const h1 = compareMultipleGroups(
      AGE_GROUPS.map((g) => ({
        label: g.labelUz,
        values: rows
          .filter((r) => r.age_group === g.code && r.pct_physical_activity !== null)
          .map((r) => r.pct_physical_activity!),
      })),
    );

    // H2: Sex differences (Male vs Female) on STTI
    const h2 = compareTwoGroups(
      {
        label: 'Erkak',
        values: rows
          .filter((r) => r.sex === 'male' && r.stti_score !== null)
          .map((r) => r.stti_score!),
      },
      {
        label: 'Ayol',
        values: rows
          .filter((r) => r.sex === 'female' && r.stti_score !== null)
          .map((r) => r.stti_score!),
      },
    );

    // H3: Regional differences across 14 regions on STTI
    const h3 = compareMultipleGroups(
      UZBEKISTAN_REGIONS.map((reg) => ({
        label: reg.shortNameUz,
        values: rows
          .filter((r) => r.region_code === reg.code && r.stti_score !== null)
          .map((r) => r.stti_score!),
      })),
    );

    // H4: Sleep vs Physical Activity correlation
    const h4Pairs = rows.filter(
      (r) => r.pct_sleep !== null && r.pct_physical_activity !== null,
    );
    const h4 = computeCorrelation(
      h4Pairs.map((r) => r.pct_sleep!),
      h4Pairs.map((r) => r.pct_physical_activity!),
    );

    // H5: Nutrition vs Overall STTI correlation
    const h5Pairs = rows.filter((r) => r.pct_nutrition !== null && r.stti_score !== null);
    const h5 = computeCorrelation(
      h5Pairs.map((r) => r.pct_nutrition!),
      h5Pairs.map((r) => r.stti_score!),
    );

    // H6: Motivation vs Physical Activity correlation
    const h6Pairs = rows.filter(
      (r) => r.pct_motivation !== null && r.pct_physical_activity !== null,
    );
    const h6 = computeCorrelation(
      h6Pairs.map((r) => r.pct_motivation!),
      h6Pairs.map((r) => r.pct_physical_activity!),
    );

    // 6. Time trend
    const byDate = new Map<string, { stti: number[]; pa: number[]; nut: number[] }>();
    for (const r of rows) {
      const key = r.completed_at.slice(0, 10);
      const bucket = byDate.get(key) ?? { stti: [], pa: [], nut: [] };
      if (r.stti_score !== null) bucket.stti.push(r.stti_score);
      if (r.pct_physical_activity !== null) bucket.pa.push(r.pct_physical_activity);
      if (r.pct_nutrition !== null) bucket.nut.push(r.pct_nutrition);
      byDate.set(key, bucket);
    }
    const trend = [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, b]) => ({
        date,
        stti: computeDescriptiveStats(b.stti).mean ?? 0,
        activity: computeDescriptiveStats(b.pa).mean ?? 0,
        nutrition: computeDescriptiveStats(b.nut).mean ?? 0,
      }));

    return {
      sttiDesc,
      domainDescs,
      questionDescs,
      corrMatrix,
      overallReliability,
      domainReliability,
      h1,
      h2,
      h3,
      h4,
      h5,
      h6,
      trend,
    };
  }, [rows, questions]);

  async function handleExportXlsx() {
    setExporting(true);
    try {
      const bytes = await buildResearchWorkbookXlsx(rows, questions);
      triggerDownload(
        new Blob([bytes], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        `stti_ilmiy_baza_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
    } finally {
      setExporting(false);
    }
  }

  function handleExportCsv(mode: 'human' | 'spss') {
    const csv = buildCsvString(rows, questions, mode);
    triggerDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      mode === 'spss'
        ? `stti_spss_numeric_${new Date().toISOString().slice(0, 10)}.csv`
        : `stti_anonymized_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  }

  function handleExportCodebook(format: 'csv' | 'json' | 'sps') {
    const cb = buildSpssCodebook(questions);
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      triggerDownload(
        new Blob([JSON.stringify(cb, null, 2)], { type: 'application/json' }),
        `stti_codebook_${stamp}.json`,
      );
    } else if (format === 'csv') {
      triggerDownload(
        new Blob([buildCodebookCsv(cb)], { type: 'text/csv;charset=utf-8' }),
        `stti_codebook_${stamp}.csv`,
      );
    } else {
      triggerDownload(
        new Blob([buildSpssSyntaxScript(cb)], { type: 'text/plain;charset=utf-8' }),
        `stti_spss_syntax_${stamp}.sps`,
      );
    }
  }

  function handleExportPdf() {
    const pdfBytes = buildStructuredReportPdf({
      title: "Sog'lom turmush tarzi (STTI) - Ilmiy tahlil hisoboti",
      subtitle: `Sana: ${new Date().toISOString().slice(0, 10)} | Jami yakunlangan sessiyalar: n=${rows.length}`,
      summaryText: `Ushbu hisobot O'zbekistonning ${new Set(rows.map((r) => r.region_code)).size} ta hududidan to'plangan ${rows.length} ta anonimlashtirilgan test sessiyasining tavsifiy va inferensial statistik natijalarini o'z ichiga oladi.`,
      kpis: [
        ['Jami yakunlangan testlar (n)', String(rows.length)],
        ["O'rtacha STTI (Mean +/- SD)", `${analysis.sttiDesc.mean ?? 'N/A'} +/- ${analysis.sttiDesc.sd ?? 'N/A'}`],
        ['Mediana STTI (IQR)', `${analysis.sttiDesc.median ?? 'N/A'} (IQR: ${analysis.sttiDesc.iqr ?? 'N/A'})`],
        ["Cronbach's alpha (20 savol)", String(analysis.overallReliability.cronbachAlpha ?? 'N/A')],
        ["McDonald's omega (1-factor)", String(analysis.overallReliability.mcdonaldOmega ?? 'N/A')],
      ],
      tables: [
        {
          heading: "6 ta yo'nalish bo'yicha tavsifiy statistika",
          head: ["Yo'nalish", 'n', 'Mean', 'Median', 'SD', 'IQR'],
          body: analysis.domainDescs.map((d) => [
            d.domain.shortNameUz,
            d.stats.n,
            d.stats.mean ?? '-',
            d.stats.median ?? '-',
            d.stats.sd ?? '-',
            d.stats.iqr ?? '-',
          ]),
        },
        {
          heading: '6 ta asosiy tadqiqot gipotezasi (kuzatuv tahlili)',
          head: ['Gipoteza', 'Test', 'p-qiymat', "Effekt o'lchami"],
          body: [
            ['H1: Yosh -> Jismoniy faollik', analysis.h1.selectedTest, String(analysis.h1.pValue ?? '-'), `${analysis.h1.effectSizeLabel}: ${analysis.h1.effectSize ?? '-'}`],
            ['H2: Jins -> STTI', analysis.h2.selectedTest, String(analysis.h2.pValue ?? '-'), `${analysis.h2.effectSizeLabel}: ${analysis.h2.effectSize ?? '-'}`],
            ['H3: Hudud (14) -> STTI', analysis.h3.selectedTest, String(analysis.h3.pValue ?? '-'), `${analysis.h3.effectSizeLabel}: ${analysis.h3.effectSize ?? '-'}`],
            ['H4: Uyqu <-> Faollik', 'Spearman / Pearson', `p=${analysis.h4.spearmanP ?? '-'}`, `rho=${analysis.h4.spearmanRho ?? '-'}, r=${analysis.h4.pearsonR ?? '-'}`],
            ['H5: Ovqatlanish <-> STTI', 'Spearman / Pearson', `p=${analysis.h5.spearmanP ?? '-'}`, `rho=${analysis.h5.spearmanRho ?? '-'}, r=${analysis.h5.pearsonR ?? '-'}`],
            ['H6: Motivatsiya <-> Faollik', 'Spearman / Pearson', `p=${analysis.h6.spearmanP ?? '-'}`, `rho=${analysis.h6.spearmanRho ?? '-'}, r=${analysis.h6.pearsonR ?? '-'}`],
          ],
        },
      ],
    });

    triggerDownload(
      new Blob([pdfBytes], { type: 'application/pdf' }),
      `stti_ilmiy_hisobot_${new Date().toISOString().slice(0, 10)}.pdf`,
    );
  }

  if (loading) {
    return (
      <Card className="py-16 text-center">
        <Spinner label="Ilmiy statistik tahlil hisoblanmoqda..." />
      </Card>
    );
  }

  const regionCount = new Set(rows.map((r) => REGION_BY_CODE.get(r.region_code)?.code)).size;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="blue">
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              Faqat administratorlar uchun · Ilmiy modul
            </Badge>
            <Badge tone="green">n = {rows.length} · {regionCount} hudud</Badge>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
            Ilmiy statistik tahlil va SPSS / R / Python eksport
          </h1>
        </div>
      </div>

      <Alert tone="warning" title="Muhim metodologik eslatma (Kuzatuv ma'lumotlari)">
        {OBSERVATIONAL_CAVEAT_UZ} So&apos;rovnoma hali ekspert va pilot validatsiyadan o&apos;tmagan
        mualliflik qoralamasidir.
      </Alert>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {/* Anonymized Exports Toolbar */}
      <Card>
        <h2 className="text-base font-bold text-slate-900">
          Anonimlashtirilgan ilmiy eksportlar (PII yo&apos;q)
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Missing kodlari: <code>98</code> = o&apos;tkazib yuborilgan, <code>99</code> = javob
          berishni xohlamayman. R (<code>readr::read_csv</code>) va Python (<code>pandas.read_csv</code>)
          uchun to&apos;g&apos;ridan-to&apos;g&apos;ri tayyor.
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Button variant="primary" size="sm" onClick={() => void handleExportXlsx()} disabled={exporting}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            XLSX (3 varaq + Codebook)
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handleExportPdf()}>
            <FileText className="h-4 w-4" aria-hidden="true" />
            PDF Ilmiy hisobot
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportCsv('human')}>
            <Download className="h-4 w-4" aria-hidden="true" />
            CSV (Umumiy)
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportCsv('spss')}>
            <Download className="h-4 w-4" aria-hidden="true" />
            SPSS CSV (Raqamli)
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportCodebook('csv')}>
            <FileCode2 className="h-4 w-4" aria-hidden="true" />
            Codebook CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportCodebook('sps')}>
            <FileCode2 className="h-4 w-4" aria-hidden="true" />
            SPSS Sintaksis (.sps)
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportCodebook('json')}>
            <FileCode2 className="h-4 w-4" aria-hidden="true" />
            Codebook JSON
          </Button>
        </div>
      </Card>

      {/* 6 Preset Hypotheses */}
      <Card>
        <h2 className="text-base font-bold text-slate-900">
          6 ta oldindan belgilangan ilmiy gipoteza (SPEC §12)
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {/* H1 */}
          <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">H1: Yosh guruhlari → Jismoniy faollik</span>
              <Badge tone="blue">{analysis.h1.selectedTest}</Badge>
            </div>
            <p className="text-slate-600">{analysis.h1.selectionReasonUz}</p>
            <p className="font-semibold text-slate-900">
              p = {analysis.h1.pValue ?? '—'} · {analysis.h1.effectSizeLabel} ={' '}
              {analysis.h1.effectSize ?? '—'}
            </p>
            <p className="text-[11px] text-amber-800">{analysis.h1.caveatUz}</p>
          </div>

          {/* H2 */}
          <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">H2: Jins (Erkak vs Ayol) → STTI</span>
              <Badge tone="blue">{analysis.h2.selectedTest}</Badge>
            </div>
            <p className="text-slate-600">{analysis.h2.selectionReasonUz}</p>
            <p className="font-semibold text-slate-900">
              Erkak (n={analysis.h2.group1.n}, M={analysis.h2.group1.mean ?? '—'}) vs Ayol (n=
              {analysis.h2.group2.n}, M={analysis.h2.group2.mean ?? '—'}) · p ={' '}
              {analysis.h2.pValue ?? '—'} · {analysis.h2.effectSizeLabel} ={' '}
              {analysis.h2.effectSize ?? '—'}
            </p>
            <p className="text-[11px] text-amber-800">{analysis.h2.caveatUz}</p>
          </div>

          {/* H3 */}
          <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">H3: 14 ta hudud → STTI farqlari</span>
              <Badge tone="blue">{analysis.h3.selectedTest}</Badge>
            </div>
            <p className="text-slate-600">{analysis.h3.selectionReasonUz}</p>
            <p className="font-semibold text-slate-900">
              p = {analysis.h3.pValue ?? '—'} · {analysis.h3.effectSizeLabel} ={' '}
              {analysis.h3.effectSize ?? '—'}
            </p>
            <p className="text-[11px] text-amber-800">{analysis.h3.caveatUz}</p>
          </div>

          {/* H4 */}
          <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">H4: Uyqu ↔ Jismoniy faollik</span>
              <Badge tone="green">n = {analysis.h4.n}</Badge>
            </div>
            <p className="font-semibold text-slate-900">
              Pearson r = {analysis.h4.pearsonR ?? '—'} (p = {analysis.h4.pearsonP ?? '—'}) ·
              Spearman ρ = {analysis.h4.spearmanRho ?? '—'} (p = {analysis.h4.spearmanP ?? '—'})
            </p>
            <p className="text-[11px] text-amber-800">Kuzatuv korrelyatsiyasi — sabab-oqibat emas.</p>
          </div>

          {/* H5 */}
          <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">H5: Ovqatlanish madaniyati ↔ Umumiy STTI</span>
              <Badge tone="green">n = {analysis.h5.n}</Badge>
            </div>
            <p className="font-semibold text-slate-900">
              Pearson r = {analysis.h5.pearsonR ?? '—'} (p = {analysis.h5.pearsonP ?? '—'}) ·
              Spearman ρ = {analysis.h5.spearmanRho ?? '—'} (p = {analysis.h5.spearmanP ?? '—'})
            </p>
            <p className="text-[11px] text-amber-800">
              Diqqat: ovqatlanish STTI tarkibiy qismi (20%), qism-butun korrelyatsiyasini inobatga oling.
            </p>
          </div>

          {/* H6 */}
          <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">H6: Motivatsiya ↔ Jismoniy faollik</span>
              <Badge tone="green">n = {analysis.h6.n}</Badge>
            </div>
            <p className="font-semibold text-slate-900">
              Pearson r = {analysis.h6.pearsonR ?? '—'} (p = {analysis.h6.pearsonP ?? '—'}) ·
              Spearman ρ = {analysis.h6.spearmanRho ?? '—'} (p = {analysis.h6.spearmanP ?? '—'})
            </p>
            <p className="text-[11px] text-amber-800">Kuzatuv korrelyatsiyasi — sabab-oqibat emas.</p>
          </div>
        </div>
      </Card>

      {/* Psychometric Reliability: Cronbach's alpha & McDonald's omega */}
      <Card>
        <h2 className="text-base font-bold text-slate-900">
          Psixometrik ishonchlilik (Cronbach&apos;s α va McDonald&apos;s ω)
        </h2>
        <p className="mt-1 text-xs text-slate-600">{analysis.overallReliability.caveatUz}</p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Shkala / Yo&apos;nalish</th>
                <th className="px-3 py-2 text-right">Savollar (k)</th>
                <th className="px-3 py-2 text-right">To&apos;liq holatlar (n)</th>
                <th className="px-3 py-2 text-right">Cronbach&apos;s α</th>
                <th className="pl-3 py-2 text-right">McDonald&apos;s ω</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-emerald-50/50 font-bold">
                <td className="py-2.5 pr-3">Umumiy STTI (20 savol)</td>
                <td className="px-3 py-2.5 text-right">{analysis.overallReliability.itemCount}</td>
                <td className="px-3 py-2.5 text-right">{analysis.overallReliability.completeCases}</td>
                <td className="px-3 py-2.5 text-right text-emerald-800">
                  {analysis.overallReliability.cronbachAlpha ?? '—'}
                </td>
                <td className="pl-3 py-2.5 text-right text-blue-800">
                  {analysis.overallReliability.mcdonaldOmega ?? '—'}
                </td>
              </tr>
              {analysis.domainReliability.map((item) => (
                <tr key={item.domain.key}>
                  <td className="py-2 pr-3 font-medium text-slate-800">{item.domain.nameUz}</td>
                  <td className="px-3 py-2 text-right">{item.reliability.itemCount}</td>
                  <td className="px-3 py-2 text-right">{item.reliability.completeCases}</td>
                  <td className="px-3 py-2 text-right font-semibold">
                    {item.reliability.cronbachAlpha ?? '—'}
                  </td>
                  <td className="pl-3 py-2 text-right font-semibold">
                    {item.reliability.mcdonaldOmega ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Domain Correlation Matrix */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            Domenlararo korrelyatsiya matritsasi ({corrMode === 'pearson' ? 'Pearson r' : 'Spearman ρ'})
          </h2>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setCorrMode('spearman')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer ${
                corrMode === 'spearman' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Spearman ρ
            </button>
            <button
              type="button"
              onClick={() => setCorrMode('pearson')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer ${
                corrMode === 'pearson' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Pearson r
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-center text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 text-left">Yo&apos;nalish</th>
                {LIFESTYLE_DOMAINS.map((d) => (
                  <th key={d.key} className="px-2 py-2">
                    {d.shortNameUz}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {LIFESTYLE_DOMAINS.map((d1, i) => (
                <tr key={d1.key}>
                  <td className="py-2 text-left font-semibold text-slate-800">{d1.shortNameUz}</td>
                  {LIFESTYLE_DOMAINS.map((d2, j) => {
                    const c = analysis.corrMatrix[i][j];
                    const val = corrMode === 'pearson' ? c.pearsonR : c.spearmanRho;
                    const pVal = corrMode === 'pearson' ? c.pearsonP : c.spearmanP;
                    return (
                      <td
                        key={d2.key}
                        className={`px-2 py-2 font-mono ${
                          i === j
                            ? 'bg-slate-100 text-slate-400'
                            : val !== null && Math.abs(val) >= 0.4
                              ? 'bg-emerald-50 font-bold text-emerald-900'
                              : 'text-slate-700'
                        }`}
                        title={pVal !== null ? `p = ${pVal}, n = ${c.n}` : ''}
                      >
                        {i === j ? '1.00' : val !== null ? val.toFixed(2) : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Descriptive Stats: Domains + All 20 Questions */}
      <Card>
        <h2 className="text-base font-bold text-slate-900">
          Domenlar va 20 ta savol bo&apos;yicha tavsifiy statistika
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">O&apos;zgaruvchi</th>
                <th className="px-2 py-2 text-right">n</th>
                <th className="px-2 py-2 text-right">Missing</th>
                <th className="px-2 py-2 text-right">Mean</th>
                <th className="px-2 py-2 text-right">Median</th>
                <th className="px-2 py-2 text-right">SD</th>
                <th className="pl-2 py-2 text-right">Eng ko&apos;p javob</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analysis.questionDescs.map((q) => (
                <tr key={q.question.id}>
                  <td className="py-2 pr-3">
                    <span className="font-mono font-semibold text-blue-800">
                      {q.question.variable_name}
                    </span>
                    <span className="ml-2 text-slate-600">{q.question.text_uz.slice(0, 62)}...</span>
                  </td>
                  <td className="px-2 py-2 text-right">{q.stats.n}</td>
                  <td className="px-2 py-2 text-right text-amber-800">{q.missing}</td>
                  <td className="px-2 py-2 text-right font-semibold">{q.stats.mean ?? '—'}</td>
                  <td className="px-2 py-2 text-right">{q.stats.median ?? '—'}</td>
                  <td className="px-2 py-2 text-right">{q.stats.sd ?? '—'}</td>
                  <td className="pl-2 py-2 text-right">
                    {q.topCode !== null ? `kod ${q.topCode} (${q.topPct}%)` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Time trends */}
      {analysis.trend.length > 0 ? (
        <Card>
          <h2 className="text-base font-bold text-slate-900">Vaqt bo&apos;yicha ilmiy dinamika</h2>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analysis.trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="stti" name="STTI" stroke="#16A34A" strokeWidth={2.5} />
                <Line type="monotone" dataKey="activity" name="Faollik %" stroke="#0284C7" strokeWidth={2} />
                <Line type="monotone" dataKey="nutrition" name="Ovqatlanish %" stroke="#0D9488" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
