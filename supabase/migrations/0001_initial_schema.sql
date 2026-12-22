-- =============================================================================
-- Migration 0001: Initial Schema — "Sog'lom turmush tarzi" Platform
-- PostgreSQL 17 / Supabase
-- Designed for strict versioning, zero PII, RLS isolation, and SPSS/R/Python
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS private;

-- -----------------------------------------------------------------------------
-- Utility functions (immutable / security invoker with explicit search_path)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_anonymous_code()
RETURNS text
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
  SELECT 'STT-' || to_char(now() AT TIME ZONE 'UTC', 'YYYY') || '-' ||
         upper(substring(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 6));
$$;

-- -----------------------------------------------------------------------------
-- 1. admin_users (Server-verified admin registry — NEVER use user_metadata)
-- -----------------------------------------------------------------------------
CREATE TABLE public.admin_users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  auth_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('super_admin', 'research_admin', 'analyst')),
  display_label text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  mfa_enforced boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX admin_users_auth_active_idx ON public.admin_users (auth_user_id) WHERE is_active = true;

CREATE TRIGGER trg_admin_users_updated_at
  BEFORE UPDATE ON public.admin_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. methodology_versions (Immutable versioned snapshots of methodology)
-- -----------------------------------------------------------------------------
CREATE TABLE public.methodology_versions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  version_number integer NOT NULL UNIQUE CHECK (version_number > 0),
  code text NOT NULL UNIQUE,
  label_uz text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  thresholds jsonb NOT NULL DEFAULT '{"highMin": 80, "mediumMin": 50}'::jsonb,
  completeness_rules jsonb NOT NULL DEFAULT '{"minTotalRatio": 0.70, "minDomainRatio": 0.50}'::jsonb,
  age_scoring_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  minor_consent_config jsonb NOT NULL DEFAULT '{"required": true, "minAge": 15, "adultAge": 18, "titleUz": "Ota-ona yoki qonuniy vakil roziligi", "bodyUz": "18 yoshga to''lmagan ishtirokchi testdan o''tishi uchun ota-ona yoki qonuniy vakilning xabardor roziligi talab etiladi."}'::jsonb,
  notes_uz text,
  created_by bigint REFERENCES public.admin_users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Guarantee at most ONE active methodology version at any moment
CREATE UNIQUE INDEX methodology_versions_single_active_idx
  ON public.methodology_versions (status)
  WHERE status = 'active';

CREATE INDEX methodology_versions_created_by_idx ON public.methodology_versions (created_by);

CREATE TRIGGER trg_methodology_versions_updated_at
  BEFORE UPDATE ON public.methodology_versions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. users (Respondent anonymous profile — ZERO PII: no name, no phone)
-- -----------------------------------------------------------------------------
CREATE TABLE public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  anonymous_code text NOT NULL UNIQUE DEFAULT public.generate_anonymous_code(),
  is_anonymous boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. demographics (SPSS/R/Python numeric-coded anonymous demographics)
-- -----------------------------------------------------------------------------
CREATE TABLE public.demographics (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  age smallint NOT NULL CHECK (age >= 10 AND age <= 120),
  age_group text NOT NULL CHECK (age_group IN ('15-18', '19-25', '26-35', '36-45', '46-60', '60+')),
  age_group_code smallint NOT NULL CHECK (age_group_code BETWEEN 1 AND 6),
  sex text NOT NULL CHECK (sex IN ('male', 'female', 'prefer_not_to_say')),
  sex_code smallint NOT NULL CHECK (sex_code IN (1, 2, 9)),
  region_code text NOT NULL CHECK (
    region_code IN ('QR','AN','BU','FA','JI','XO','NA','NV','QA','SA','SI','SU','TO','TS')
  ),
  region_num smallint NOT NULL CHECK (region_num BETWEEN 1 AND 14),
  district text,
  research_consent boolean NOT NULL CHECK (research_consent = true),
  consent_version text NOT NULL DEFAULT '1.0',
  consent_given_at timestamptz NOT NULL DEFAULT now(),
  is_minor boolean NOT NULL DEFAULT false,
  guardian_consent_given boolean NOT NULL DEFAULT false,
  guardian_role text CHECK (guardian_role IS NULL OR guardian_role IN ('ota', 'ona', 'qonuniy_vakil')),
  guardian_consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT demographics_minor_guardian_chk CHECK (
    (guardian_consent_given = false AND guardian_role IS NULL)
    OR (guardian_consent_given = true AND guardian_role IS NOT NULL AND guardian_consent_at IS NOT NULL)
  )
);

CREATE INDEX demographics_user_id_idx ON public.demographics (user_id);
CREATE INDEX demographics_region_age_sex_idx ON public.demographics (region_code, age_group_code, sex_code);
CREATE INDEX demographics_created_at_idx ON public.demographics (created_at);

CREATE TRIGGER trg_demographics_updated_at
  BEFORE UPDATE ON public.demographics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. questions (Versioned per methodology_version_id, stable SPSS var names)
-- -----------------------------------------------------------------------------
CREATE TABLE public.questions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  methodology_version_id bigint NOT NULL REFERENCES public.methodology_versions(id) ON DELETE CASCADE,
  question_number smallint NOT NULL CHECK (question_number > 0),
  variable_name text NOT NULL CHECK (variable_name ~ '^[a-z][a-z0-9_]{1,62}$'),
  domain text NOT NULL CHECK (
    domain IN ('physical_activity', 'nutrition', 'sleep', 'harmful_habits', 'mental_wellbeing', 'motivation')
  ),
  domain_order smallint NOT NULL CHECK (domain_order BETWEEN 1 AND 6),
  text_uz text NOT NULL,
  methodological_note_uz text NOT NULL,
  is_sensitive boolean NOT NULL DEFAULT false,
  allow_skip boolean NOT NULL DEFAULT true,
  is_age_adjusted boolean NOT NULL DEFAULT false,
  weight numeric(6,3) NOT NULL DEFAULT 1.000 CHECK (weight > 0),
  max_score numeric(6,2) NOT NULL DEFAULT 5.00 CHECK (max_score > 0),
  display_order smallint NOT NULL CHECK (display_order > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT questions_version_var_uniq UNIQUE (methodology_version_id, variable_name),
  CONSTRAINT questions_version_num_uniq UNIQUE (methodology_version_id, question_number),
  CONSTRAINT questions_version_order_uniq UNIQUE (methodology_version_id, display_order)
);

CREATE INDEX questions_methodology_version_idx ON public.questions (methodology_version_id, display_order);
CREATE INDEX questions_domain_idx ON public.questions (methodology_version_id, domain);

-- -----------------------------------------------------------------------------
-- 6. answer_options (Score nullable; prefer_not_to_answer strictly score=NULL)
-- -----------------------------------------------------------------------------
CREATE TABLE public.answer_options (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  methodology_version_id bigint NOT NULL REFERENCES public.methodology_versions(id) ON DELETE CASCADE,
  question_id bigint NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  option_code smallint NOT NULL,
  label_uz text NOT NULL,
  score numeric(6,2),
  is_prefer_not_to_answer boolean NOT NULL DEFAULT false,
  display_order smallint NOT NULL CHECK (display_order > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT answer_options_question_code_uniq UNIQUE (question_id, option_code),
  CONSTRAINT answer_options_prefer_not_null_score_chk CHECK (
    (is_prefer_not_to_answer = true AND score IS NULL AND option_code = 99)
    OR (is_prefer_not_to_answer = false AND (score IS NULL OR score >= 0))
  )
);

CREATE INDEX answer_options_question_idx ON public.answer_options (question_id, display_order);
CREATE INDEX answer_options_version_idx ON public.answer_options (methodology_version_id);

-- -----------------------------------------------------------------------------
-- 7. test_sessions (Bound immutably to the methodology_version_id used at start)
-- -----------------------------------------------------------------------------
CREATE TABLE public.test_sessions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  demographics_id bigint NOT NULL REFERENCES public.demographics(id) ON DELETE RESTRICT,
  methodology_version_id bigint NOT NULL REFERENCES public.methodology_versions(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  current_step smallint NOT NULL DEFAULT 1 CHECK (current_step >= 1),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  last_saved_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX test_sessions_user_id_idx ON public.test_sessions (user_id, created_at DESC);
CREATE INDEX test_sessions_demographics_id_idx ON public.test_sessions (demographics_id);
CREATE INDEX test_sessions_methodology_version_idx ON public.test_sessions (methodology_version_id);
CREATE INDEX test_sessions_status_completed_idx ON public.test_sessions (status, completed_at DESC);

CREATE TRIGGER trg_test_sessions_updated_at
  BEFORE UPDATE ON public.test_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. user_answers (Autosaved per question; NULL score for skipped/refused)
-- -----------------------------------------------------------------------------
CREATE TABLE public.user_answers (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id bigint NOT NULL REFERENCES public.test_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  question_id bigint NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  answer_option_id bigint REFERENCES public.answer_options(id) ON DELETE RESTRICT,
  is_skipped boolean NOT NULL DEFAULT false,
  is_prefer_not_to_answer boolean NOT NULL DEFAULT false,
  resolved_score numeric(6,2),
  spss_value_code smallint NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_answers_session_question_uniq UNIQUE (session_id, question_id),
  CONSTRAINT user_answers_state_chk CHECK (
    (is_skipped = true AND answer_option_id IS NULL AND is_prefer_not_to_answer = false AND spss_value_code = 98 AND resolved_score IS NULL)
    OR (is_skipped = false AND is_prefer_not_to_answer = true AND answer_option_id IS NOT NULL AND spss_value_code = 99 AND resolved_score IS NULL)
    OR (is_skipped = false AND is_prefer_not_to_answer = false AND answer_option_id IS NOT NULL AND spss_value_code NOT IN (98, 99))
  )
);

CREATE INDEX user_answers_session_id_idx ON public.user_answers (session_id);
CREATE INDEX user_answers_user_id_idx ON public.user_answers (user_id);
CREATE INDEX user_answers_question_id_idx ON public.user_answers (question_id);
CREATE INDEX user_answers_option_id_idx ON public.user_answers (answer_option_id);

CREATE TRIGGER trg_user_answers_updated_at
  BEFORE UPDATE ON public.user_answers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Guard: prevent client JWT roles from forging authoritative resolved_score
CREATE OR REPLACE FUNCTION public.guard_user_answer_score()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    NEW.resolved_score := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_user_answers_guard_score
  BEFORE INSERT OR UPDATE ON public.user_answers
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_answer_score();

-- -----------------------------------------------------------------------------
-- 9. diagnostic_results (Backend-computed STTI, domains, completeness)
-- -----------------------------------------------------------------------------
CREATE TABLE public.diagnostic_results (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id bigint NOT NULL UNIQUE REFERENCES public.test_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  methodology_version_id bigint NOT NULL REFERENCES public.methodology_versions(id) ON DELETE RESTRICT,
  stti_score numeric(5,2) CHECK (stti_score IS NULL OR (stti_score >= 0 AND stti_score <= 100)),
  level text NOT NULL CHECK (level IN ('high', 'medium', 'needs_attention', 'incomplete')),
  level_code smallint NOT NULL CHECK (level_code IN (0, 1, 2, 3)),
  completeness_status text NOT NULL CHECK (completeness_status IN ('complete', 'renormalized', 'incomplete')),
  answered_count smallint NOT NULL CHECK (answered_count >= 0),
  total_questions smallint NOT NULL CHECK (total_questions > 0),
  skipped_count smallint NOT NULL DEFAULT 0 CHECK (skipped_count >= 0),
  prefer_not_to_answer_count smallint NOT NULL DEFAULT 0 CHECK (prefer_not_to_answer_count >= 0),
  -- Tidy numeric domain percentages for direct SQL/SPSS/R/Python queries
  pct_physical_activity numeric(5,2),
  pct_nutrition numeric(5,2),
  pct_sleep numeric(5,2),
  pct_harmful_habits numeric(5,2),
  pct_mental_wellbeing numeric(5,2),
  pct_motivation numeric(5,2),
  domain_scores jsonb NOT NULL,
  domain_percentages jsonb NOT NULL,
  domain_completeness jsonb NOT NULL,
  lowest_domains text[] NOT NULL DEFAULT '{}',
  medical_disclaimer_uz text NOT NULL,
  engine_version text NOT NULL DEFAULT '1.0.0',
  computed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX diagnostic_results_user_id_idx ON public.diagnostic_results (user_id, computed_at DESC);
CREATE INDEX diagnostic_results_version_idx ON public.diagnostic_results (methodology_version_id);
CREATE INDEX diagnostic_results_level_computed_idx ON public.diagnostic_results (level, computed_at DESC);

-- -----------------------------------------------------------------------------
-- 10. recommendations (DB-driven, versioned, admin-editable templates)
-- -----------------------------------------------------------------------------
CREATE TABLE public.recommendations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  methodology_version_id bigint NOT NULL REFERENCES public.methodology_versions(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('general', 'domain')),
  domain text NOT NULL CHECK (
    domain IN ('physical_activity', 'nutrition', 'sleep', 'harmful_habits', 'mental_wellbeing', 'motivation')
  ),
  target_level text NOT NULL CHECK (target_level IN ('all', 'high', 'medium', 'needs_attention')),
  age_group text CHECK (age_group IS NULL OR age_group IN ('15-18', '19-25', '26-35', '36-45', '46-60', '60+')),
  title_uz text NOT NULL,
  body_uz text NOT NULL,
  action_tips_uz jsonb NOT NULL DEFAULT '[]'::jsonb,
  medical_note_uz text,
  sort_order smallint NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX recommendations_version_lookup_idx
  ON public.recommendations (methodology_version_id, scope, domain, target_level)
  WHERE is_active = true;

CREATE TRIGGER trg_recommendations_updated_at
  BEFORE UPDATE ON public.recommendations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. plan_templates (DB-driven templates for 7-day & 30-day plans)
-- -----------------------------------------------------------------------------
CREATE TABLE public.plan_templates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  methodology_version_id bigint NOT NULL REFERENCES public.methodology_versions(id) ON DELETE CASCADE,
  plan_type text NOT NULL CHECK (plan_type IN ('weekly', 'monthly')),
  domain text CHECK (
    domain IS NULL OR domain IN ('physical_activity', 'nutrition', 'sleep', 'harmful_habits', 'mental_wellbeing', 'motivation')
  ),
  fitness_tier text NOT NULL DEFAULT 'all' CHECK (fitness_tier IN ('all', 'low', 'moderate', 'high')),
  age_band text NOT NULL DEFAULT 'all' CHECK (age_band IN ('all', 'youth', 'adult', 'senior')),
  day_or_week_number smallint NOT NULL CHECK (day_or_week_number BETWEEN 1 AND 7),
  title_uz text NOT NULL,
  goal_uz text NOT NULL,
  exercise_uz text NOT NULL,
  nutrition_uz text NOT NULL,
  rest_sleep_uz text NOT NULL,
  tasks_uz jsonb NOT NULL DEFAULT '[]'::jsonb,
  expected_result_uz text NOT NULL,
  safety_note_uz text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX plan_templates_version_type_idx
  ON public.plan_templates (methodology_version_id, plan_type, day_or_week_number)
  WHERE is_active = true;

CREATE TRIGGER trg_plan_templates_updated_at
  BEFORE UPDATE ON public.plan_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 12. weekly_plans (Generated 7-day personalized plan per diagnostic result)
-- -----------------------------------------------------------------------------
CREATE TABLE public.weekly_plans (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id bigint NOT NULL UNIQUE REFERENCES public.test_sessions(id) ON DELETE CASCADE,
  result_id bigint NOT NULL UNIQUE REFERENCES public.diagnostic_results(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  methodology_version_id bigint NOT NULL REFERENCES public.methodology_versions(id) ON DELETE RESTRICT,
  priority_domains text[] NOT NULL DEFAULT '{}',
  adapted_age_group text NOT NULL,
  adapted_fitness_tier text NOT NULL CHECK (adapted_fitness_tier IN ('low', 'moderate', 'high')),
  medical_disclaimer_uz text NOT NULL,
  days jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX weekly_plans_user_id_idx ON public.weekly_plans (user_id, created_at DESC);
CREATE INDEX weekly_plans_version_idx ON public.weekly_plans (methodology_version_id);

CREATE TRIGGER trg_weekly_plans_updated_at
  BEFORE UPDATE ON public.weekly_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 13. monthly_plans (Generated 30-day / 4-week personalized plan)
-- -----------------------------------------------------------------------------
CREATE TABLE public.monthly_plans (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id bigint NOT NULL UNIQUE REFERENCES public.test_sessions(id) ON DELETE CASCADE,
  result_id bigint NOT NULL UNIQUE REFERENCES public.diagnostic_results(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  methodology_version_id bigint NOT NULL REFERENCES public.methodology_versions(id) ON DELETE RESTRICT,
  priority_domains text[] NOT NULL DEFAULT '{}',
  adapted_age_group text NOT NULL,
  adapted_fitness_tier text NOT NULL CHECK (adapted_fitness_tier IN ('low', 'moderate', 'high')),
  medical_disclaimer_uz text NOT NULL,
  weeks jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX monthly_plans_user_id_idx ON public.monthly_plans (user_id, created_at DESC);
CREATE INDEX monthly_plans_version_idx ON public.monthly_plans (methodology_version_id);

CREATE TRIGGER trg_monthly_plans_updated_at
  BEFORE UPDATE ON public.monthly_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 14. plan_task_progress (Persisted task checkboxes for 7-day & 30-day plans)
-- -----------------------------------------------------------------------------
CREATE TABLE public.plan_task_progress (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  session_id bigint NOT NULL REFERENCES public.test_sessions(id) ON DELETE CASCADE,
  plan_type text NOT NULL CHECK (plan_type IN ('weekly', 'monthly')),
  plan_id bigint NOT NULL,
  day_or_week smallint NOT NULL CHECK (day_or_week BETWEEN 1 AND 7),
  task_key text NOT NULL,
  is_completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plan_task_progress_uniq UNIQUE (plan_type, plan_id, task_key)
);

CREATE INDEX plan_task_progress_user_session_idx ON public.plan_task_progress (user_id, session_id, plan_type);

CREATE TRIGGER trg_plan_task_progress_updated_at
  BEFORE UPDATE ON public.plan_task_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 15. research_reports (Automated periodic & manual admin reports)
-- -----------------------------------------------------------------------------
CREATE TABLE public.research_reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_type text NOT NULL CHECK (report_type IN ('daily', 'weekly', 'monthly', 'quarterly', 'annual')),
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  previous_period_start timestamptz NOT NULL,
  previous_period_end timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'failed')),
  respondent_count integer NOT NULL DEFAULT 0 CHECK (respondent_count >= 0),
  metrics_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  comparison_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary_uz text NOT NULL,
  generation_mode text NOT NULL DEFAULT 'manual' CHECK (generation_mode IN ('scheduled', 'manual')),
  generated_by bigint REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT research_reports_period_chk CHECK (period_end > period_start)
);

CREATE INDEX research_reports_type_period_idx ON public.research_reports (report_type, period_end DESC);
CREATE INDEX research_reports_generated_by_idx ON public.research_reports (generated_by);

-- -----------------------------------------------------------------------------
-- 16. admin_audit_log (Append-only immutable audit trail)
-- -----------------------------------------------------------------------------
CREATE TABLE public.admin_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_user_id bigint REFERENCES public.admin_users(id) ON DELETE SET NULL,
  auth_user_id uuid NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  methodology_version_id bigint REFERENCES public.methodology_versions(id) ON DELETE SET NULL,
  diff_before jsonb,
  diff_after jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX admin_audit_log_created_at_idx ON public.admin_audit_log (created_at DESC);
CREATE INDEX admin_audit_log_admin_user_idx ON public.admin_audit_log (admin_user_id);
CREATE INDEX admin_audit_log_version_idx ON public.admin_audit_log (methodology_version_id);

-- -----------------------------------------------------------------------------
-- Private rate-limiting table (non-exposed schema, Edge Functions only)
-- -----------------------------------------------------------------------------
CREATE TABLE private.rate_limit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bucket_key text NOT NULL,
  endpoint text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX rate_limit_events_bucket_time_idx
  ON private.rate_limit_events (bucket_key, endpoint, created_at DESC);
