-- =============================================================================
-- Migration 0001: Initial Schema â€” "Sog'lom turmush tarzi" Platform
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
-- 1. admin_users (Server-verified admin registry â€” NEVER use user_metadata)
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
-- 3. users (Respondent anonymous profile â€” ZERO PII: no name, no phone)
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


-- =============================================================================
-- Migration 0002: Row Level Security (RLS) & Server-Verified Admin Helpers
-- Rules:
--   1. RLS enabled on EVERY table in public (and private is unexposed).
--   2. NEVER trust user_metadata or client flags; admin rights come strictly
--      from public.admin_users verified against auth.uid() & non-anonymous JWT.
--   3. Wrap auth.uid() in (select auth.uid()) for per-statement caching.
--   4. Always specify TO role and include both USING and WITH CHECK on UPDATE.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Private server-verified admin check helpers (non-exposed schema)
-- -----------------------------------------------------------------------------
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
    AND EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.auth_user_id = (SELECT auth.uid())
        AND au.is_active = true
    );
$$;

CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (SELECT auth.uid()) IS NOT NULL
    AND COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
    AND EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.auth_user_id = (SELECT auth.uid())
        AND au.is_active = true
        AND au.role = 'super_admin'
    );
$$;

REVOKE ALL ON FUNCTION private.is_active_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_active_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION private.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_super_admin() TO authenticated, service_role;

-- Protect private rate limit table strictly for service_role
ALTER TABLE private.rate_limit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.rate_limit_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA private TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA private TO service_role;

-- -----------------------------------------------------------------------------
-- Explicit least-privilege table grants on public schema
-- -----------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Public read-only methodology catalog for anon & authenticated
GRANT SELECT ON TABLE
  public.methodology_versions,
  public.questions,
  public.answer_options,
  public.recommendations,
  public.plan_templates
TO anon, authenticated;

-- Authenticated user-owned read/write tables (strictly filtered by RLS below)
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.users,
  public.demographics,
  public.test_sessions,
  public.user_answers,
  public.plan_task_progress
TO authenticated;

-- Authenticated read-only tables (written exclusively by backend Edge Functions)
GRANT SELECT ON TABLE
  public.diagnostic_results,
  public.weekly_plans,
  public.monthly_plans,
  public.admin_users,
  public.research_reports,
  public.admin_audit_log
TO authenticated;

-- Sequence usage for identity columns on user-writable tables
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- -----------------------------------------------------------------------------
-- Enable RLS on ALL 16 public tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.methodology_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demographics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diagnostic_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_task_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- POLICIES
-- =============================================================================

-- 1. admin_users: admins read own record; super_admin reads all
CREATE POLICY admin_users_select_self_or_super
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (
    auth_user_id = (SELECT auth.uid())
    OR (SELECT private.is_super_admin())
  );

-- 2. methodology_versions: anon reads active; authenticated reads active/archived (published catalog); admins read all (incl. drafts)
CREATE POLICY methodology_versions_select_anon
  ON public.methodology_versions FOR SELECT
  TO anon
  USING (status = 'active');

CREATE POLICY methodology_versions_select_authenticated
  ON public.methodology_versions FOR SELECT
  TO authenticated
  USING (
    status IN ('active', 'archived')
    OR (SELECT private.is_active_admin())
  );

-- 3. users: strictly own row; admins read all
CREATE POLICY users_select_own_or_admin
  ON public.users FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT private.is_active_admin())
  );

CREATE POLICY users_insert_own
  ON public.users FOR INSERT
  TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY users_update_own
  ON public.users FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- 4. demographics: strictly own rows; admins read all
CREATE POLICY demographics_select_own_or_admin
  ON public.demographics FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_active_admin())
  );

CREATE POLICY demographics_insert_own
  ON public.demographics FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY demographics_update_own
  ON public.demographics FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- 5. questions: anon reads active; authenticated reads active/archived (for historical sessions); admin reads all
CREATE POLICY questions_select_anon
  ON public.questions FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = questions.methodology_version_id AND mv.status = 'active'
    )
  );

CREATE POLICY questions_select_authenticated
  ON public.questions FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin())
    OR EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = questions.methodology_version_id AND mv.status IN ('active', 'archived')
    )
  );

-- 6. answer_options: same visibility as questions
CREATE POLICY answer_options_select_anon
  ON public.answer_options FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = answer_options.methodology_version_id AND mv.status = 'active'
    )
  );

CREATE POLICY answer_options_select_authenticated
  ON public.answer_options FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin())
    OR EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = answer_options.methodology_version_id AND mv.status IN ('active', 'archived')
    )
  );

-- 7. test_sessions: strictly own rows; admins read all
CREATE POLICY test_sessions_select_own_or_admin
  ON public.test_sessions FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_active_admin())
  );

CREATE POLICY test_sessions_insert_own
  ON public.test_sessions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'in_progress'
    AND EXISTS (
      SELECT 1 FROM public.demographics d
      WHERE d.id = demographics_id AND d.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = methodology_version_id AND mv.status = 'active'
    )
  );

CREATE POLICY test_sessions_update_own_in_progress
  ON public.test_sessions FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND status = 'in_progress'
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status IN ('in_progress', 'abandoned')
  );

-- 8. user_answers: strictly own rows; writable only while session is in_progress
CREATE POLICY user_answers_select_own_or_admin
  ON public.user_answers FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_active_admin())
  );

CREATE POLICY user_answers_insert_own_in_progress
  ON public.user_answers FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.test_sessions ts
      WHERE ts.id = session_id
        AND ts.user_id = (SELECT auth.uid())
        AND ts.status = 'in_progress'
    )
  );

CREATE POLICY user_answers_update_own_in_progress
  ON public.user_answers FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.test_sessions ts
      WHERE ts.id = session_id
        AND ts.user_id = (SELECT auth.uid())
        AND ts.status = 'in_progress'
    )
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.test_sessions ts
      WHERE ts.id = session_id
        AND ts.user_id = (SELECT auth.uid())
        AND ts.status = 'in_progress'
    )
  );

-- 9. diagnostic_results: read-only for own user & admin (writes strictly via backend)
CREATE POLICY diagnostic_results_select_own_or_admin
  ON public.diagnostic_results FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_active_admin())
  );

-- 10. recommendations: active readable by anon; active/archived by authenticated; all by admin
CREATE POLICY recommendations_select_anon
  ON public.recommendations FOR SELECT
  TO anon
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = recommendations.methodology_version_id AND mv.status = 'active'
    )
  );

CREATE POLICY recommendations_select_authenticated
  ON public.recommendations FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin())
    OR (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.methodology_versions mv
        WHERE mv.id = recommendations.methodology_version_id AND mv.status IN ('active', 'archived')
      )
    )
  );

-- 11. plan_templates: same visibility as recommendations
CREATE POLICY plan_templates_select_anon
  ON public.plan_templates FOR SELECT
  TO anon
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = plan_templates.methodology_version_id AND mv.status = 'active'
    )
  );

CREATE POLICY plan_templates_select_authenticated
  ON public.plan_templates FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin())
    OR (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.methodology_versions mv
        WHERE mv.id = plan_templates.methodology_version_id AND mv.status = 'active'
      )
    )
  );

-- 12. weekly_plans: read-only for own user & admin (writes strictly via backend)
CREATE POLICY weekly_plans_select_own_or_admin
  ON public.weekly_plans FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_active_admin())
  );

-- 13. monthly_plans: read-only for own user & admin (writes strictly via backend)
CREATE POLICY monthly_plans_select_own_or_admin
  ON public.monthly_plans FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_active_admin())
  );

-- 14. plan_task_progress: strictly own tasks read/write; admin read
CREATE POLICY plan_task_progress_select_own_or_admin
  ON public.plan_task_progress FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT private.is_active_admin())
  );

CREATE POLICY plan_task_progress_insert_own
  ON public.plan_task_progress FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.test_sessions ts
      WHERE ts.id = session_id AND ts.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY plan_task_progress_update_own
  ON public.plan_task_progress FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- 15. research_reports: admins only
CREATE POLICY research_reports_select_admin_only
  ON public.research_reports FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_admin()));

-- 16. admin_audit_log: admins read-only (append-only via service_role)
CREATE POLICY admin_audit_log_select_admin_only
  ON public.admin_audit_log FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_admin()));


-- =============================================================================
-- Migration 0003: Seed Methodology v1.0 (ONLY methodology, ZERO fake user data)
-- Single source of truth: docs/SPEC.md
-- =============================================================================

DO $$
DECLARE
  v_id bigint;
  q_id bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM public.methodology_versions WHERE version_number = 1) THEN
    RETURN;
  END IF;

  -- 1. Methodology Version 1.0
  INSERT INTO public.methodology_versions (
    version_number,
    code,
    label_uz,
    status,
    thresholds,
    completeness_rules,
    age_scoring_rules,
    minor_consent_config,
    notes_uz,
    published_at
  ) VALUES (
    1,
    'v1.0',
    'STTI Metodikasi v1.0 (Mualliflik qoralamasi)',
    'active',
    '{"highMin": 80, "mediumMin": 50}'::jsonb,
    '{"minTotalRatio": 0.70, "minDomainRatio": 0.50}'::jsonb,
    '{
      "q10_sleep_duration": {
        "15-18": {"1": 0, "2": 1, "3": 3, "4": 4, "5": 5, "6": 5, "7": 2},
        "19-25": {"1": 0, "2": 2, "3": 4, "4": 5, "5": 5, "6": 3, "7": 1},
        "26-35": {"1": 0, "2": 2, "3": 4, "4": 5, "5": 5, "6": 3, "7": 1},
        "36-45": {"1": 0, "2": 2, "3": 4, "4": 5, "5": 5, "6": 3, "7": 1},
        "46-60": {"1": 0, "2": 2, "3": 4, "4": 5, "5": 4, "6": 2, "7": 1},
        "60+":   {"1": 0, "2": 2, "3": 4, "4": 5, "5": 4, "6": 2, "7": 1}
      }
    }'::jsonb,
    '{
      "required": true,
      "minAge": 15,
      "adultAge": 18,
      "titleUz": "Ota-ona yoki qonuniy vakil roziligi",
      "bodyUz": "18 yoshga to''lmagan ishtirokchi ushbu anonim so''rovnomada qatnashishi uchun ota-ona yoki qonuniy vakil shartlar bilan tanishib, rozilik tasdig''ini belgilashi lozim. Vakilning ismi yoki telefon raqami olinmaydi."
    }'::jsonb,
    'Boshlang''ich v1.0 metodikasi: 6 yo''nalish, 20 ta savol, maksimal 100 ball. Ekspert validatsiyasi va pilot tadqiqot talab qilinadi.',
    now()
  )
  RETURNING id INTO v_id;

  -- ===========================================================================
  -- DOMAIN 1: Jismoniy faollik (physical_activity) â€” Q1..Q5 (max 25)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 1, 'q01_weekly_exercise', 'physical_activity', 1,
    'Haftada necha kun kamida 30 daqiqa davomida o''rtacha yoki yuqori jismoniy mashqlar (yugurish, tez yurish, sport, badantarbiya) bilan shug''ullanasiz?',
    'JSST (WHO) haftasiga kamida 150 daqiqa o''rtacha jismoniy faollikni tavsiya etadi.',
    false, true, false, 1.000, 5.00, 1)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har kuni yoki haftada 5â€“7 kun', 5, false, 1),
    (v_id, q_id, 4, 'Haftada 3â€“4 kun', 4, false, 2),
    (v_id, q_id, 3, 'Haftada 2 kun', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 1 kun', 2, false, 4),
    (v_id, q_id, 0, 'Umuman shug''ullanmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 2, 'q02_daily_walking', 'physical_activity', 1,
    'Odatdagi bir kunda piyoda qancha vaqt yurasiz?',
    'Kundalik bazaviy aerob faollik va yurak-qon tomir tizimi yuklamasini baholaydi.',
    false, true, false, 1.000, 5.00, 2)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, '60 daqiqa va undan ko''p', 5, false, 1),
    (v_id, q_id, 4, '40â€“59 daqiqa', 4, false, 2),
    (v_id, q_id, 3, '20â€“39 daqiqa', 3, false, 3),
    (v_id, q_id, 2, '10â€“19 daqiqa', 2, false, 4),
    (v_id, q_id, 0, '10 daqiqadan kam', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 3, 'q03_sedentary_time', 'physical_activity', 1,
    'Kuniga o''rtacha necha soat o''tirgan holatda (ish, o''qish, kompyuter, televizor, transport) o''tkazasiz?',
    'Gipodinamiya xavfini (uzoq vaqt harakatsiz o''tirish) teskari shkala bo''yicha o''lchaydi.',
    false, true, false, 1.000, 5.00, 3)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, '4 soatdan kam', 5, false, 1),
    (v_id, q_id, 4, '4â€“6 soat', 4, false, 2),
    (v_id, q_id, 3, '6â€“8 soat', 3, false, 3),
    (v_id, q_id, 2, '8â€“10 soat', 2, false, 4),
    (v_id, q_id, 0, '10 soatdan ko''p', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 4, 'q04_strength_flexibility', 'physical_activity', 1,
    'Mushaklarni mustahkamlovchi (turnik, otjimaniya, trenajyor) yoki cho''zilish (stretching, ertalabki gimnastika) mashqlarini qanchalik tez-tez bajarasiz?',
    'Tayanch-harakat tizimi va mushak massasini saqlash bo''yicha haftalik chastotani baholaydi.',
    false, true, false, 1.000, 5.00, 4)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Haftada 3 marta va undan ko''p', 5, false, 1),
    (v_id, q_id, 4, 'Haftada 2 marta', 4, false, 2),
    (v_id, q_id, 3, 'Haftada 1 marta', 3, false, 3),
    (v_id, q_id, 2, 'Oyiga bir necha marta', 2, false, 4),
    (v_id, q_id, 0, 'Hech qachon bajarmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 5, 'q05_sport_participation', 'physical_activity', 1,
    'Biror sport turi, to''garak, fitnes zali yoki muntazam ochiq havodagi sport mashg''ulotlarida qatnashasizmi?',
    'Hududiy sport infratuzilmasidan foydalanish va tizimli sport bilan shug''ullanish darajasini aks ettiradi.',
    false, true, false, 1.000, 5.00, 5)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Ha, muntazam (haftasiga 3+ marta)', 5, false, 1),
    (v_id, q_id, 4, 'Ha, haftada 1â€“2 marta', 4, false, 2),
    (v_id, q_id, 3, 'Vaqti-vaqti bilan (mavsumiy yoki oyiga 1â€“3 marta)', 3, false, 3),
    (v_id, q_id, 2, 'Hozircha yo''q, lekin yaqin oyda boshlashni rejalashtirganman', 2, false, 4),
    (v_id, q_id, 0, 'Yo''q, umuman qatnashmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 2: Ovqatlanish madaniyati (nutrition) â€” Q6..Q9 (max 20)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 6, 'q06_meal_regularity', 'nutrition', 2,
    'Kundalik ovqatlanish tartibingiz (nonushta, tushlik, kechki ovqatni o''z vaqtida iste''mol qilish) qanchalik muntazam?',
    'Metabolik marom va oshqozon-ichak tizimi salomatligi uchun ovqatlanish muntazamligini baholaydi.',
    false, true, false, 1.000, 5.00, 6)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har kuni muntazam (nonushta va asosiy ovqatlar o''z vaqtida)', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha muntazam (haftasiga 5â€“6 kun)', 4, false, 2),
    (v_id, q_id, 3, 'O''rtacha (ba''zan nonushta yoki tushlik o''tkazib yuboriladi)', 3, false, 3),
    (v_id, q_id, 2, 'Tartibsiz (ko''pincha kuniga 1â€“2 marta yoki kechqurun ko''p ovqatlanaman)', 2, false, 4),
    (v_id, q_id, 0, 'Umuman tartib yo''q', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 7, 'q07_fruits_vegetables', 'nutrition', 2,
    'Kunlik taomnomangizda yangi meva, sabzavot va ko''katlar qancha miqdorda bo''ladi?',
    'JSST kuniga kamida 400 g (taxminan 4â€“5 porsiya) meva-sabzavot iste''molini tavsiya qiladi.',
    false, true, false, 1.000, 5.00, 7)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har kuni 4â€“5 porsiya va undan ko''p', 5, false, 1),
    (v_id, q_id, 4, 'Har kuni 2â€“3 porsiya', 4, false, 2),
    (v_id, q_id, 3, 'Kuniga 1 porsiya yoki haftada 4â€“5 kun', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 1â€“3 kun', 2, false, 4),
    (v_id, q_id, 0, 'Deyarli iste''mol qilmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 8, 'q08_water_intake', 'nutrition', 2,
    'Kuniga o''rtacha qancha toza ichimlik suvi ichasiz (choy, qahva va gazli ichimliklardan tashqari)?',
    'Gidratatsiya darajasi va suv ichish odatini baholaydi.',
    false, true, false, 1.000, 5.00, 8)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, '2 litr va undan ko''p (8+ stakan)', 5, false, 1),
    (v_id, q_id, 4, '1,5 â€“ 2 litr (6â€“7 stakan)', 4, false, 2),
    (v_id, q_id, 3, '1 â€“ 1,5 litr (4â€“5 stakan)', 3, false, 3),
    (v_id, q_id, 2, '0,5 â€“ 1 litr (2â€“3 stakan)', 2, false, 4),
    (v_id, q_id, 0, '0,5 litrdan kam', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 9, 'q09_fastfood_sugar', 'nutrition', 2,
    'Fastfud, qovurilgan yog''li taomlar, shirin gazli ichimliklar va ortiqcha shakarli mahsulotlarni qanchalik tez-tez iste''mol qilasiz?',
    'Trans-yog''lar, oddiy shakar va tuz yuklamasini teskari shkala bo''yicha o''lchaydi.',
    false, true, false, 1.000, 5.00, 9)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Deyarli hech qachon (oyiga 1â€“2 martadan kam)', 5, false, 1),
    (v_id, q_id, 4, 'Kamdan-kam (haftada 1 martadan kam)', 4, false, 2),
    (v_id, q_id, 3, 'Haftada 1â€“2 marta', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 3â€“5 marta', 2, false, 4),
    (v_id, q_id, 0, 'Har kuni yoki kuniga bir necha marta', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 3: Uyqu sifati va rejimi (sleep) â€” Q10..Q12 (max 15)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 10, 'q10_sleep_duration', 'sleep', 3,
    'Bir kecha-kunduzda o''rtacha necha soat uxlaysiz?',
    'Uyqu davomiyligi yoshga bog''liq fiziologik normaga (NSF/JSST tavsiyalari asosida) muvofiq yosh guruhlari jadvali orqali baholanadi.',
    false, true, true, 1.000, 5.00, 10)
  RETURNING id INTO q_id;
  -- Default score column holds adult baseline; authoritative score uses methodology_versions.age_scoring_rules
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 1, '5 soatdan kam', 0, false, 1),
    (v_id, q_id, 2, '5â€“6 soat', 2, false, 2),
    (v_id, q_id, 3, '6â€“7 soat', 4, false, 3),
    (v_id, q_id, 4, '7â€“8 soat', 5, false, 4),
    (v_id, q_id, 5, '8â€“9 soat', 5, false, 5),
    (v_id, q_id, 6, '9â€“10 soat', 3, false, 6),
    (v_id, q_id, 7, '10 soatdan ko''p', 1, false, 7),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 8);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 11, 'q11_sleep_quality', 'sleep', 3,
    'Ertalab uyg''onganingizda o''zingizni qanchalik tetik va dam olgan his qilasiz?',
    'Uyquning subyektiv tiklovchi sifatini va uyqu buzilishlari belgilarini baholaydi.',
    false, true, false, 1.000, 5.00, 11)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har doim tetik va kuch-quvvatga to''la uyg''onaman', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha tetik uyg''onaman', 4, false, 2),
    (v_id, q_id, 3, 'Ba''zan charchoq bilan uyg''onaman', 3, false, 3),
    (v_id, q_id, 2, 'Ko''pincha uyqum to''ymagan va lanj holatda uyg''onaman', 2, false, 4),
    (v_id, q_id, 0, 'Deyarli har kuni kuchli charchoq bilan uyg''onaman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 12, 'q12_sleep_schedule', 'sleep', 3,
    'Uyquga yotish va uyg''onish vaqtingiz barqarormi (uxlashdan oldin telefon/ekrandan foydalanishni ham inobatga olgan holda)?',
    'Sirkadian ritm barqarorligi va uyqu gigiyenasini baholaydi.',
    false, true, false, 1.000, 5.00, 12)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Ha, har kuni deyarli bir vaqtda (soat 23:00 gacha) yotaman va ekransiz uxlayman', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha tartibga amal qilaman, dam olish kunlari biroz farq qiladi', 4, false, 2),
    (v_id, q_id, 3, 'O''rtacha, ko''pincha uxlashdan oldin telefon/ekranga qarayman', 3, false, 3),
    (v_id, q_id, 2, 'Ko''pincha yarim tundan keyin va turli vaqtlarda uxlayman', 2, false, 4),
    (v_id, q_id, 0, 'Uyqu tartibim mutlaqo yo''q (doimiy kech uxlash yoki uyqusizlik)', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 4: Zararli odatlar (harmful_habits) â€” Q13..Q15 (max 15)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 13, 'q13_tobacco_nicotine', 'harmful_habits', 4,
    'Tamaki mahsulotlari (sigaret, elektron sigaret/veyp, nosvoy, chilim) iste''mol qilasizmi?',
    'Nikotin va tamaki mahsulotlaridan foydalanish chastotasini baholaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 13)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Yo''q, umuman iste''mol qilmayman', 5, false, 1),
    (v_id, q_id, 4, 'Ilgari iste''mol qilganman, lekin hozir butunlay tashlaganman', 4, false, 2),
    (v_id, q_id, 3, 'Juda kamdan-kam (oyiga 1â€“2 marta)', 3, false, 3),
    (v_id, q_id, 2, 'Haftada bir necha marta', 2, false, 4),
    (v_id, q_id, 0, 'Har kuni iste''mol qilaman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 14, 'q14_alcohol_use', 'harmful_habits', 4,
    'Spirtli ichimliklarni qanchalik tez-tez iste''mol qilasiz?',
    'Alkogol iste''moli bilan bog''liq xavf darajasini baholaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 14)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Umuman iste''mol qilmayman', 5, false, 1),
    (v_id, q_id, 4, 'Yiliga bir necha marta (faqat bayram/marosimlarda, juda kam)', 4, false, 2),
    (v_id, q_id, 3, 'Oyiga 1â€“2 marta', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 1â€“2 marta', 2, false, 4),
    (v_id, q_id, 0, 'Haftada 3 marta va undan ko''p', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 15, 'q15_energy_drinks_stimulants', 'harmful_habits', 4,
    'Energetik ichimliklar, haddan tashqari ko''p kofein (kuniga 4+ finjon) yoki boshqa zararli stimulyatorlardan foydalanasizmi?',
    'Yurak-qon tomir va asab tizimiga ortiqcha yuklama beruvchi stimulyatorlar iste''molini o''lchaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 15)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Yo''q, umuman foydalanmayman', 5, false, 1),
    (v_id, q_id, 4, 'Juda kamdan-kam (oyiga 1â€“2 martadan kam)', 4, false, 2),
    (v_id, q_id, 3, 'Haftada 1â€“2 marta', 3, false, 3),
    (v_id, q_id, 2, 'Haftada 3â€“5 marta', 2, false, 4),
    (v_id, q_id, 0, 'Har kuni foydalanaman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 5: Ruhiy holat va kun tartibi (mental_wellbeing) â€” Q16..Q18 (max 15)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 16, 'q16_stress_level', 'mental_wellbeing', 5,
    'So''nggi 1 oy davomida kuchli stress, asabiylik yoki ruhiy zo''riqishni qanchalik tez-tez his qildingiz?',
    'Subyektiv stress darajasi va psixoemotsional yuklamani baholaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 16)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Deyarli hech qachon, o''zimni xotirjam his qilaman', 5, false, 1),
    (v_id, q_id, 4, 'Kamdan-kam, va tezda o''zimni qo''lga olaman', 4, false, 2),
    (v_id, q_id, 3, 'Ba''zan (haftada 1â€“2 marta)', 3, false, 3),
    (v_id, q_id, 2, 'Ko''pincha (haftada 3â€“5 marta)', 2, false, 4),
    (v_id, q_id, 0, 'Deyarli har kuni doimiy stress holatidaman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 17, 'q17_emotional_recovery', 'mental_wellbeing', 5,
    'Stress va charchoqni yengish uchun sog''lom usullardan (ochiq havoda sayr, nafas mashqlari, xobbi, yaqinlar bilan muloqot) foydalanasizmi?',
    'Psixologik tiklanish (coping) ko''nikmalari va ijtimoiy qo''llab-quvvatlash darajasini baholaydi (sezgir savol).',
    true, true, false, 1.000, 5.00, 17)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Ha, muntazam foydalanaman va bu menga yaxshi yordam beradi', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha foydalanaman', 4, false, 2),
    (v_id, q_id, 3, 'Ba''zan, vaqt topganimda', 3, false, 3),
    (v_id, q_id, 2, 'Kamdan-kam, odatda charchoqni ichimda saqlayman', 2, false, 4),
    (v_id, q_id, 0, 'Yo''q, dam olish va tiklanishga umuman vaqt ajratmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 18, 'q18_daily_routine_screen', 'mental_wellbeing', 5,
    'Ish/o''qish va dam olish o''rtasidagi muvozanatni hamda bo''sh vaqtdagi smartfon/ijtimoiy tarmoq vaqtini nazorat qila olasizmi?',
    'Kun tartibi intizomi va raqamli gigiyena muvozanatini o''lchaydi.',
    false, true, false, 1.000, 5.00, 18)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Ha, kun tartibim aniq va bo''sh vaqtimda ekranga 2 soatdan kam vaqt sarflayman', 5, false, 1),
    (v_id, q_id, 4, 'Ko''pincha muvozanatni saqlayman (bo''sh vaqtda ekran 2â€“3 soat)', 4, false, 2),
    (v_id, q_id, 3, 'O''rtacha (ba''zan ish/o''qish va ekran vaqti me''yoridan oshib ketadi)', 3, false, 3),
    (v_id, q_id, 2, 'Qiyin, bo''sh vaqtimning katta qismi telefonda o''tadi (4â€“6 soat)', 2, false, 4),
    (v_id, q_id, 0, 'Kun tartibi yo''q, dam olish va ekran vaqtini umuman nazorat qila olmayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- DOMAIN 6: Motivatsiya (motivation) â€” Q19..Q20 (max 10)
  -- ===========================================================================
  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 19, 'q19_change_readiness', 'motivation', 6,
    'Sog''lig''ingizni yaxshilash va sog''lom odatlarni (sport, to''g''ri ovqatlanish, uyqu rejimi) hayotingizga tatbiq etishga qanchalik tayyorsiz?',
    'Xulq-atvorni o''zgartirishga ichki tayyorlik (Transtheoretical Model asosida) darajasini baholaydi.',
    false, true, false, 1.000, 5.00, 19)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Allaqachon amal qilyapman va yanada rivojlantirishga tayyorman', 5, false, 1),
    (v_id, q_id, 4, 'Juda yuqori, bugunoq 7/30 kunlik rejani boshlashga tayyorman', 4, false, 2),
    (v_id, q_id, 3, 'Qiziqishim bor, kichik qadamlardan boshlab ko''rmoqchiman', 3, false, 3),
    (v_id, q_id, 2, 'O''ylab yuribman, lekin hozircha boshlashga qiynalyapman', 2, false, 4),
    (v_id, q_id, 0, 'Hozircha o''zgarish kiritish niyatim yo''q', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  INSERT INTO public.questions (methodology_version_id, question_number, variable_name, domain, domain_order, text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted, weight, max_score, display_order)
  VALUES (v_id, 20, 'q20_preventive_awareness', 'motivation', 6,
    'Profilaktik tibbiy ko''rikdan o''tish va sog''lom turmush tarzi haqida ishonchli ma''lumotlarga amal qilishga munosabatingiz qanday?',
    'Profilaktik tibbiy madaniyat va o''z salomatligiga mas''uliyat darajasini baholaydi.',
    false, true, false, 1.000, 5.00, 20)
  RETURNING id INTO q_id;
  INSERT INTO public.answer_options (methodology_version_id, question_id, option_code, label_uz, score, is_prefer_not_to_answer, display_order) VALUES
    (v_id, q_id, 5, 'Har yili profilaktik ko''rikdan o''taman va ilmiy asoslangan tavsiyalarga amal qilaman', 5, false, 1),
    (v_id, q_id, 4, '1â€“2 yilda bir ko''rikdan o''taman, salomatligimni kuzatib boraman', 4, false, 2),
    (v_id, q_id, 3, 'Faqat biror noqulaylik sezganda murojaat qilaman, lekin foydali ma''lumotlarni o''qiyman', 3, false, 3),
    (v_id, q_id, 2, 'Kamdan-kam e''tibor beraman', 2, false, 4),
    (v_id, q_id, 0, 'Umuman e''tibor bermayman va shifokorga bormayman', 0, false, 5),
    (v_id, q_id, 99, 'Javob berishni xohlamayman', NULL, true, 6);

  -- ===========================================================================
  -- RECOMMENDATIONS SEED: 6 General + 18 Domain Ã— Level (DB-driven, editable)
  -- ===========================================================================
  INSERT INTO public.recommendations (methodology_version_id, scope, domain, target_level, title_uz, body_uz, action_tips_uz, medical_note_uz, sort_order) VALUES
    -- General recommendations (6 areas)
    (v_id, 'general', 'physical_activity', 'all', 'Kundalik harakat â€” salomatlik poydevori',
      'Haftasiga kamida 150 daqiqa o''rtacha jismoniy faollik va har kuni piyoda yurish yurak-qon tomir va tayanch-harakat tizimini mustahkamlaydi.',
      '["Har 1 soat o''tirishdan so''ng 5 daqiqa turib yengil harakatlaning", "Lift o''rniga zinadan foydalaning", "Haftasiga 2 marta yengil kuch va cho''zilish mashqlarini qo''shing"]'::jsonb,
      'Yurak, qon bosimi yoki bo''g''im kasalliklaringiz bo''lsa, mashqlar yuklamasini shifokor bilan kelishing.', 1),
    (v_id, 'general', 'nutrition', 'all', 'Muvozanatli va muntazam ovqatlanish',
      'Meva-sabzavotlar, toza suv va muntazam ovqatlanish tartibi energiya darajasini barqaror saqlaydi va metabolik kasalliklar xavfini kamaytiradi.',
      '["Har ovqatda likopchangizning yarmini sabzavot va ko''katlar bilan to''ldiring", "Kuniga 6â€“8 stakan toza ichimlik suvi ichishni odat qiling", "Kechki ovqatni uxlashdan kamida 2â€“3 soat oldin iste''mol qiling"]'::jsonb,
      'Qandli diabet, buyrak yoki oshqozon-ichak kasalliklarida individual parhezni shifokor-diyetolog belgilaydi.', 2),
    (v_id, 'general', 'sleep', 'all', 'Sifatli va yoshga mos uyqu gigiyenasi',
      'Barqaror uyqu vaqti va yosh me''yoriga mos uyqu davomiyligi immunitet, xotira va ruhiy barqarorlikni tiklaydi.',
      '["Har kuni bir xil vaqtda yotish va uyg''onishga harakat qiling", "Uxlashdan 45 daqiqa oldin smartfon va televizorni o''chiring", "Yotoqxonani salqin, qorong''i va shamollatilgan holda saqlang"]'::jsonb,
      'Uzoq davom etuvchi uyqusizlik yoki xurrak/nafas to''xtashi belgilari bo''lsa, mutaxassisga murojaat qiling.', 3),
    (v_id, 'general', 'harmful_habits', 'all', 'Zararli odatlardan butunlay voz kechish',
      'Tamaki, veyp, nosvoy, alkogol va energetik ichimliklardan saqlanish uzoq umr va sog''lom kelajakning muhim omilidir.',
      '["Energetik ichimliklar o''rniga suv, ko''k choy yoki yangi mevalarni tanlang", "Tamaki yoki nikotindan qutulishda kunlik qo''zg''atuvchi holatlarni aniqlang", "Yaqinlaringizdan qo''llab-quvvatlash so''rang"]'::jsonb,
      'Nikotin yoki alkogolga kuchli qaramlik bo''lsa, narkolog yoki oilaviy shifokor yordamidan foydalaning.', 4),
    (v_id, 'general', 'mental_wellbeing', 'all', 'Stressni boshqarish va kun tartibi muvozanati',
      'Ruhiy osoyishtalik, ish va dam olish chegarasi hamda ekran vaqtini nazorat qilish charchoq va asabiylikni kamaytiradi.',
      '["Kuniga 5â€“10 daqiqa sekin va chuqur nafas mashqini bajaring", "Bo''sh vaqtingizda ijtimoiy tarmoqlarga kunlik limit qo''ying", "Haftasiga kamida bir marta tabiat qo''ynida yoki yaqinlar bilan jonli vaqt o''tkazing"]'::jsonb,
      'Uzoq muddatli tushkunlik, xavotir yoki kuchli ruhiy zo''riqishda psixolog yoki shifokorga murojaat qiling.', 5),
    (v_id, 'general', 'motivation', 'all', 'Kichik qadamlar orqali barqaror odatlar',
      'Muvaffaqiyat keskin cheklovlarda emas, balki har kuni bajariladigan kichik va tizimli odatlarda yotadi.',
      '["Bir vaqtda atigi 1â€“2 ta aniq kichik maqsad belgilang", "7 kunlik rejadagi vazifalarni har kecha belgilab boring", "Yilda 1 marta profilaktik tibbiy ko''rikdan o''tishni rejalashtiring"]'::jsonb,
      'Har qanday jiddiy o''zgarishni surunkali holatingizga moslab bosqichma-bosqich kiriting.', 6),

    -- Domain-specific: physical_activity
    (v_id, 'domain', 'physical_activity', 'needs_attention', 'Jismoniy faollikni xavfsiz va yumshoq boshlang',
      'Hozirgi jismoniy faollik darajangiz past. Keskin yuklama o''rniga kuniga 15â€“20 daqiqa sokin piyoda yurish va 5 daqiqalik bo''g''im mashqlaridan boshlash eng xavfsiz yo''ldir.',
      '["Birinchi haftada har kuni kamida 15â€“20 daqiqa ochiq havoda piyoda yuring", "Ertalab 5 daqiqa bo''yin, yelka va bel uchun yengil chigalyozdi qiling", "Har 60 daqiqa o''tirganda turib 2 daqiqa xona bo''ylab yuring"]'::jsonb,
      'Uzoq tanaffusdan so''ng jismoniy mashqni boshlashda yurak urishi va nafasga e''tibor bering; noqulaylik sezsangiz to''xtating va shifokor bilan maslahatlashing.', 10),
    (v_id, 'domain', 'physical_activity', 'medium', 'Jismoniy faollikni haftasiga 150 daqiqaga yetkazing',
      'Bazaviy harakatchanligingiz bor, endi uni muntazam tizimga solish va haftasiga 2 marta mushaklarni mustahkamlovchi mashqlar qo''shish yaxshi samara beradi.',
      '["Kunlik piyoda yurishni 35â€“45 daqiqaga oshiring", "Haftada 3 kun 30 daqiqalik faol mashg''ulot (tez yurish, yugurish yoki suzish) belgilang", "Haftada 2 marta 15 daqiqalik tana vazni bilan mashqlar bajaring"]'::jsonb,
      'Yuklamani haftasiga 10â€“15% dan ortiq oshirmang.', 11),
    (v_id, 'domain', 'physical_activity', 'high', 'Yuqori jismoniy faollikni muvozanatli saqlang',
      'Jismoniy faollik ko''rsatkichingiz a''lo darajada! Mushaklar tiklanishi, cho''zilish va haddan tashqari zo''riqishning oldini olishga e''tibor qarating.',
      '["Har mashg''ulotdan keyin 5â€“10 daqiqa cho''zilish (stretching) bajaring", "Haftasiga kamida 1â€“2 kun faol dam olish (yengil sayr) ajrating", "Mashq turlarini xilma-xil qilib (aerob + kuch + egiluvchanlik) davom eting"]'::jsonb,
      'Jarohatlarning oldini olish uchun qizib olish (warm-up) bosqichini o''tkazib yubormang.', 12),

    -- Domain-specific: nutrition
    (v_id, 'domain', 'nutrition', 'needs_attention', 'Ovqatlanish tartibi va suv rejimini tiklash',
      'Ovqatlanish madaniyati yo''nalishingiz ustuvor e''tibor talab qiladi. Nonushta qilish, toza suv ichish va fastfud/shakarli ichimliklarni bosqichma-bosqich kamaytirishdan boshlang.',
      '["Ertalab uyg''ongach 1 stakan iliq suv iching va yengil nonushta qiling", "Har kuni kamida 2 ta yangi meva yoki sabzavot salatini taomnomaga qo''shing", "Shirin gazli ichimliklar va fastfudni avval haftasiga 1â€“2 martagacha kamaytiring"]'::jsonb,
      'Oshqozon-ichak, qandli diabet yoki vazn bilan bog''liq muammolarda shifokor tavsiyasiga tayaning.', 20),
    (v_id, 'domain', 'nutrition', 'medium', 'Taomnomani meva-sabzavot va suv bilan boyiting',
      'Ovqatlanish odatlaringiz o''rtacha darajada. Meva-sabzavot porsiyalarini oshirish va kechki ovqatni yengillashtirish energiyangizni sezilarli oshiradi.',
      '["Kuniga kamida 1,5â€“2 litr toza suv ichish uchun eslatma qo''ying", "Tushlik va kechki ovqatda yangi sabzavot va ko''katlarni majburiy qo''shing", "Qovurilgan taomlarning bir qismini bug''da yoki pechda pishirilgan taomlarga almashtiring"]'::jsonb,
      'Kundalik tuz iste''molini 5 grammdan oshirmaslik tavsiya etiladi.', 21),
    (v_id, 'domain', 'nutrition', 'high', 'Sog''lom ovqatlanish madaniyatingizni saqlab qoling',
      'Ovqatlanish tartibingiz va mahsulot tanlovingiz juda yaxshi. Mavsumiy mahalliy meva-sabzavotlar va oqsil-kletchatka muvozanatini davom ettiring.',
      '["Mavsumiy mahalliy sabzavotlar, dukkaklilar va yong''oqlarni xilma-xil iste''mol qiling", "Suv ichish va muntazam ovqatlanish maromini dam olish kunlari ham saqlang", "Oila a''zolaringiz bilan sog''lom taom retseptlarini ulashing"]'::jsonb,
      'Profilaktik qon tahlillari (vitamin D, temir, glyukoza) orqali holatingizni yilda 1 marta tekshiring.', 22),

    -- Domain-specific: sleep
    (v_id, 'domain', 'sleep', 'needs_attention', 'Uyqu rejimi va sifatini tiklash â€” ustuvor qadam',
      'Uyqu davomiyligi yoki tartibingiz me''yordan chetga chiqqan. Barqaror yotish vaqti va ekransiz kechki tayyorgarlik 7 kun ichida sezilarli yaxshilanish beradi.',
      '["Yotish va uyg''onish vaqtingizni qat''iy belgilang (imkon qadar 23:00 gacha)", "Uxlashdan 1 soat oldin smartfonni boshqa joyga qo''ying", "Soat 16:00 dan keyin achchiq choy, qahva va kofeinli ichimliklarni cheklang"]'::jsonb,
      'Surunkali uyqusizlik 3 haftadan ortiq davom etsa, shifokor-somnolog yoki terapevtga murojaat qiling.', 30),
    (v_id, 'domain', 'sleep', 'medium', 'Uyqu gigiyenasini barqarorlashtiring',
      'Uyqu ko''rsatkichingiz o''rtacha, lekin dam olish kunlaridagi tartib buzilishi va kechki ekran vaqti tiklanish sifatini pasaytirishi mumkin.',
      '["Dam olish kunlari ham uyg''onish vaqtini 1 soatdan ortiq kechiktirmang", "Uxlashdan oldin xonani 10 daqiqa shamollating", "Kechki 15 daqiqa sokin kitob o''qish yoki nafas mashqini odat qiling"]'::jsonb,
      'Yosh guruhingizga mos uyqu soatini (o''smirlar 8â€“10, kattalar 7â€“9, 60+ 7â€“8 soat) mo''ljal qiling.', 31),
    (v_id, 'domain', 'sleep', 'high', 'Sifatli uyqu rejimingizni asrang',
      'Uyqu sifati va sirkadian ritmingiz a''lo darajada. Ushbu barqarorlik sog''lig''ingiz uchun kuchli tayanch bo''lib xizmat qiladi.',
      '["Hozirgi uyqu jadvalingiz va ekransiz kechki odatingizni saqlab qoling", "Stressli kunlarda ham uyqu soatini qisqartirmaslikka e''tibor bering"]'::jsonb,
      'Ertalabki quyosh nuri sirkadian ritmni yanada mustahkamlaydi.', 32),

    -- Domain-specific: harmful_habits
    (v_id, 'domain', 'harmful_habits', 'needs_attention', 'Zararli odatlarni kamaytirish va to''xtatish rejasi',
      'Tamaki, alkogol yoki energetik ichimliklar sog''lig''ingizga jiddiy xavf tug''dirmoqda. Kichik, aniq cheklovlar va mutaxassis ko''magi orqali ulardan xalos bo''lish mumkin.',
      '["Bugundan energetik ichimliklarni suv yoki ko''k choyga almashtiring", "Tamaki/nikotin iste''mol qilinadigan vaziyatlarni yozib chiqing va muqobil harakat (sayr, suv) tanlang", "Oilaviy shifokor yoki mutaxassis bilan bosqichma-bosqich tashlash rejasini tuzing"]'::jsonb,
      'Nikotin yoki alkogolga bog''liqlikda tibbiy maslahat jarayonni ancha oson va xavfsiz qiladi.', 40),
    (v_id, 'domain', 'harmful_habits', 'medium', 'Qolgan zararli odatlardan to''liq voz keching',
      'Vaqti-vaqti bilan uchraydigan zararli odatlarni butunlay to''xtatish yurak, uyqu va umumiy quvvatingizga tezda ijobiy ta''sir ko''rsatadi.',
      '["30 kunlik Â«zararli odatlarsiz sinovÂ» e''lon qiling", "Kofeinni kuniga 1â€“2 finjon bilan cheklang va kechqurun ichmang", "Bayram va davralarda alkogolsiz foydali ichimliklarni tanlang"]'::jsonb,
      'Tashlash davrida charchoq yoki asabiylik sezilsa, suv ichish va qisqa sayr yordam beradi.', 41),
    (v_id, 'domain', 'harmful_habits', 'high', 'Zararli odatlardan xoli turmush tarzi â€” katta yutuq',
      'Siz zararli odatlardan xolisiz! Bu ko''plab surunkali kasalliklarning oldini olishda eng katta ustunlikdir.',
      '["Passiv chekish (tutunli xonalar) muhitidan ham uzoqroq bo''ling", "Atrofdagilar va yoshlarga shaxsiy namunangiz bilan ijobiy ta''sir ko''rsating"]'::jsonb,
      'Sog''lom odatlaringizni saqlab qoling.', 42),

    -- Domain-specific: mental_wellbeing
    (v_id, 'domain', 'mental_wellbeing', 'needs_attention', 'Stress yuklamasini pasaytirish va raqamli dam olish',
      'Yuqori stress yoki tartibsiz kun tartibi ruhiy va jismoniy quvvatingizni tez sarflaydi. Har kuni qisqa tiklanish pauzalari va ekran cheklovi kiritish zarur.',
      '["Har kuni ertalab va kechqurun 5 daqiqa 4-4-6 chuqur nafas mashqini bajaring", "Smartfonda ijtimoiy tarmoqlarga kunlik vaqt chegarasi o''rnating", "Kun davomida 15 daqiqa telefonsiz ochiq havoda sokin sayr qiling"]'::jsonb,
      'Doimiy xavotir, uyqusizlik yoki ruhiy charchoq 2 haftadan ortiq davom etsa, psixolog yoki shifokor bilan maslahatlashing.', 50),
    (v_id, 'domain', 'mental_wellbeing', 'medium', 'Ish, dam olish va ekran vaqti muvozanatini kuchaytiring',
      'Ruhiy barqarorligingiz o''rtacha darajada. Dam olish soatlarini oldindan rejalashtirish va sog''lom tiklanish usullarini ko''paytirish samaradorligingizni oshiradi.',
      '["Ish/o''qish tugagandan so''ng 30 daqiqa Â«ekransiz o''tish vaqtiÂ» ajrating", "Haftasiga 2 marta sevimli xobbi yoki yaqinlar bilan uchrashuv rejalashtiring", "Kechki payt ertangi kun uchun 3 ta asosiy vazifani yozib qo''ying"]'::jsonb,
      'Jismoniy harakat va sifatli uyqu stress gormonlarini tabiiy ravishda kamaytiradi.', 51),
    (v_id, 'domain', 'mental_wellbeing', 'high', 'Ruhiy muvozanat va kun tartibingiz namuna',
      'Stressni sog''lom boshqarish va kun tartibini saqlash ko''nikmangiz yuqori darajada.',
      '["Hozirgi dam olish va raqamli gigiyena odatlaringizni davom ettiring", "Yuklama ortgan davrlarda ham nafas mashqi va sayrni qoldirmang"]'::jsonb,
      'Profilaktik dam olish uzoq muddatli charchoq (burnout) ning oldini oladi.', 52),

    -- Domain-specific: motivation
    (v_id, 'domain', 'motivation', 'needs_attention', 'Kichik va oson maqsaddan boshlang',
      'Katta rejalardan cho''chimang â€” eng oddiy bitta odatni (masalan, kuniga 10 daqiqa yurish yoki 1 stakan qo''shimcha suv) 7 kun davomida bajarish ichki ishonchni uyg''otadi.',
      '["Faqat bitta eng oson vazifani tanlab 7 kun ketma-ket bajaring", "Bajarilgan vazifalarni kabinetingizda belgilab boring", "Yiliga 1 marta bazaviy profilaktik ko''rikni taqvimga yozib qo''ying"]'::jsonb,
      'Sog''lig''ingizga kiritilgan har bir kichik e''tibor uzoq muddatda katta foyda beradi.', 60),
    (v_id, 'domain', 'motivation', 'medium', 'Qiziqishingizni tizimli 30 kunlik odatga aylantiring',
      'Sizda o''zgarishga tayyorlik mavjud. Endi uni aniq 7 kunlik va 30 kunlik jadval bilan mustahkamlash vaqti keldi.',
      '["7 kunlik rejani bugunoq boshlang va har kuni kamida 80% vazifani bajaring", "Do''stingiz yoki oila a''zongiz bilan birgalikda mashq/sayr qiling", "30 kundan keyin testni qayta topshirib o''sishni solishtiring"]'::jsonb,
      'Muntazam kuzatuv motivatsiyani yuqori saqlaydi.', 61),
    (v_id, 'domain', 'motivation', 'high', 'Yuqori motivatsiya va profilaktik madaniyat',
      'Sog''lig''ingizga mas''uliyatli yondashuvingiz yuqori! 30 kunlik rejani zaifroq domenlaringizni kuchaytirishga yo''naltiring.',
      '["Eng past ball olgan 1â€“3 yo''nalishga asosiy e''tiborni qarating", "Har 3 oyda STTI indeksingizni qayta tekshirib dinamikani kuzating"]'::jsonb,
      'Yillik profilaktik tibbiy ko''rik odatingizni saqlab qoling.', 62);

  -- ===========================================================================
  -- PLAN TEMPLATES SEED: 7-Day Weekly Plan (Days 1..7) + 30-Day Monthly Plan (Weeks 1..4)
  -- Stored in DB so admins can edit templates without code changes
  -- ===========================================================================
  INSERT INTO public.plan_templates (
    methodology_version_id, plan_type, domain, fitness_tier, age_band, day_or_week_number,
    title_uz, goal_uz, exercise_uz, nutrition_uz, rest_sleep_uz, tasks_uz, expected_result_uz, safety_note_uz
  ) VALUES
    -- 7-day base plan (Days 1..7)
    (v_id, 'weekly', NULL, 'all', 'all', 1,
      '1-kun: Boshlang''ich ritm va suv balansi',
      'Sog''lom odatlarni yumshoq boshlash va kundalik suv hamda piyoda yurish ritmini yo''lga qo''yish.',
      '20â€“30 daqiqa ochiq havoda o''rtacha sur''atda piyoda yurish + 5 daqiqa yengil bo''g''im chigalyozdisi.',
      'Ertalab 1 stakan toza suv, to''yimli nonushta va tushlikda yangi sabzavot salati qo''shing.',
      'Soat 22:30 gacha ekranlarni cheklab, yosh me''yoringizga mos uyqu soatini rejalashtiring.',
      '["Ertalab 1 stakan toza suv ichish", "Kamida 20 daqiqa piyoda yurish", "Tushlikka yangi sabzavot/ko''kat qo''shish", "Uxlashdan 45 daqiqa oldin telefonni qo''yib qo''yish"]'::jsonb,
      'Birinchi kun yakunida tana faollashadi va sog''lom tartibga psixologik tayyorlik shakllanadi.',
      'Surunkali kasallik yoki bo''g''im og''rig''i bo''lsa, yurish sur''atini qulay darajada saqlang.'),

    (v_id, 'weekly', NULL, 'all', 'all', 2,
      '2-kun: Harakatni faollashtirish va shakar cheklovi',
      'Uzoq o''tirishni qisqartirish hamda shirin gazli ichimlik va fastfudni foydali muqobilga almashtirish.',
      '10 daqiqa ertalabki gimnastika + kun davomida har 1 soatda 3 daqiqalik turib cho''zilish + 25 daqiqa yurish.',
      'Shirin ichimliklar o''rniga toza suv yoki shakar qo''shilmagan ko''k choy; kuniga 2 porsiya meva.',
      'Kun o''rtasida 5 daqiqa ko''zlarni dam oldirish va chuqur nafas mashqi; bir xil vaqtda uxlash.',
      '["Ertalab 10 daqiqa yengil badantarbiya", "Shirin gazli ichimlik va fastfuddan tiyilish", "Kuniga kamida 1,5 litr toza suv ichish", "5 daqiqa chuqur nafas mashqini bajarish"]'::jsonb,
      'Kun davomidagi lanjlik kamayadi va qon shakaridagi keskin tebranishlar pasayadi.',
      'Har qanday mashqda bosh aylanishi yoki og''riq sezilsa darhol to''xtang.'),

    (v_id, 'weekly', NULL, 'all', 'all', 3,
      '3-kun: Mushaklarni mustahkamlash va uyqu gigiyenasi',
      'Asosiy mushak guruhlarini yoshga mos xavfsiz mashqlar bilan faollashtirish va uyqu sifatini oshirish.',
      '15â€“20 daqiqa tana vazni bilan xavfsiz mashqlar (devorga tayanib/polga otjimaniya, yarim o''tirib-turish, cho''zilish) + 20 daqiqa sayr.',
      'Oqsilga boy nonushta (tuxum/tvorog/dukkakli), 3â€“4 porsiya meva-sabzavot, kechki ovqat uxlashdan 3 soat oldin.',
      'Soat 16:00 dan keyin kofein ichmaslik; yotoqxonani uxlashdan 10 daqiqa oldin shamollatish.',
      '["15 daqiqa yoshga mos mushak va cho''zilish mashqi", "Kechki ovqatni uxlashdan 2â€“3 soat oldin yeyish", "Soat 16:00 dan keyin kofeindan tiyilish", "Xonani shamollatib o''z vaqtida uxlash"]'::jsonb,
      'Mushak tonusi oshadi va ertalabki tetiklik sezilarli yaxshilanadi.',
      '60+ yoshdagilar va jismoniy tayyorgarligi past foydalanuvchilar mashqlarni stulga tayanib yumshoq bajaradi.'),

    (v_id, 'weekly', NULL, 'all', 'all', 4,
      '4-kun: Ruhiy tiklanish va raqamli gigiyena',
      'Stress darajasini pasaytirish, ekran vaqtini qisqartirish va ovqatlanish muntazamligini saqlash.',
      '30 daqiqa ochiq havoda sokin, telefonsiz sayr + 5 daqiqa yelka va bel cho''zilish mashqlari.',
      '3 ta asosiy ovqatni o''z vaqtida iste''mol qilish, tuz va qovurilgan yog''li taomlarni kamaytirish.',
      'Bo''sh vaqtda ijtimoiy tarmoqlarni 1â€“2 soatgacha cheklash; kechqurun sokin mutolaa yoki oilaviy suhbat.',
      '["30 daqiqa telefonsiz ochiq havoda sayr", "3 mahal asosiy ovqatni o''z vaqtida yeyish", "Bo''sh vaqtdagi ekran vaqtini cheklash", "Kechqurun 10 daqiqa stressni kamaytiruvchi mashg''ulot"]'::jsonb,
      'Asab tizimi dam oladi, diqqat va kayfiyat barqarorlashadi.',
      'Agar kuchli stress yoki uyqusizlik bo''lsa, mutaxassis maslahatini oling.'),

    (v_id, 'weekly', NULL, 'all', 'all', 5,
      '5-kun: Aerob faollik va vitaminli taomnoma',
      'Yurak-qon tomir chidamliligini oshirish va meva-sabzavot porsiyasini JSST me''yoriga yaqinlashtirish.',
      '30â€“40 daqiqa tez yurish, velosiped, suzish yoki yengil yugurish (suhbatlasha oladigan qulay nafas sur''atida).',
      'Kun davomida 4 porsiya meva-sabzavot va ko''katlar; kamida 6â€“8 stakan toza suv.',
      'Kechki ovqatdan keyin 10 daqiqa sekin yurish, so''ngra barqaror vaqtda ekransiz uxlash.',
      '["30+ daqiqa o''rtacha intensivlikda aerob harakat", "Kamida 4 porsiya meva va sabzavot iste''mol qilish", "6â€“8 stakan toza suv ichish", "Zararli odatlardan (tamaki/energetik) to''liq tiyilish"]'::jsonb,
      'Energiya darajasi ko''tariladi va jismoniy chidamlilik mustahkamlanadi.',
      'Yurak urishi haddan tashqari tezlashsa sur''atni pasaytiring.'),

    (v_id, 'weekly', NULL, 'all', 'all', 6,
      '6-kun: Faol dam olish va ijtimoiy qo''llab-quvvatlash',
      'Oila yoki do''stlar bilan faol dam olish orqali sog''lom turmush tarzidan zavq olish.',
      '40â€“50 daqiqa bog''da/tabiatda sayr, stol tennisi, badminton yoki sevimli xavfsiz harakatli mashg''ulot.',
      'Uyda tayyorlangan sog''lom taom (bug''da, qaynatilgan yoki dimlangan), shirinlik o''rniga meva va yong''oq.',
      'Dam olish kunida ham uyg''onish vaqtini 1 soatdan ortiq surmaslik; tushdan keyin qisqa sokin dam olish.',
      '["Oila/do''stlar bilan 40 daqiqa ochiq havoda faol vaqt", "Uyda tayyorlangan sog''lom va yengil taom iste''mol qilish", "Uyqu rejimini buzmaslik", "Hafta davomida o''zingizdagi ijobiy o''zgarishlarni qayd etish"]'::jsonb,
      'Sog''lom odatlar majburiyat emas, yoqimli turmush tarziga aylana boshlaydi.',
      'Ochiq havoda ob-havoga mos kiyining va suv olib yuring.'),

    (v_id, 'weekly', NULL, 'all', 'all', 7,
      '7-kun: Hafta sarhisobi va 30 kunlik rejaga o''tish',
      'Birinchi hafta natijalarini tahlil qilish, eng qiyin bo''lgan 1 odatni moslashtirish va tizimli 30 kunlik bosqichga tayyorlanish.',
      '20â€“30 daqiqa yengil sayr + 10 daqiqa butun tana uchun yumshoq cho''zilish (stretching).',
      'Keyingi hafta uchun meva, sabzavot va foydali mahsulotlar ro''yxatini tuzish; suv rejimini davom ettirish.',
      'To''liq tiklovchi uyqu va kelasi hafta uchun sokin kun tartibi jadvalini belgilash.',
      '["20â€“30 daqiqa sayr va 10 daqiqa cho''zilish", "Keyingi hafta uchun sog''lom mahsulotlar rejasini tuzish", "7 kunlik rejadagi barcha bajarilgan vazifalarni ko''rib chiqish", "30 kunlik rejaning 1-haftasiga tayyorlanish"]'::jsonb,
      '7 kunlik baza shakllanadi â€” kunlik tartib, suv, harakat va uyquda dastlabki barqarorlikka erishiladi.',
      'Sog''lig''ingizda biror noqulaylik sezsangiz, keyingi bosqichdan oldin shifokor bilan maslahatlashing.'),

    -- 30-day Monthly Plan (Weeks 1..4)
    (v_id, 'monthly', NULL, 'all', 'all', 1,
      '1-hafta: Bazaviy sog''lom odatlarni shakllantirish',
      'Kunlik suv rejimi, barqaror uyqu vaqti va minimal piyoda yurish odatini uzluksiz yo''lga qo''yish.',
      'Har kuni 20â€“30 daqiqa piyoda yurish va ertalab 5â€“10 daqiqa bo''g''imlarni qizdirish mashqlari.',
      'Nonushtani qoldirmaslik, kuniga kamida 1,5 litr suv ichish va har kuni 2+ porsiya meva-sabzavot qo''shish.',
      'Haftaning kamida 6 kunida belgilangan bir xil vaqtda yotish va uxlashdan 45 daqiqa oldin ekransiz qolish.',
      '["7 kun davomida nonushta va suv rejimini saqlash", "Kamida 5 kun 20â€“30 daqiqa piyoda yurish", "Kamida 5 kecha ekransiz uyqu gigiyenasiga amal qilish", "Eng past 3 yo''nalishdan 1 tasida kunlik kichik qadam qo''shish"]'::jsonb,
      'Birinchi hafta oxirida tanada barqaror kunlik marom va energiya o''sishi seziladi.',
      'Boshlang''ich yuklamani keskin oshirmang; surunkali kasalliklarda shifokor tavsiyasiga amal qiling.'),

    (v_id, 'monthly', NULL, 'all', 'all', 2,
      '2-hafta: Jismoniy faollikni bosqichma-bosqich oshirish',
      'Haftalik aerob faollikni 120â€“150 daqiqaga yaqinlashtirish, o''tirish vaqtini qisqartirish va mushak mashqlarini kiritish.',
      'Haftada 3â€“4 kun 30 daqiqalik faol yurish/sport + 2 kun 15 daqiqalik yoshga mos kuch va cho''zilish mashqlari.',
      'Mashq kunlarida yetarli suv va sifatli oqsil (dukkaklilar, baliq, tovuq, sut mahsulotlari) iste''mol qilish.',
      'Mashqlardan so''ng tiklanish uchun sifatli uyqu va har 1 soat o''tirganda 3 daqiqa harakat pauzasi.',
      '["Haftada 3â€“4 marta 30 daqiqalik faol mashg''ulot bajarish", "Haftada 2 marta yoshga mos mushak/cho''zilish mashqini bajarish", "Uzoq o''tirishda har soatda qisqa tanaffus qilish", "Hafta oxirida yurak va bo''g''im holatingizni baholash"]'::jsonb,
      'Chidamlilik, kayfiyat va kundalik ish qobiliyati sezilarli yaxshilanadi.',
      'Qon bosimi, yurak yoki umurtqa muammolari bo''lsa, faqat shifokor ruxsat etgan mashqlarni tanlang.'),

    (v_id, 'monthly', NULL, 'all', 'all', 3,
      '3-hafta: Ovqatlanish madaniyati, zararli odatlar va kun tartibi',
      'Taomnomani to''liq muvozanatlash, zararli odatlarni (fastfud, shakar, energetik, tamaki) cheklash va stressni boshqarish.',
      '2-haftadagi jismoniy faollik darajasini saqlab qolish (haftada 150 daqiqa atrofida).',
      'Kuniga 4 porsiya meva-sabzavot, 1,5â€“2 litr suv, kechki ovqatni yengillashtirish, fastfud va ortiqcha shakarni maksimal cheklash.',
      'Kuniga 10 daqiqa stressni tushiruvchi nafas/sayr amaliyoti va bo''sh vaqtdagi ekran vaqtini nazorat qilish.',
      '["Kamida 5 kun 3â€“4 porsiya meva-sabzavot iste''mol qilish", "Hafta davomida fastfud, gazli va energetik ichimliklardan voz kechish", "Har kuni 10 daqiqa ruhiy tiklanish (nafas/sayr) ajratish", "Bo''sh vaqtda smartfon vaqtini me''yorda ushlash"]'::jsonb,
      'Hazm tizimi, uyqu chuqurligi va ruhiy xotirjamlik sezilarli yaxshilanadi.',
      'Zararli odatlardan voz kechishda qiyinchilik tug''ilsa, oilaviy shifokordan yordam so''rang.'),

    (v_id, 'monthly', NULL, 'all', 'all', 4,
      '4-hafta: Natijalarni mustahkamlash va qayta baholash',
      '3 hafta davomida shakllangan sog''lom odatlarni doimiy turmush tarziga aylantirish va o''sishni o''lchash.',
      'Haftasiga 150+ daqiqa yoqimli va barqaror jismoniy faollik (aerob + kuch + egiluvchanlik muvozanati).',
      'Barqaror 3 mahal sog''lom taomnoma, suv rejimi va mavsumiy foydali mahsulotlar muvozanatini saqlash.',
      'Barqaror uyqu rejimi, hafta yakunida dam olish va yillik profilaktik tibbiy ko''rikni rejalashtirish.',
      '["Haftalik 150 daqiqa harakat rejasini to''liq yakunlash", "Uyqu, suv va meva-sabzavot odatlarini uzluksiz saqlash", "Yillik profilaktik tibbiy ko''rik sanasini belgilash", "30 kun yakunida STTI testini qayta topshirib natijani taqqoslash"]'::jsonb,
      '30 kun yakunida barqaror sog''lom odatlar tizimi shakllanadi va qayta testda real o''sishni ko''rish mumkin bo''ladi.',
      'Ushbu reja umumiy profilaktik qo''llanma bo''lib, tibbiy davolash o''rnini bosmaydi.');

  -- Domain-priority micro-modules for dynamic plan personalization (weekly & monthly)
  INSERT INTO public.plan_templates (
    methodology_version_id, plan_type, domain, fitness_tier, age_band, day_or_week_number,
    title_uz, goal_uz, exercise_uz, nutrition_uz, rest_sleep_uz, tasks_uz, expected_result_uz, safety_note_uz
  ) VALUES
    (v_id, 'weekly', 'physical_activity', 'all', 'all', 1,
      'Ustuvor fokus: Jismoniy faollik',
      'Kunlik qadam va harakat vaqtini bosqichma-bosqich oshirish.',
      'Har kuni qulay sur''atda qo''shimcha 10â€“15 daqiqa piyoda yurish va zinadan chiqish.',
      'Mashqdan oldin va keyin toza suv ichish.',
      'Har 60 daqiqa o''tirishdan so''ng 3 daqiqa tik turib yengil cho''zilish.',
      '["Kuniga qo''shimcha 10â€“15 daqiqa piyoda yurish", "Har soat o''tirishdan keyin 3 daqiqa harakat tanaffusi"]'::jsonb,
      'Gipodinamiya kamayadi va kunlik faollik oshadi.',
      'Bo''g''im yoki yurak muammolarida shifokor tavsiyasiga amal qiling.'),
    (v_id, 'weekly', 'nutrition', 'all', 'all', 1,
      'Ustuvor fokus: Ovqatlanish madaniyati',
      'Muntazam nonushta, suv balansi va meva-sabzavot ulushini oshirish.',
      'Ovqatdan 30 daqiqa o''tgach 10 daqiqa sekin sayr qilish.',
      'Har asosiy taomda sabzavot qo''shish, gazli shirin ichimlik va fastfudni cheklash.',
      'Kechki ovqatni uxlashdan kamida 2â€“3 soat oldin yakunlash.',
      '["Har kunlik taomnomaga kamida 3 porsiya meva-sabzavot qo''shish", "Shirin gazli ichimlik o''rniga toza suv ichish"]'::jsonb,
      'Metabolizm va kunlik energiya barqarorlashadi.',
      'Surunkali kasalliklarda shaxsiy parhezni shifokor bilan kelishing.'),
    (v_id, 'weekly', 'sleep', 'all', 'all', 1,
      'Ustuvor fokus: Uyqu sifati va rejimi',
      'Yoshga mos uyqu soatini ta''minlash va ekransiz uxlash odatini kiritish.',
      'Ertalabki yorug''likda 15 daqiqa yurish sirkadian ritmni sozlaydi.',
      'Soat 16:00 dan keyin kofein va og''ir yog''li taomlardan saqlanish.',
      'Uxlashdan 45â€“60 daqiqa oldin barcha ekranlarni o''chirib bir vaqtda yotish.',
      '["Har kecha belgilangan bir vaqtda yotish", "Uxlashdan 45 daqiqa oldin smartfonni qo''yib qo''yish"]'::jsonb,
      'Uyquga ketish osonlashadi va ertalab tetik uyg''onasiz.',
      'Surunkali uyqusizlikda shifokorga murojaat qiling.'),
    (v_id, 'weekly', 'harmful_habits', 'all', 'all', 1,
      'Ustuvor fokus: Zararli odatlardan voz kechish',
      'Tamaki, alkogol va energetik ichimliklar ta''sirini kamaytirish va to''xtatish.',
      'Zararli odat istagi paydo bo''lganda 5 daqiqa tez yurish yoki chuqur nafas olish.',
      'Energetik ichimlik o''rniga limonli suv yoki ko''k choy tanlash.',
      'Tetiklantiruvchi stimulyatorlar o''rniga yetarli tungi uyqu bilan quvvat tiklash.',
      '["Energetik va shirin stimulyatorlardan butunlay tiyilish", "Tamaki/alkogol qo''zg''atuvchilarini sog''lom odat bilan almashtirish"]'::jsonb,
      'Yurak-qon tomir va asab tizimi ortiqcha yuklamadan xalos bo''ladi.',
      'Kuchli qaramlikda mutaxassis shifokor ko''magidan foydalaning.'),
    (v_id, 'weekly', 'mental_wellbeing', 'all', 'all', 1,
      'Ustuvor fokus: Ruhiy holat va kun tartibi',
      'Stressni sog''lom tiklanish usullari bilan boshqarish va ekran gigiyenasini tiklash.',
      'Kuniga 15 daqiqa telefonsiz sokin sayr.',
      'Muntazam ovqatlanish va ortiqcha kofeinni kamaytirish asabiylikni pasaytiradi.',
      'Kuniga 5â€“10 daqiqa 4-4-6 chuqur nafas mashqi va bo''sh vaqtda ijtimoiy tarmoq limiti.',
      '["Kuniga 5â€“10 daqiqa chuqur nafas mashqi bajarish", "Bo''sh vaqtda smartfon vaqtiga aniq chegara qo''yish"]'::jsonb,
      'Ruhiy zo''riqish kamayadi va ichki xotirjamlik ortadi.',
      'Uzoq muddatli tushkunlik yoki xavotirda psixolog/shifokorga murojaat qiling.'),
    (v_id, 'weekly', 'motivation', 'all', 'all', 1,
      'Ustuvor fokus: Motivatsiya va profilaktika',
      'Kichik bajarilishi oson maqsadlar orqali ichki ishonch va muntazamlikni oshirish.',
      'O''zingizga yoqadigan eng yengil harakat turidan boshlang (10â€“15 daqiqa).',
      'Kuniga faqat bitta sog''lom ovqatlanish odatini tanlab 7 kun saqlang.',
      'Har kecha bajarilgan 1 ta foydali ishingizni belgilab o''zingizni rag''batlantiring.',
      '["Har kecha kabinetda bajarilgan vazifalarni belgilash", "Profilaktik tibbiy ko''rik uchun sana rejalashtirish"]'::jsonb,
      'Kichik g''alabalar barqaror motivatsiya yaratadi.',
      'O''zgarishlarni bosqichma-bosqich va xavfsiz sur''atda olib boring.');
END $$;

