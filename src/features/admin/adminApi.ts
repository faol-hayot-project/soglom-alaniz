import { getSupabaseClient } from '@/lib/supabase';
import type {
  AdminAuditLogRow,
  AnswerOptionRow,
  MethodologyVersionRow,
  QuestionRow,
  QuestionWithOptions,
  RecommendationRow,
  ResearchReportRow,
} from '@/lib/database.types';
import type { DomainKey, SttiLevel } from '@shared/constants/domains';
import type { AgeGroupCode, RegionCode, SexValue } from '@shared/constants/regions';

export interface ServerAdminStatus {
  is_admin: boolean;
  admin_id?: number;
  role: 'super_admin' | 'research_admin' | 'analyst' | null;
  display_label: string | null;
  mfa_enforced: boolean;
  auth_mode?: 'code' | 'email' | null;
  expires_at?: string | null;
}

export interface AdminCodeLoginResult {
  ok: boolean;
  is_admin?: boolean;
  admin_id?: number;
  role?: 'super_admin' | 'research_admin' | 'analyst';
  display_label?: string;
  auth_mode?: 'code';
  expires_at?: string;
  rate_limited?: boolean;
  not_configured?: boolean;
  error?: string;
}

export interface AnalyticsAnswerCell {
  spss_code: number;
  score: number | null;
  is_skipped: boolean;
  is_prefer_not: boolean;
}

export interface AdminDatasetRow {
  session_id: number;
  anonymous_code: string;
  methodology_version_id: number;
  methodology_code: string;
  completed_at: string;
  age: number;
  age_group: AgeGroupCode;
  age_group_code: number;
  sex: SexValue;
  sex_code: number;
  region_code: RegionCode;
  region_num: number;
  district: string | null;
  is_minor: boolean;
  guardian_consent_given: boolean;
  stti_score: number | null;
  level: SttiLevel;
  level_code: number;
  completeness_status: 'complete' | 'renormalized' | 'incomplete';
  answered_count: number;
  total_questions: number;
  pct_physical_activity: number | null;
  pct_nutrition: number | null;
  pct_sleep: number | null;
  pct_harmful_habits: number | null;
  pct_mental_wellbeing: number | null;
  pct_motivation: number | null;
  domain_scores: Record<DomainKey, number | null>;
  lowest_domains: DomainKey[];
  answers: Record<string, AnalyticsAnswerCell>;
}

export interface AdminFilters {
  dateFrom: string;
  dateTo: string;
  regionCode: RegionCode | '';
  district: string;
  ageGroup: AgeGroupCode | '';
  minAge: string;
  maxAge: string;
  sex: SexValue | '';
  level: SttiLevel | '';
  questionVar: string;
  answerCode: string;
}

export const EMPTY_ADMIN_FILTERS: AdminFilters = {
  dateFrom: '',
  dateTo: '',
  regionCode: '',
  district: '',
  ageGroup: '',
  minAge: '',
  maxAge: '',
  sex: '',
  level: '',
  questionVar: '',
  answerCode: '',
};

/**
 * Authoritative server-side admin verification via Postgres RPC (queries public.admin_users).
 * NEVER trusts user_metadata or client state.
 */
export async function fetchServerAdminStatus(): Promise<ServerAdminStatus> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_admin_status');
  if (error || !data) {
    return {
      is_admin: false,
      role: null,
      display_label: null,
      mfa_enforced: false,
      auth_mode: null,
      expires_at: null,
    };
  }
  return data as ServerAdminStatus;
}

/**
 * Verifies the secret admin passcode strictly server-side inside PostgreSQL
 * (bcrypt hash in private.admin_access_codes + brute-force rate limiting).
 * Works with Supabase Email Auth completely disabled.
 */
export async function loginAdminWithCode(code: string): Promise<AdminCodeLoginResult> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('admin_login_with_code', {
    p_code: code,
  });
  if (error) {
    if (error.message.includes('admin_login_with_code') && error.message.includes('schema cache')) {
      return {
        ok: false,
        not_configured: true,
        error:
          "Kod orqali kirish migratsiyasi (0006_code_only_admin_auth.sql) Supabase SQL Editor da hali ishga tushirilmagan.",
      };
    }
    return { ok: false, error: `Server tekshiruvida xato: ${error.message}` };
  }
  return (data ?? { ok: false, error: 'Nomaʼlum server javobi' }) as AdminCodeLoginResult;
}

export async function logoutAdminSession(): Promise<void> {
  const supabase = getSupabaseClient();
  await supabase.rpc('admin_logout_session');
}

export async function rotateAdminAccessCode(
  currentCode: string,
  newCode: string,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('admin_rotate_access_code', {
    p_current_code: currentCode,
    p_new_code: newCode,
  });
  if (error) {
    return { ok: false, error: `Kodni yangilashda xato: ${error.message}` };
  }
  return (data ?? { ok: false, error: 'Nomaʼlum javob' }) as { ok: boolean; error?: string };
}

export async function fetchAdminAnalyticsDataset(
  filters: Partial<AdminFilters> = {},
): Promise<AdminDatasetRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('admin_get_analytics_dataset', {
    p_date_from: filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00Z`).toISOString() : null,
    p_date_to: filters.dateTo ? new Date(`${filters.dateTo}T23:59:59Z`).toISOString() : null,
    p_region_code: filters.regionCode || null,
    p_district: filters.district?.trim() || null,
    p_age_group: filters.ageGroup || null,
    p_sex: filters.sex || null,
    p_level: filters.level || null,
  });

  if (error) {
    throw new Error(`Admin ma'lumotlarini yuklashda xato: ${error.message}`);
  }

  let rows = ((data ?? []) as AdminDatasetRow[]).map((r) => ({
    ...r,
    stti_score: r.stti_score === null ? null : Number(r.stti_score),
    pct_physical_activity: r.pct_physical_activity === null ? null : Number(r.pct_physical_activity),
    pct_nutrition: r.pct_nutrition === null ? null : Number(r.pct_nutrition),
    pct_sleep: r.pct_sleep === null ? null : Number(r.pct_sleep),
    pct_harmful_habits: r.pct_harmful_habits === null ? null : Number(r.pct_harmful_habits),
    pct_mental_wellbeing: r.pct_mental_wellbeing === null ? null : Number(r.pct_mental_wellbeing),
    pct_motivation: r.pct_motivation === null ? null : Number(r.pct_motivation),
  }));

  // Client-side secondary precision filters (age bounds & specific question answer code)
  if (filters.minAge) {
    const minA = Number(filters.minAge);
    if (Number.isFinite(minA)) rows = rows.filter((r) => r.age >= minA);
  }
  if (filters.maxAge) {
    const maxA = Number(filters.maxAge);
    if (Number.isFinite(maxA)) rows = rows.filter((r) => r.age <= maxA);
  }
  if (filters.questionVar && filters.answerCode !== '' && filters.answerCode !== undefined) {
    const code = Number(filters.answerCode);
    if (Number.isFinite(code)) {
      rows = rows.filter((r) => r.answers?.[filters.questionVar!]?.spss_code === code);
    }
  }

  return rows;
}

export async function fetchAllMethodologyVersions(): Promise<MethodologyVersionRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('methodology_versions')
    .select('*')
    .order('version_number', { ascending: false });
  if (error) throw new Error(`Metodika versiyalarini yuklashda xato: ${error.message}`);
  return (data ?? []) as MethodologyVersionRow[];
}

export async function fetchMethodologyVersionFull(versionId: number): Promise<{
  version: MethodologyVersionRow;
  questions: QuestionWithOptions[];
  recommendations: RecommendationRow[];
}> {
  const supabase = getSupabaseClient();
  const [
    { data: mv, error: mvErr },
    { data: qs, error: qErr },
    { data: opts, error: oErr },
    { data: recs, error: rErr },
  ] = await Promise.all([
    supabase.from('methodology_versions').select('*').eq('id', versionId).single(),
    supabase
      .from('questions')
      .select('*')
      .eq('methodology_version_id', versionId)
      .order('display_order', { ascending: true }),
    supabase
      .from('answer_options')
      .select('*')
      .eq('methodology_version_id', versionId)
      .order('display_order', { ascending: true }),
    supabase
      .from('recommendations')
      .select('*')
      .eq('methodology_version_id', versionId)
      .order('sort_order', { ascending: true }),
  ]);

  if (mvErr || !mv) throw new Error(mvErr?.message ?? 'Versiya topilmadi');
  if (qErr) throw new Error(qErr.message);
  if (oErr) throw new Error(oErr.message);
  if (rErr) throw new Error(rErr.message);

  const byQ = new Map<number, AnswerOptionRow[]>();
  for (const o of (opts ?? []) as AnswerOptionRow[]) {
    const list = byQ.get(o.question_id) ?? [];
    list.push({ ...o, score: o.score === null ? null : Number(o.score) });
    byQ.set(o.question_id, list);
  }

  return {
    version: mv as MethodologyVersionRow,
    questions: ((qs ?? []) as QuestionRow[]).map((q) => ({
      ...q,
      weight: Number(q.weight),
      max_score: Number(q.max_score),
      answer_options: byQ.get(q.id) ?? [],
    })),
    recommendations: (recs ?? []) as RecommendationRow[],
  };
}

export async function publishMethodologyVersion(payload: {
  labelUz: string;
  notesUz: string;
  thresholds: MethodologyVersionRow['thresholds'];
  completenessRules: MethodologyVersionRow['completeness_rules'];
  ageScoringRules: MethodologyVersionRow['age_scoring_rules'];
  minorConsentConfig: MethodologyVersionRow['minor_consent_config'];
  questions: QuestionWithOptions[];
  recommendations: RecommendationRow[];
}): Promise<MethodologyVersionRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('admin_publish_methodology_version', {
    p_label_uz: payload.labelUz,
    p_notes_uz: payload.notesUz,
    p_thresholds: payload.thresholds,
    p_completeness_rules: payload.completenessRules,
    p_age_scoring_rules: payload.ageScoringRules,
    p_minor_consent_config: payload.minorConsentConfig,
    p_questions: payload.questions,
    p_recommendations: payload.recommendations,
    p_plan_templates: null,
  });

  if (error || !data) {
    throw new Error(`Yangi metodika versiyasini nashr etishda xato: ${error?.message ?? ''}`);
  }
  return data as MethodologyVersionRow;
}

export async function fetchAdminAuditLogs(limit = 100): Promise<AdminAuditLogRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('admin_audit_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Audit jurnalini yuklashda xato: ${error.message}`);
  return (data ?? []) as AdminAuditLogRow[];
}

export async function fetchResearchReports(): Promise<ResearchReportRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('research_reports')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(`Hisobotlarni yuklashda xato: ${error.message}`);
  return (data ?? []) as ResearchReportRow[];
}

export async function generateResearchReport(
  reportType: ResearchReportRow['report_type'],
): Promise<ResearchReportRow> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('admin_generate_research_report', {
    p_report_type: reportType,
    p_period_end: new Date().toISOString(),
    p_mode: 'manual',
  });
  if (error || !data) {
    throw new Error(`Hisobot yaratishda xato: ${error?.message ?? ''}`);
  }
  return data as ResearchReportRow;
}

export async function recomputeSessionAsAdmin(sessionId: number): Promise<unknown> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('admin_recompute_session', {
    p_session_id: sessionId,
  });
  if (error) throw new Error(`Sessiyani qayta hisoblashda xato: ${error.message}`);
  return data;
}
