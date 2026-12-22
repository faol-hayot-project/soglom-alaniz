import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Lock,
  PlusCircle,
  Sparkles,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { Spinner } from '@/components/ui/Spinner';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  fetchCabinetSessionDetail,
  fetchUserCompletedSessions,
  togglePlanTaskCompletion,
  type CabinetSessionDetail,
  type CompletedSessionSummary,
} from '@/features/cabinet/cabinetApi';
import { DomainCharts } from '@/features/cabinet/DomainCharts';
import { RecommendationsView } from '@/features/cabinet/RecommendationsView';
import { ActionPlansView } from '@/features/cabinet/ActionPlansView';
import {
  DOMAIN_BY_KEY,
  LIFESTYLE_DOMAINS,
  STTI_LEVEL_LABELS,
} from '@shared/constants/domains';
import { REGION_BY_CODE, SEX_BY_VALUE } from '@shared/constants/regions';

type CabinetTab = 'overview' | 'recommendations' | 'weekly' | 'monthly' | 'answers';

export function CabinetPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [sessions, setSessions] = useState<CompletedSessionSummary[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [detail, setDetail] = useState<CabinetSessionDetail | null>(null);
  const [activeTab, setActiveTab] = useState<CabinetTab>('overview');

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    if (!user) {
      setSessions([]);
      setSelectedSessionId(null);
      setDetail(null);
      setLoadingList(false);
      return;
    }

    setLoadingList(true);
    setError(null);
    try {
      const list = await fetchUserCompletedSessions(user.id);
      setSessions(list);

      const paramId = Number(searchParams.get('session'));
      const matched = list.find((item) => item.session.id === paramId);
      const nextId = matched ? matched.session.id : (list[0]?.session.id ?? null);
      setSelectedSessionId(nextId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kabinet ma'lumotlarini yuklab bo'lmadi");
    } finally {
      setLoadingList(false);
    }
  }, [user, searchParams]);

  useEffect(() => {
    if (!authLoading) {
      void loadList();
    }
  }, [authLoading, loadList]);

  useEffect(() => {
    if (!user || !selectedSessionId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    setError(null);

    fetchCabinetSessionDetail(user.id, selectedSessionId)
      .then((d) => {
        if (!cancelled) setDetail(d);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Sessiya tafsilotlarini yuklab bo'lmadi");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, selectedSessionId]);

  const completedTaskKeys = useMemo(() => {
    const set = new Set<string>();
    for (const row of detail?.taskProgress ?? []) {
      if (row.is_completed) {
        set.add(`${row.plan_type}:${row.plan_id}:${row.task_key}`);
      }
    }
    return set;
  }, [detail?.taskProgress]);

  async function handleToggleTask(params: {
    planType: 'weekly' | 'monthly';
    planId: number;
    dayOrWeek: number;
    taskKey: string;
    nextCompleted: boolean;
  }) {
    if (!user || !detail) return;
    const saved = await togglePlanTaskCompletion({
      userId: user.id,
      sessionId: detail.session.id,
      planType: params.planType,
      planId: params.planId,
      dayOrWeek: params.dayOrWeek,
      taskKey: params.taskKey,
      isCompleted: params.nextCompleted,
    });

    setDetail((prev) => {
      if (!prev) return prev;
      const filtered = prev.taskProgress.filter(
        (p) =>
          !(
            p.plan_type === saved.plan_type &&
            p.plan_id === saved.plan_id &&
            p.task_key === saved.task_key
          ),
      );
      return { ...prev, taskProgress: [...filtered, saved] };
    });
  }

  if (authLoading || loadingList) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center">
        <Spinner label="Shaxsiy kabinetingiz yuklanmoqda..." />
      </div>
    );
  }

  if (!user || sessions.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <Card className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
            Shaxsiy kabinetingiz hozircha bo&apos;sh
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Siz hali testni yakunlamagansiz. 20 savolli anonim diagnostikadan o&apos;ting — darhol
            STTI indeksingiz, 6 yo&apos;nalish grafiklari, shaxsiy tavsiyalar hamda 7 va 30 kunlik
            rejangiz shu yerda ochiladi.
          </p>
          <div className="mt-6">
            <ButtonLink to="/test" variant="primary" size="lg">
              <PlusCircle className="h-5 w-5" aria-hidden="true" />
              Testni boshlash
            </ButtonLink>
          </div>
        </Card>
      </div>
    );
  }

  const levelMeta = detail ? STTI_LEVEL_LABELS[detail.result.level] : null;
  const regionName = detail
    ? (REGION_BY_CODE.get(detail.demographics.region_code)?.nameUz ?? detail.demographics.region_code)
    : '';
  const sexName = detail
    ? (SEX_BY_VALUE.get(detail.demographics.sex)?.labelUz ?? detail.demographics.sex)
    : '';

  const TABS: { id: CabinetTab; label: string; Icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Umumiy tahlil va grafiklar', Icon: BarChart3 },
    { id: 'recommendations', label: 'Shaxsiy tavsiyalar', Icon: Sparkles },
    { id: 'weekly', label: '7 kunlik reja', Icon: Calendar },
    { id: 'monthly', label: '30 kunlik reja', Icon: CalendarDays },
    { id: 'answers', label: 'Mening javoblarim', Icon: ClipboardList },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top cabinet header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Faqat sizning shaxsiy natijalaringiz
            </Badge>
            {profile?.anonymous_code ? (
              <Badge tone="blue">Anonim ID: {profile.anonymous_code}</Badge>
            ) : null}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Shaxsiy sog&apos;lomlik kabineti
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {sessions.length > 1 ? (
            <select
              aria-label="Test sessiyasini tanlang"
              value={selectedSessionId ?? ''}
              onChange={(e) => {
                const id = Number(e.target.value);
                setSelectedSessionId(id);
                setSearchParams({ session: String(id) });
              }}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800"
            >
              {sessions.map((s) => (
                <option key={s.session.id} value={s.session.id}>
                  Sessiya #{s.session.id} ·{' '}
                  {s.session.completed_at
                    ? new Date(s.session.completed_at).toLocaleDateString('uz-UZ')
                    : ''}{' '}
                  {s.result?.stti_score !== null && s.result?.stti_score !== undefined
                    ? `(${s.result.stti_score} ball)`
                    : ''}
                </option>
              ))}
            </select>
          ) : null}
          <ButtonLink to="/test" variant="outline" size="sm">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Qayta test topshirish
          </ButtonLink>
        </div>
      </div>

      {error ? (
        <Alert tone="error" className="mt-5">
          {error}
        </Alert>
      ) : null}

      {loadingDetail || !detail ? (
        <Card className="mt-6 py-16 text-center">
          <Spinner label="Natijalar va shaxsiy rejalar yuklanmoqda..." />
        </Card>
      ) : (
        <>
          {/* Hero Result Summary */}
          <Card className="mt-6 border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 via-white to-blue-50/50">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Sog&apos;lom turmush tarzi indeksi (STTI)
                </p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-5xl font-black tracking-tight text-slate-900">
                    {detail.result.stti_score !== null ? detail.result.stti_score : '—'}
                  </span>
                  <span className="text-lg font-semibold text-slate-500">/ 100</span>
                </div>
                {levelMeta ? (
                  <div className="mt-3">
                    <Badge tone={levelMeta.tone}>{levelMeta.titleUz}</Badge>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {levelMeta.descriptionUz}
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-3 lg:col-span-8">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-xs font-medium text-slate-500">To&apos;liqlik holati</p>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {detail.result.completeness_status === 'complete'
                      ? "To'liq (20/20)"
                      : detail.result.completeness_status === 'renormalized'
                        ? `Qayta normallangan (${detail.result.answered_count}/${detail.result.total_questions})`
                        : `To'liq emas (${detail.result.answered_count}/${detail.result.total_questions})`}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    O&apos;tkazilgan: {detail.result.skipped_count} · Aytishni xohlamadim:{' '}
                    {detail.result.prefer_not_to_answer_count}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-xs font-medium text-slate-500">Eng past 3 yo&apos;nalish</p>
                  <ul className="mt-1.5 space-y-1 text-xs font-semibold text-amber-900">
                    {detail.result.lowest_domains.length > 0 ? (
                      detail.result.lowest_domains.map((dKey, i) => (
                        <li key={dKey}>
                          {i + 1}. {DOMAIN_BY_KEY.get(dKey)?.shortNameUz ?? dKey} (
                          {detail.result.domain_percentages[dKey] ?? '—'}%)
                        </li>
                      ))
                    ) : (
                      <li className="text-slate-500">Aniqlanmadi</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                  <p className="text-xs font-medium text-slate-500">Sessiya konteksti</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    Yosh: <strong>{detail.demographics.age}</strong> ({detail.demographics.age_group})
                    <br />
                    Jins: <strong>{sexName}</strong>
                    <br />
                    Hudud: <strong>{regionName}</strong>
                  </p>
                </div>
              </div>
            </div>

            {detail.result.completeness_status === 'incomplete' ? (
              <Alert
                tone="warning"
                title="Natija to'liq emas"
                className="mt-4"
              >
                Yetarli savollarga javob berilmagani (yoki ayrim yo&apos;nalishda 50% dan kam javob
                bo&apos;lgani) sababli ushbu natija «To&apos;liq emas» deb belgilandi. Aniq baholash
                uchun testni qayta to&apos;ldirishingiz tavsiya etiladi.
              </Alert>
            ) : null}

            <DisclaimerBanner text={detail.result.medical_disclaimer_uz} className="mt-4" />
          </Card>

          {/* Navigation Tabs */}
          <div
            className="mt-6 flex gap-2 overflow-x-auto border-b border-slate-200 pb-2"
            role="tablist"
          >
            {TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Tab Body */}
          <div className="mt-6">
            {activeTab === 'overview' ? (
              <div className="space-y-6">
                <DomainCharts result={detail.result} />

                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    6 ta yo&apos;nalish bo&apos;yicha batafsil tahlil
                  </h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {LIFESTYLE_DOMAINS.map((d) => {
                      const pct = detail.result.domain_percentages[d.key];
                      const score = detail.result.domain_scores[d.key];
                      const comp = detail.result.domain_completeness[d.key];
                      const isLowest = detail.result.lowest_domains.includes(d.key);

                      return (
                        <Card key={d.key} className={isLowest ? 'border-amber-300' : ''}>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-bold text-slate-900">{d.nameUz}</h3>
                            {isLowest ? <Badge tone="amber">Ustuvor</Badge> : null}
                          </div>
                          <div className="mt-3 flex items-baseline justify-between">
                            <span className="text-2xl font-extrabold text-slate-900">
                              {pct !== null ? `${pct}%` : '—'}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              {score !== null ? `${score} / ${d.maxScore} ball` : "Ma'lumot yo'q"}
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct ?? 0}%`,
                                backgroundColor:
                                  pct === null
                                    ? '#cbd5e1'
                                    : pct >= 80
                                      ? '#16A34A'
                                      : pct >= 50
                                        ? '#0284C7'
                                        : '#D97706',
                              }}
                            />
                          </div>
                          <p className="mt-2.5 text-xs text-slate-500">
                            Javob berilgan: {comp?.answered ?? 0} / {comp?.total ?? d.questionCount}
                            {comp && !comp.sufficient ? ' · Yetarli emas (<50%)' : ''}
                          </p>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'recommendations' ? (
              <RecommendationsView
                result={detail.result}
                recommendations={detail.recommendations}
              />
            ) : null}

            {activeTab === 'weekly' ? (
              <ActionPlansView
                mode="weekly"
                weeklyPlan={detail.weeklyPlan}
                monthlyPlan={detail.monthlyPlan}
                completedTaskKeys={completedTaskKeys}
                onToggleTask={handleToggleTask}
              />
            ) : null}

            {activeTab === 'monthly' ? (
              <ActionPlansView
                mode="monthly"
                weeklyPlan={detail.weeklyPlan}
                monthlyPlan={detail.monthlyPlan}
                completedTaskKeys={completedTaskKeys}
                onToggleTask={handleToggleTask}
              />
            ) : null}

            {activeTab === 'answers' ? (
              <Card>
                <h2 className="text-lg font-bold text-slate-900">Mening javoblarim (20 ta savol)</h2>
                <p className="mt-1 text-xs text-slate-500">
                  O&apos;tkazib yuborilgan va «Javob berishni xohlamayman» savollari 0 ball
                  qilinmagan (NULL sifatida qayta normallangan).
                </p>
                <div className="mt-4 divide-y divide-slate-100">
                  {detail.questions.map((q) => {
                    const ans = detail.answersByQuestionId.get(q.id);
                    const opt = ans?.answer_option_id
                      ? detail.optionsById.get(ans.answer_option_id)
                      : null;

                    return (
                      <div key={q.id} className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 pr-4">
                          <p className="text-xs font-semibold text-blue-700">
                            Q{q.question_number} · {DOMAIN_BY_KEY.get(q.domain)?.shortNameUz ?? q.domain}
                          </p>
                          <p className="mt-0.5 text-sm font-medium text-slate-900">{q.text_uz}</p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                            {ans && !ans.is_skipped && !ans.is_prefer_not_to_answer ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            ) : null}
                            <span>
                              {!ans || ans.is_skipped
                                ? "O'tkazib yuborilgan"
                                : ans.is_prefer_not_to_answer
                                  ? 'Javob berishni xohlamayman'
                                  : (opt?.label_uz ?? 'Tanlangan')}
                            </span>
                          </p>
                        </div>
                        <div className="shrink-0">
                          <Badge
                            tone={
                              ans?.resolved_score === null || ans?.resolved_score === undefined
                                ? 'slate'
                                : Number(ans.resolved_score) >= 4
                                  ? 'green'
                                  : Number(ans.resolved_score) >= 2
                                    ? 'blue'
                                    : 'amber'
                            }
                          >
                            {ans?.resolved_score !== null && ans?.resolved_score !== undefined
                              ? `${ans.resolved_score} / ${q.max_score} ball`
                              : 'Normallangan (NULL)'}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
