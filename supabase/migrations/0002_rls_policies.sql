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
