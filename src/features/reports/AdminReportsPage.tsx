import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, FileSpreadsheet, FileText, PlusCircle } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import {
  fetchResearchReports,
  generateResearchReport,
} from '@/features/admin/adminApi';
import type { ResearchReportRow } from '@/lib/database.types';
import {
  buildMultiSheetXlsx,
  buildStructuredReportPdf,
} from '@shared/exports/generators';
import { OBSERVATIONAL_CAVEAT_UZ } from '@shared/constants/domains';

const REPORT_TYPE_LABELS: Record<ResearchReportRow['report_type'], string> = {
  daily: 'Kunlik',
  weekly: 'Haftalik',
  monthly: 'Oylik',
  quarterly: 'Choraklik',
  annual: 'Yillik',
};

function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AdminReportsPage() {
  const [reports, setReports] = useState<ResearchReportRow[]>([]);
  const [selected, setSelected] = useState<ResearchReportRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatingType, setGeneratingType] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchResearchReports();
      setReports(list);
      setSelected((prev) => prev ?? list[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hisobotlarni yuklashda xato");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function handleGenerate(type: ResearchReportRow['report_type']) {
    setGeneratingType(type);
    setError(null);
    try {
      const created = await generateResearchReport(type);
      setReports((prev) => [created, ...prev]);
      setSelected(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hisobot yaratishda xato");
    } finally {
      setGeneratingType(null);
    }
  }

  function handleDownloadPdf(report: ResearchReportRow) {
    const m = report.metrics_snapshot as {
      avg_stti?: number | null;
      median_stti?: number | null;
      sd_stti?: number | null;
      domain_avgs?: Record<string, number | null>;
      by_region?: Array<{ region_code: string; count: number; avg_stti: number | null }>;
      by_age?: Array<{ age_group: string; count: number; avg_stti: number | null }>;
    };
    const cmp = report.comparison_snapshot as {
      previous_respondent_count?: number;
      respondent_count_delta?: number;
      previous_avg_stti?: number | null;
      avg_stti_delta?: number | null;
    };

    const bytes = buildStructuredReportPdf({
      title: `STTI ${REPORT_TYPE_LABELS[report.report_type]} Davriy Hisobot (#${report.id})`,
      subtitle: `Davr: ${report.period_start.slice(0, 10)} - ${report.period_end.slice(0, 10)} | Rejim: ${report.generation_mode}`,
      summaryText: report.summary_uz,
      kpis: [
        ['Respondentlar soni (joriy davr)', String(report.respondent_count)],
        [
          'Oldingi davrga nisbatan farq',
          `${cmp.respondent_count_delta ?? 0} (oldingi: ${cmp.previous_respondent_count ?? 0})`,
        ],
        ["O'rtacha STTI (Mean)", String(m.avg_stti ?? 'N/A')],
        ['Mediana STTI / SD', `${m.median_stti ?? 'N/A'} / ${m.sd_stti ?? 'N/A'}`],
        ['STTI delta (oldingi davr)', String(cmp.avg_stti_delta ?? 'N/A')],
      ],
      tables: [
        {
          heading: "6 ta yo'nalish o'rtachalari (%)",
          head: ["Yo'nalish", "O'rtacha %"],
          body: Object.entries(m.domain_avgs ?? {}).map(([k, v]) => [k, v ?? '-']),
        },
        {
          heading: 'Hududlar kesimi',
          head: ['Hudud', 'n', "O'rtacha STTI"],
          body: (m.by_region ?? []).map((r) => [r.region_code, r.count, r.avg_stti ?? '-']),
        },
        {
          heading: 'Yosh guruhlari kesimi',
          head: ['Yosh guruhi', 'n', "O'rtacha STTI"],
          body: (m.by_age ?? []).map((a) => [a.age_group, a.count, a.avg_stti ?? '-']),
        },
      ],
    });

    downloadFile(
      new Blob([bytes], { type: 'application/pdf' }),
      `stti_${report.report_type}_hisobot_${report.id}.pdf`,
    );
  }

  async function handleDownloadXlsx(report: ResearchReportRow) {
    const m = report.metrics_snapshot as {
      avg_stti?: number | null;
      median_stti?: number | null;
      sd_stti?: number | null;
      domain_avgs?: Record<string, number | null>;
      by_region?: Array<{ region_code: string; count: number; avg_stti: number | null; avg_pa?: number | null }>;
      by_age?: Array<{ age_group: string; count: number; avg_stti: number | null }>;
    };
    const cmp = report.comparison_snapshot as {
      previous_respondent_count?: number;
      respondent_count_delta?: number;
      previous_avg_stti?: number | null;
      avg_stti_delta?: number | null;
    };

    const bytes = await buildMultiSheetXlsx([
      {
        name: 'Summary',
        rows: [
          ['Korsatkich', 'Qiymat'],
          ['Hisobot turi', REPORT_TYPE_LABELS[report.report_type]],
          ['Davr boshi', report.period_start.slice(0, 10)],
          ['Davr oxiri', report.period_end.slice(0, 10)],
          ['Respondentlar soni', report.respondent_count],
          ['Oldingi davr soni', cmp.previous_respondent_count ?? 0],
          ['Farq (delta)', cmp.respondent_count_delta ?? 0],
          ["O'rtacha STTI", m.avg_stti ?? ''],
          ['Mediana STTI', m.median_stti ?? ''],
          ['SD STTI', m.sd_stti ?? ''],
          ['STTI delta', cmp.avg_stti_delta ?? ''],
          ['Xulosa (tavsifiy)', report.summary_uz],
        ],
      },
      {
        name: 'Regions',
        rows: [
          ['region_code', 'count', 'avg_stti', 'avg_pa'],
          ...(m.by_region ?? []).map((r) => [
            r.region_code,
            r.count,
            r.avg_stti ?? '',
            r.avg_pa ?? '',
          ]),
        ],
      },
      {
        name: 'AgeGroups',
        rows: [
          ['age_group', 'count', 'avg_stti'],
          ...(m.by_age ?? []).map((a) => [a.age_group, a.count, a.avg_stti ?? '']),
        ],
      },
    ]);

    downloadFile(
      new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      `stti_${report.report_type}_hisobot_${report.id}.xlsx`,
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Badge tone="blue">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            pg_cron / Edge Function avtomatik hisobotlar
          </Badge>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900">
          Avtomatik va davriy tadqiqot hisobotlari
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Kunlik, haftalik, oylik, choraklik va yillik hisobotlarni yaratish, oldingi davr bilan
          solishtirish hamda PDF / Excel formatida yuklab olish.
        </p>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}

      {/* On-demand generation buttons */}
      <Card>
        <h2 className="text-sm font-bold text-slate-900">Yangi davriy hisobot yaratish</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['daily', 'weekly', 'monthly', 'quarterly', 'annual'] as const).map((type) => (
            <Button
              key={type}
              variant="outline"
              size="sm"
              disabled={generatingType !== null}
              onClick={() => void handleGenerate(type)}
            >
              <PlusCircle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              {generatingType === type ? 'Yaratilmoqda...' : `${REPORT_TYPE_LABELS[type]} hisobot`}
            </Button>
          ))}
        </div>
      </Card>

      {loading ? (
        <Card className="py-14 text-center">
          <Spinner label="Hisobotlar yuklanmoqda..." />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Reports list */}
          <Card className="lg:col-span-5">
            <h2 className="text-base font-bold text-slate-900">
              Saqlangan hisobotlar ({reports.length})
            </h2>
            {reports.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                Hali hisobot yaratilmagan. Yuqoridagi tugmalar orqali birinchi hisobotni yarating.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {reports.map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelected(rep)}
                    className={`w-full py-3 px-2.5 text-left transition-colors rounded-lg cursor-pointer ${
                      selected?.id === rep.id ? 'bg-blue-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {REPORT_TYPE_LABELS[rep.report_type]} hisobot #{rep.id}
                      </span>
                      <Badge tone={rep.generation_mode === 'scheduled' ? 'green' : 'blue'}>
                        {rep.generation_mode === 'scheduled' ? 'Avtomatik' : "Qo'lda"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {rep.period_start.slice(0, 10)} — {rep.period_end.slice(0, 10)} · n ={' '}
                      {rep.respondent_count}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </Card>

          {/* Selected report detail */}
          <Card className="lg:col-span-7">
            {!selected ? (
              <p className="text-sm text-slate-500">Ko&apos;rish uchun chapdan hisobotni tanlang.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {REPORT_TYPE_LABELS[selected.report_type]} hisobot #{selected.id}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Davr: {selected.period_start.slice(0, 10)} — {selected.period_end.slice(0, 10)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleDownloadPdf(selected)}
                    >
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      PDF
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleDownloadXlsx(selected)}
                    >
                      <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                      Excel (XLSX)
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                  {selected.summary_uz}
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Respondent (n)</div>
                    <div className="mt-1 text-xl font-black text-slate-900">
                      {selected.respondent_count}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Oldingi davr farqi</div>
                    <div className="mt-1 text-xl font-black text-blue-700">
                      {String(
                        (selected.comparison_snapshot as { respondent_count_delta?: number })
                          .respondent_count_delta ?? 0,
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">O&apos;rtacha STTI</div>
                    <div className="mt-1 text-xl font-black text-emerald-700">
                      {String(
                        (selected.metrics_snapshot as { avg_stti?: number | null }).avg_stti ?? '—',
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Mediana STTI</div>
                    <div className="mt-1 text-xl font-black text-slate-900">
                      {String(
                        (selected.metrics_snapshot as { median_stti?: number | null })
                          .median_stti ?? '—',
                      )}
                    </div>
                  </div>
                </div>

                <Alert tone="info">{OBSERVATIONAL_CAVEAT_UZ}</Alert>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
