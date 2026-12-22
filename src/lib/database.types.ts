import type { DomainKey, SttiLevel, SttiThresholds } from '@shared/constants/domains';
import type { AgeGroupCode, RegionCode, SexValue } from '@shared/constants/regions';

export interface CompletenessRules {
  minTotalRatio: number;
  minDomainRatio: number;
}

export type AgeScoringMatrix = Record<string, Record<AgeGroupCode, Record<string, number>>>;

export interface MinorConsentConfig {
  required: boolean;
  minAge: number;
  adultAge: number;
  titleUz: string;
  bodyUz: string;
}

export interface MethodologyVersionRow {
  id: number;
  version_number: number;
  code: string;
  label_uz: string;
  status: 'draft' | 'active' | 'archived';
  thresholds: SttiThresholds;
  completeness_rules: CompletenessRules;
  age_scoring_rules: AgeScoringMatrix;
  minor_consent_config: MinorConsentConfig;
  notes_uz: string | null;
  created_by: number | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserProfileRow {
  id: string;
  anonymous_code: string;
  is_anonymous: boolean;
  created_at: string;
  updated_at: string;
}

export interface DemographicsRow {
  id: number;
  user_id: string;
  age: number;
  age_group: AgeGroupCode;
  age_group_code: number;
  sex: SexValue;
  sex_code: number;
  region_code: RegionCode;
  region_num: number;
  district: string | null;
  research_consent: boolean;
  consent_version: string;
  consent_given_at: string;
  is_minor: boolean;
  guardian_consent_given: boolean;
  guardian_role: 'ota' | 'ona' | 'qonuniy_vakil' | null;
  guardian_consent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuestionRow {
  id: number;
  methodology_version_id: number;
  question_number: number;
  variable_name: string;
  domain: DomainKey;
  domain_order: number;
  text_uz: string;
  methodological_note_uz: string;
  is_sensitive: boolean;
  allow_skip: boolean;
  is_age_adjusted: boolean;
  weight: number;
  max_score: number;
  display_order: number;
}

export interface AnswerOptionRow {
  id: number;
  methodology_version_id: number;
  question_id: number;
  option_code: number;
  label_uz: string;
  score: number | null;
  is_prefer_not_to_answer: boolean;
  display_order: number;
}

export interface QuestionWithOptions extends QuestionRow {
  answer_options: AnswerOptionRow[];
}

export interface TestSessionRow {
  id: number;
  user_id: string;
  demographics_id: number;
  methodology_version_id: number;
  status: 'in_progress' | 'completed' | 'abandoned';
  current_step: number;
  started_at: string;
  completed_at: string | null;
  last_saved_at: string;
  created_at: string;
  updated_at: string;
}

export interface UserAnswerRow {
  id: number;
  session_id: number;
  user_id: string;
  question_id: number;
  answer_option_id: number | null;
  is_skipped: boolean;
  is_prefer_not_to_answer: boolean;
  resolved_score: number | null;
  spss_value_code: number;
  answered_at: string;
  updated_at: string;
}

export interface DomainCompletenessEntry {
  answered: number;
  total: number;
  skipped: number;
  preferNotToAnswer: number;
  ratio: number;
  sufficient: boolean;
}

export interface DiagnosticResultRow {
  id: number;
  session_id: number;
  user_id: string;
  methodology_version_id: number;
  stti_score: number | null;
  level: SttiLevel;
  level_code: number;
  completeness_status: 'complete' | 'renormalized' | 'incomplete';
  answered_count: number;
  total_questions: number;
  skipped_count: number;
  prefer_not_to_answer_count: number;
  pct_physical_activity: number | null;
  pct_nutrition: number | null;
  pct_sleep: number | null;
  pct_harmful_habits: number | null;
  pct_mental_wellbeing: number | null;
  pct_motivation: number | null;
  domain_scores: Record<DomainKey, number | null>;
  domain_percentages: Record<DomainKey, number | null>;
  domain_completeness: Record<DomainKey, DomainCompletenessEntry>;
  lowest_domains: DomainKey[];
  medical_disclaimer_uz: string;
  engine_version: string;
  computed_at: string;
}

export interface RecommendationRow {
  id: number;
  methodology_version_id: number;
  scope: 'general' | 'domain';
  domain: DomainKey;
  target_level: 'all' | 'high' | 'medium' | 'needs_attention';
  age_group: AgeGroupCode | null;
  title_uz: string;
  body_uz: string;
  action_tips_uz: string[];
  medical_note_uz: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface PlanTaskItem {
  taskKey: string;
  textUz: string;
  domain?: DomainKey;
}

export interface WeeklyPlanDay {
  dayNumber: number;
  titleUz: string;
  goalUz: string;
  exerciseUz: string;
  nutritionUz: string;
  restSleepUz: string;
  tasks: PlanTaskItem[];
  expectedResultUz: string;
  safetyNoteUz: string;
}

export interface WeeklyPlanRow {
  id: number;
  session_id: number;
  result_id: number;
  user_id: string;
  methodology_version_id: number;
  priority_domains: DomainKey[];
  adapted_age_group: AgeGroupCode;
  adapted_fitness_tier: 'low' | 'moderate' | 'high';
  medical_disclaimer_uz: string;
  days: WeeklyPlanDay[];
  created_at: string;
}

export interface MonthlyPlanWeek {
  weekNumber: number;
  titleUz: string;
  goalUz: string;
  exerciseUz: string;
  nutritionUz: string;
  restSleepUz: string;
  tasks: PlanTaskItem[];
  expectedResultUz: string;
  safetyNoteUz: string;
}

export interface MonthlyPlanRow {
  id: number;
  session_id: number;
  result_id: number;
  user_id: string;
  methodology_version_id: number;
  priority_domains: DomainKey[];
  adapted_age_group: AgeGroupCode;
  adapted_fitness_tier: 'low' | 'moderate' | 'high';
  medical_disclaimer_uz: string;
  weeks: MonthlyPlanWeek[];
  created_at: string;
}

export interface PlanTaskProgressRow {
  id: number;
  user_id: string;
  session_id: number;
  plan_type: 'weekly' | 'monthly';
  plan_id: number;
  day_or_week: number;
  task_key: string;
  is_completed: boolean;
  completed_at: string | null;
}

export interface AdminUserRow {
  id: number;
  auth_user_id: string;
  role: 'super_admin' | 'research_admin' | 'analyst';
  display_label: string;
  is_active: boolean;
  mfa_enforced: boolean;
  created_at: string;
}

export interface ResearchReportRow {
  id: number;
  report_type: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
  period_start: string;
  period_end: string;
  previous_period_start: string;
  previous_period_end: string;
  status: 'ready' | 'failed';
  respondent_count: number;
  metrics_snapshot: Record<string, unknown>;
  comparison_snapshot: Record<string, unknown>;
  summary_uz: string;
  generation_mode: 'scheduled' | 'manual';
  generated_by: number | null;
  created_at: string;
}

export interface AdminAuditLogRow {
  id: number;
  admin_user_id: number | null;
  auth_user_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  methodology_version_id: number | null;
  diff_before: Record<string, unknown> | null;
  diff_after: Record<string, unknown> | null;
  created_at: string;
}
