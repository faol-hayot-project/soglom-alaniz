import { getSupabaseClient } from '@/lib/supabase';
import type {
  AnswerOptionRow,
  DemographicsRow,
  DiagnosticResultRow,
  MonthlyPlanRow,
  PlanTaskProgressRow,
  QuestionRow,
  RecommendationRow,
  TestSessionRow,
  UserAnswerRow,
  WeeklyPlanRow,
} from '@/lib/database.types';

export interface CompletedSessionSummary {
  session: TestSessionRow;
  result: DiagnosticResultRow | null;
}

export interface CabinetSessionDetail {
  session: TestSessionRow;
  demographics: DemographicsRow;
  result: DiagnosticResultRow;
  weeklyPlan: WeeklyPlanRow | null;
  monthlyPlan: MonthlyPlanRow | null;
  taskProgress: PlanTaskProgressRow[];
  recommendations: RecommendationRow[];
  questions: QuestionRow[];
  optionsById: Map<number, AnswerOptionRow>;
  answersByQuestionId: Map<number, UserAnswerRow>;
}

export async function fetchUserCompletedSessions(userId: string): Promise<CompletedSessionSummary[]> {
  const supabase = getSupabaseClient();
  const [{ data: sessions, error: sErr }, { data: results, error: rErr }] = await Promise.all([
    supabase
      .from('test_sessions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false }),
    supabase
      .from('diagnostic_results')
      .select('*')
      .eq('user_id', userId)
      .order('computed_at', { ascending: false }),
  ]);

  if (sErr) throw new Error(`Sessiyalarni yuklashda xato: ${sErr.message}`);
  if (rErr) throw new Error(`Natijalarni yuklashda xato: ${rErr.message}`);

  const resultBySession = new Map<number, DiagnosticResultRow>();
  for (const r of (results ?? []) as DiagnosticResultRow[]) {
    resultBySession.set(r.session_id, r);
  }

  return ((sessions ?? []) as TestSessionRow[]).map((s) => ({
    session: s,
    result: resultBySession.get(s.id) ?? null,
  }));
}

export async function fetchCabinetSessionDetail(
  userId: string,
  sessionId: number,
): Promise<CabinetSessionDetail> {
  const supabase = getSupabaseClient();

  const { data: session, error: sessErr } = await supabase
    .from('test_sessions')
    .select('*')
    .eq('id', sessionId)
    .eq('user_id', userId)
    .single();

  if (sessErr || !session) {
    throw new Error('Test sessiyasi topilmadi yoki unga kirish huquqingiz yo‘q.');
  }

  const typedSession = session as TestSessionRow;

  const [
    { data: demo, error: demoErr },
    { data: result, error: resErr },
    { data: weeklyPlan },
    { data: monthlyPlan },
    { data: progress },
    { data: recs },
    { data: questions },
    { data: options },
    { data: answers },
  ] = await Promise.all([
    supabase.from('demographics').select('*').eq('id', typedSession.demographics_id).single(),
    supabase.from('diagnostic_results').select('*').eq('session_id', typedSession.id).single(),
    supabase.from('weekly_plans').select('*').eq('session_id', typedSession.id).maybeSingle(),
    supabase.from('monthly_plans').select('*').eq('session_id', typedSession.id).maybeSingle(),
    supabase
      .from('plan_task_progress')
      .select('*')
      .eq('session_id', typedSession.id)
      .eq('user_id', userId),
    supabase
      .from('recommendations')
      .select('*')
      .eq('methodology_version_id', typedSession.methodology_version_id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('questions')
      .select('*')
      .eq('methodology_version_id', typedSession.methodology_version_id)
      .order('display_order', { ascending: true }),
    supabase
      .from('answer_options')
      .select('*')
      .eq('methodology_version_id', typedSession.methodology_version_id),
    supabase.from('user_answers').select('*').eq('session_id', typedSession.id),
  ]);

  if (demoErr || !demo) throw new Error("Demografik ma'lumotlarni yuklab bo'lmadi.");
  if (resErr || !result) throw new Error("Diagnostika natijasi topilmadi.");

  const optionsById = new Map<number, AnswerOptionRow>();
  for (const o of (options ?? []) as AnswerOptionRow[]) {
    optionsById.set(o.id, o);
  }

  const answersByQuestionId = new Map<number, UserAnswerRow>();
  for (const a of (answers ?? []) as UserAnswerRow[]) {
    answersByQuestionId.set(a.question_id, a);
  }

  return {
    session: typedSession,
    demographics: demo as DemographicsRow,
    result: result as DiagnosticResultRow,
    weeklyPlan: (weeklyPlan as WeeklyPlanRow | null) ?? null,
    monthlyPlan: (monthlyPlan as MonthlyPlanRow | null) ?? null,
    taskProgress: (progress ?? []) as PlanTaskProgressRow[],
    recommendations: (recs ?? []) as RecommendationRow[],
    questions: (questions ?? []) as QuestionRow[],
    optionsById,
    answersByQuestionId,
  };
}

export async function togglePlanTaskCompletion(params: {
  userId: string;
  sessionId: number;
  planType: 'weekly' | 'monthly';
  planId: number;
  dayOrWeek: number;
  taskKey: string;
  isCompleted: boolean;
}): Promise<PlanTaskProgressRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('plan_task_progress')
    .upsert(
      {
        user_id: params.userId,
        session_id: params.sessionId,
        plan_type: params.planType,
        plan_id: params.planId,
        day_or_week: params.dayOrWeek,
        task_key: params.taskKey,
        is_completed: params.isCompleted,
        completed_at: params.isCompleted ? new Date().toISOString() : null,
      },
      { onConflict: 'plan_type,plan_id,task_key' },
    )
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Vazifa holatini saqlashda xato: ${error?.message ?? ''}`);
  }

  return data as PlanTaskProgressRow;
}
