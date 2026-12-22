import { getSupabaseClient } from '@/lib/supabase';
import type {
  AnswerOptionRow,
  DemographicsRow,
  MethodologyVersionRow,
  QuestionRow,
  QuestionWithOptions,
  TestSessionRow,
  UserAnswerRow,
} from '@/lib/database.types';
import {
  REGION_BY_CODE,
  resolveAgeGroup,
  SEX_BY_VALUE,
  type RegionCode,
  type SexValue,
} from '@shared/constants/regions';
import { SPSS_MISSING_CODES } from '@shared/constants/domains';

export interface ActiveMethodologyBundle {
  version: MethodologyVersionRow;
  questions: QuestionWithOptions[];
}

export async function fetchActiveMethodology(): Promise<ActiveMethodologyBundle> {
  const supabase = getSupabaseClient();

  const { data: version, error: versionErr } = await supabase
    .from('methodology_versions')
    .select('*')
    .eq('status', 'active')
    .single();

  if (versionErr || !version) {
    throw new Error(`Faol metodika versiyasi topilmadi: ${versionErr?.message ?? ''}`);
  }

  const mv = version as MethodologyVersionRow;

  const [{ data: questions, error: qErr }, { data: options, error: oErr }] = await Promise.all([
    supabase
      .from('questions')
      .select('*')
      .eq('methodology_version_id', mv.id)
      .order('display_order', { ascending: true }),
    supabase
      .from('answer_options')
      .select('*')
      .eq('methodology_version_id', mv.id)
      .order('display_order', { ascending: true }),
  ]);

  if (qErr || !questions) {
    throw new Error(`Savollarni yuklashda xato: ${qErr?.message ?? ''}`);
  }
  if (oErr || !options) {
    throw new Error(`Javob variantlarini yuklashda xato: ${oErr?.message ?? ''}`);
  }

  const optionsByQuestion = new Map<number, AnswerOptionRow[]>();
  for (const rawOpt of options as AnswerOptionRow[]) {
    const opt: AnswerOptionRow = {
      ...rawOpt,
      score: rawOpt.score === null ? null : Number(rawOpt.score),
    };
    const list = optionsByQuestion.get(opt.question_id) ?? [];
    list.push(opt);
    optionsByQuestion.set(opt.question_id, list);
  }

  const merged: QuestionWithOptions[] = (questions as QuestionRow[]).map((q) => ({
    ...q,
    weight: Number(q.weight),
    max_score: Number(q.max_score),
    answer_options: optionsByQuestion.get(q.id) ?? [],
  }));

  return { version: mv, questions: merged };
}

export interface ResumableSessionBundle {
  session: TestSessionRow;
  demographics: DemographicsRow;
  answers: UserAnswerRow[];
  methodology: ActiveMethodologyBundle;
}

export async function fetchInProgressSession(userId: string): Promise<ResumableSessionBundle | null> {
  const supabase = getSupabaseClient();
  const { data: session, error } = await supabase
    .from('test_sessions')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'in_progress')
    .order('last_saved_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !session) return null;

  const typedSession = session as TestSessionRow;

  const [
    { data: demo, error: demoErr },
    { data: answers, error: ansErr },
    { data: mv, error: mvErr },
    { data: questions, error: qErr },
    { data: options, error: oErr },
  ] = await Promise.all([
    supabase.from('demographics').select('*').eq('id', typedSession.demographics_id).single(),
    supabase.from('user_answers').select('*').eq('session_id', typedSession.id),
    supabase
      .from('methodology_versions')
      .select('*')
      .eq('id', typedSession.methodology_version_id)
      .single(),
    supabase
      .from('questions')
      .select('*')
      .eq('methodology_version_id', typedSession.methodology_version_id)
      .order('display_order', { ascending: true }),
    supabase
      .from('answer_options')
      .select('*')
      .eq('methodology_version_id', typedSession.methodology_version_id)
      .order('display_order', { ascending: true }),
  ]);

  if (demoErr || !demo || ansErr || mvErr || !mv || qErr || !questions || oErr || !options) {
    return null;
  }

  const optionsByQuestion = new Map<number, AnswerOptionRow[]>();
  for (const rawOpt of options as AnswerOptionRow[]) {
    const opt: AnswerOptionRow = {
      ...rawOpt,
      score: rawOpt.score === null ? null : Number(rawOpt.score),
    };
    const list = optionsByQuestion.get(opt.question_id) ?? [];
    list.push(opt);
    optionsByQuestion.set(opt.question_id, list);
  }

  return {
    session: typedSession,
    demographics: demo as DemographicsRow,
    answers: (answers ?? []) as UserAnswerRow[],
    methodology: {
      version: mv as MethodologyVersionRow,
      questions: (questions as QuestionRow[]).map((q) => ({
        ...q,
        weight: Number(q.weight),
        max_score: Number(q.max_score),
        answer_options: optionsByQuestion.get(q.id) ?? [],
      })),
    },
  };
}

export interface CreateSessionInput {
  userId: string;
  methodologyVersionId: number;
  age: number;
  sex: SexValue;
  regionCode: RegionCode;
  district?: string;
  researchConsent: true;
  isMinor: boolean;
  guardianConsentGiven: boolean;
  guardianRole: 'ota' | 'ona' | 'qonuniy_vakil' | null;
}

export async function createDemographicsAndSession(
  input: CreateSessionInput,
): Promise<{ demographics: DemographicsRow; session: TestSessionRow }> {
  const supabase = getSupabaseClient();
  const ageGroup = resolveAgeGroup(input.age);
  const sexInfo = SEX_BY_VALUE.get(input.sex);
  const regionInfo = REGION_BY_CODE.get(input.regionCode);

  if (!sexInfo || !regionInfo) {
    throw new Error("Demografik ma'lumotlar noto'g'ri tanlangan.");
  }

  const nowIso = new Date().toISOString();
  const { data: demographics, error: demoErr } = await supabase
    .from('demographics')
    .insert({
      user_id: input.userId,
      age: input.age,
      age_group: ageGroup.code,
      age_group_code: ageGroup.spssCode,
      sex: input.sex,
      sex_code: sexInfo.spssCode,
      region_code: input.regionCode,
      region_num: regionInfo.spssCode,
      district: input.district?.trim() ? input.district.trim() : null,
      research_consent: true,
      consent_version: '1.0',
      consent_given_at: nowIso,
      is_minor: input.isMinor,
      guardian_consent_given: input.guardianConsentGiven,
      guardian_role: input.guardianConsentGiven ? input.guardianRole : null,
      guardian_consent_at: input.guardianConsentGiven ? nowIso : null,
    })
    .select('*')
    .single();

  if (demoErr || !demographics) {
    throw new Error(`Demografik ma'lumotlarni saqlashda xato: ${demoErr?.message ?? ''}`);
  }

  const { data: session, error: sessErr } = await supabase
    .from('test_sessions')
    .insert({
      user_id: input.userId,
      demographics_id: (demographics as DemographicsRow).id,
      methodology_version_id: input.methodologyVersionId,
      status: 'in_progress',
      current_step: 1,
      last_saved_at: nowIso,
    })
    .select('*')
    .single();

  if (sessErr || !session) {
    throw new Error(`Test sessiyasini ochishda xato: ${sessErr?.message ?? ''}`);
  }

  return {
    demographics: demographics as DemographicsRow,
    session: session as TestSessionRow,
  };
}

export async function abandonSession(sessionId: number): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('test_sessions')
    .update({ status: 'abandoned', last_saved_at: new Date().toISOString() })
    .eq('id', sessionId);
  if (error) {
    throw new Error(`Oldingi sessiyani yopishda xato: ${error.message}`);
  }
}

export interface SaveAnswerInput {
  sessionId: number;
  userId: string;
  questionId: number;
  option: AnswerOptionRow | null; // null => skipped
  currentStep: number;
}

export async function saveUserAnswer(input: SaveAnswerInput): Promise<UserAnswerRow> {
  const supabase = getSupabaseClient();
  const nowIso = new Date().toISOString();

  const isSkipped = input.option === null;
  const isPreferNot = Boolean(input.option?.is_prefer_not_to_answer);
  const spssValueCode = isSkipped
    ? SPSS_MISSING_CODES.SKIPPED
    : isPreferNot
      ? SPSS_MISSING_CODES.PREFER_NOT_TO_ANSWER
      : input.option!.option_code;

  const { data: saved, error: ansErr } = await supabase
    .from('user_answers')
    .upsert(
      {
        session_id: input.sessionId,
        user_id: input.userId,
        question_id: input.questionId,
        answer_option_id: isSkipped ? null : input.option!.id,
        is_skipped: isSkipped,
        is_prefer_not_to_answer: isPreferNot,
        spss_value_code: spssValueCode,
        answered_at: nowIso,
      },
      { onConflict: 'session_id,question_id' },
    )
    .select('*')
    .single();

  if (ansErr || !saved) {
    throw new Error(`Javobni avtomatik saqlashda xato: ${ansErr?.message ?? ''}`);
  }

  await supabase
    .from('test_sessions')
    .update({
      current_step: input.currentStep,
      last_saved_at: nowIso,
    })
    .eq('id', input.sessionId);

  return saved as UserAnswerRow;
}

export async function updateSessionStep(sessionId: number, currentStep: number): Promise<void> {
  const supabase = getSupabaseClient();
  await supabase
    .from('test_sessions')
    .update({
      current_step: currentStep,
      last_saved_at: new Date().toISOString(),
    })
    .eq('id', sessionId);
}

export interface ScoreSessionResponse {
  result: import('@/lib/database.types').DiagnosticResultRow;
  weekly_plan: import('@/lib/database.types').WeeklyPlanRow;
  monthly_plan: import('@/lib/database.types').MonthlyPlanRow;
}

/**
 * Authoritative backend-only scoring call.
 * Invokes Supabase server-side RPC `score_test_session` (which enforces auth.uid() ownership,
 * rate limits, Q10 age lookup, renormalization, and DB-template plan generation on PostgreSQL).
 */
export async function submitSessionForBackendScoring(
  sessionId: number,
): Promise<ScoreSessionResponse> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('score_test_session', {
    p_session_id: sessionId,
  });

  if (error || !data) {
    throw new Error(
      `Serverda natijani hisoblashda xatolik: ${error?.message ?? "bo'sh javob"}`,
    );
  }

  return data as ScoreSessionResponse;
}
