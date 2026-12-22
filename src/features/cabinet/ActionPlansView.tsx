import { useState } from 'react';
import {
  Activity,
  Apple,
  CheckSquare,
  Moon,
  ShieldAlert,
  Square,
  Target,
  TrendingUp,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DisclaimerBanner } from '@/components/ui/DisclaimerBanner';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { DOMAIN_BY_KEY } from '@shared/constants/domains';
import type {
  MonthlyPlanRow,
  PlanTaskItem,
  WeeklyPlanRow,
} from '@/lib/database.types';

interface ActionPlansViewProps {
  mode: 'weekly' | 'monthly';
  weeklyPlan: WeeklyPlanRow | null;
  monthlyPlan: MonthlyPlanRow | null;
  completedTaskKeys: Set<string>;
  onToggleTask: (params: {
    planType: 'weekly' | 'monthly';
    planId: number;
    dayOrWeek: number;
    taskKey: string;
    nextCompleted: boolean;
  }) => Promise<void>;
}

const FITNESS_TIER_LABELS: Record<'low' | 'moderate' | 'high', string> = {
  low: "Boshlang'ich yumshoq yuklama",
  moderate: "O'rtacha bosqichma-bosqich yuklama",
  high: 'Faol muvozanatli yuklama',
};

export function ActionPlansView({
  mode,
  weeklyPlan,
  monthlyPlan,
  completedTaskKeys,
  onToggleTask,
}: ActionPlansViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const plan = mode === 'weekly' ? weeklyPlan : monthlyPlan;
  if (!plan) {
    return (
      <Alert tone="info">
        Ushbu sessiya uchun {mode === 'weekly' ? '7 kunlik' : '30 kunlik'} reja hali yaratilmagan.
      </Alert>
    );
  }

  const blocks =
    mode === 'weekly'
      ? (weeklyPlan?.days ?? []).map((d) => ({
          num: d.dayNumber,
          badge: `${d.dayNumber}-kun`,
          titleUz: d.titleUz,
          goalUz: d.goalUz,
          exerciseUz: d.exerciseUz,
          nutritionUz: d.nutritionUz,
          restSleepUz: d.restSleepUz,
          tasks: d.tasks,
          expectedResultUz: d.expectedResultUz,
          safetyNoteUz: d.safetyNoteUz,
        }))
      : (monthlyPlan?.weeks ?? []).map((w) => ({
          num: w.weekNumber,
          badge: `${w.weekNumber}-hafta`,
          titleUz: w.titleUz,
          goalUz: w.goalUz,
          exerciseUz: w.exerciseUz,
          nutritionUz: w.nutritionUz,
          restSleepUz: w.restSleepUz,
          tasks: w.tasks,
          expectedResultUz: w.expectedResultUz,
          safetyNoteUz: w.safetyNoteUz,
        }));

  const allTasks: PlanTaskItem[] = blocks.flatMap((b) => b.tasks);
  const completedTotal = allTasks.filter((t) =>
    completedTaskKeys.has(`${mode}:${plan.id}:${t.taskKey}`),
  ).length;

  async function handleToggle(dayOrWeek: number, taskKey: string) {
    if (!plan) return;
    const composite = `${mode}:${plan.id}:${taskKey}`;
    const nextCompleted = !completedTaskKeys.has(composite);
    setBusyKey(composite);
    setToggleError(null);
    try {
      await onToggleTask({
        planType: mode,
        planId: plan.id,
        dayOrWeek,
        taskKey,
        nextCompleted,
      });
    } catch (err) {
      setToggleError(err instanceof Error ? err.message : "Vazifani saqlab bo'lmadi");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & progress summary */}
      <Card className="border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 via-white to-blue-50/50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="green">
              {mode === 'weekly' ? '7 kunlik amaliy dastur' : '30 kunlik (4 haftalik) tizimli dastur'}
            </Badge>
            <h2 className="mt-2 text-xl font-extrabold text-slate-900">
              {mode === 'weekly'
                ? 'Shaxsiylashtirilgan 7 kunlik sog‘lomlik rejasi'
                : 'Shaxsiylashtirilgan 30 kunlik rivojlanish rejasi'}
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="blue">Yosh guruhi: {plan.adapted_age_group}</Badge>
            <Badge tone="slate">{FITNESS_TIER_LABELS[plan.adapted_fitness_tier]}</Badge>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-700">
          <span className="font-semibold">Ustuvor 3 yo&apos;nalish:</span>
          {plan.priority_domains.map((d) => (
            <Badge key={d} tone="amber">
              {DOMAIN_BY_KEY.get(d)?.shortNameUz ?? d}
            </Badge>
          ))}
        </div>

        <ProgressBar
          value={completedTotal}
          max={Math.max(1, allTasks.length)}
          label={`Bajarilgan amaliy vazifalar (${completedTotal} / ${allTasks.length})`}
          className="mt-4"
        />
      </Card>

      {toggleError ? <Alert tone="error">{toggleError}</Alert> : null}

      {/* Daily or Weekly cards */}
      <div className="space-y-5">
        {blocks.map((block) => {
          const blockDone = block.tasks.filter((t) =>
            completedTaskKeys.has(`${mode}:${plan.id}:${t.taskKey}`),
          ).length;

          return (
            <Card key={block.num}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <Badge tone="blue">{block.badge}</Badge>
                  <h3 className="text-base font-bold text-slate-900 sm:text-lg">{block.titleUz}</h3>
                </div>
                <span className="text-xs font-semibold text-emerald-700">
                  {blockDone} / {block.tasks.length} vazifa bajarildi
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                    <Target className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Maqsad
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{block.goalUz}</p>
                </div>

                <div className="rounded-xl bg-emerald-50/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                    <Activity className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    Jismoniy mashqlar
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{block.exerciseUz}</p>
                </div>

                <div className="rounded-xl bg-blue-50/40 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-800">
                    <Apple className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                    Ovqatlanish tavsiyasi
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{block.nutritionUz}</p>
                </div>

                <div className="rounded-xl bg-slate-50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                    <Moon className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                    Dam olish va uyqu rejasi
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{block.restSleepUz}</p>
                </div>
              </div>

              {/* Persisted Task Checkboxes */}
              <div className="mt-4">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Amaliy vazifalar (bajarilganini belgilang):
                </p>
                <ul className="mt-2 space-y-2">
                  {block.tasks.map((task) => {
                    const composite = `${mode}:${plan.id}:${task.taskKey}`;
                    const checked = completedTaskKeys.has(composite);
                    const isBusy = busyKey === composite;

                    return (
                      <li key={task.taskKey}>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggle(block.num, task.taskKey)}
                          className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                            checked
                              ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950'
                              : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          {checked ? (
                            <CheckSquare
                              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                              aria-hidden="true"
                            />
                          ) : (
                            <Square
                              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                          )}
                          <span className={checked ? 'line-through opacity-80' : ''}>
                            {task.textUz}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs text-slate-600">
                <div className="flex items-start gap-2">
                  <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>
                    <strong>Kutilayotgan natija:</strong> {block.expectedResultUz}
                  </span>
                </div>
                <div className="flex items-start gap-2 text-amber-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>{block.safetyNoteUz}</span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <DisclaimerBanner text={plan.medical_disclaimer_uz} />
    </div>
  );
}
