-- =============================================================================
-- Migration 0004: Fix Cross-Table RLS Recursion + Backend Authoritative RPCs
-- Covers:
--   - RLS cycle fix (methodology_versions / questions / answer_options / recommendations)
--   - Rate limiting helper (private.check_rate_limit)
--   - Backend-only Scoring Engine + DB-Template 7/30-day Plan Generator (score_test_session)
--   - Server-verified Admin status, Analytics dataset, Methodology Versioning + Audit Log
--   - Automated & Manual Research Reports generator (admin_generate_research_report)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Fix Cross-Table RLS Recursion (remove test_sessions subquery cycle)
--    Published methodology catalog (active/archived) contains zero user PII;
--    unpublished drafts remain strictly admin-only.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS methodology_versions_select_authenticated ON public.methodology_versions;
CREATE POLICY methodology_versions_select_authenticated
  ON public.methodology_versions FOR SELECT
  TO authenticated
  USING (
    status IN ('active', 'archived')
    OR (SELECT private.is_active_admin())
  );

DROP POLICY IF EXISTS questions_select_authenticated ON public.questions;
CREATE POLICY questions_select_authenticated
  ON public.questions FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin())
    OR EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = questions.methodology_version_id
        AND mv.status IN ('active', 'archived')
    )
  );

DROP POLICY IF EXISTS answer_options_select_authenticated ON public.answer_options;
CREATE POLICY answer_options_select_authenticated
  ON public.answer_options FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin())
    OR EXISTS (
      SELECT 1 FROM public.methodology_versions mv
      WHERE mv.id = answer_options.methodology_version_id
        AND mv.status IN ('active', 'archived')
    )
  );

DROP POLICY IF EXISTS recommendations_select_authenticated ON public.recommendations;
CREATE POLICY recommendations_select_authenticated
  ON public.recommendations FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin())
    OR (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.methodology_versions mv
        WHERE mv.id = recommendations.methodology_version_id
          AND mv.status IN ('active', 'archived')
      )
    )
  );

DROP POLICY IF EXISTS plan_templates_select_authenticated ON public.plan_templates;
CREATE POLICY plan_templates_select_authenticated
  ON public.plan_templates FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin())
    OR (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.methodology_versions mv
        WHERE mv.id = plan_templates.methodology_version_id
          AND mv.status IN ('active', 'archived')
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Private rate-limiting helper (non-exposed schema)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.check_rate_limit(
  p_bucket_key text,
  p_endpoint text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  -- Prune expired events opportunistically
  DELETE FROM private.rate_limit_events
  WHERE created_at < now() - interval '24 hours';

  SELECT count(*) INTO v_count
  FROM private.rate_limit_events
  WHERE bucket_key = p_bucket_key
    AND endpoint = p_endpoint
    AND created_at >= now() - make_interval(secs => p_window_seconds);

  IF v_count >= p_max_requests THEN
    RETURN false;
  END IF;

  INSERT INTO private.rate_limit_events (bucket_key, endpoint)
  VALUES (p_bucket_key, p_endpoint);

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION private.check_rate_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.check_rate_limit(text, text, integer, integer) TO service_role;

-- -----------------------------------------------------------------------------
-- 3. Server-verified Admin Status Check (NEVER trusts user_metadata)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_anon boolean := COALESCE((SELECT (auth.jwt() ->> 'is_anonymous')::boolean), false);
  v_admin public.admin_users%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_is_anon THEN
    RETURN jsonb_build_object('is_admin', false, 'role', NULL, 'display_label', NULL, 'mfa_enforced', false);
  END IF;

  SELECT * INTO v_admin
  FROM public.admin_users
  WHERE auth_user_id = v_uid
    AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('is_admin', false, 'role', NULL, 'display_label', NULL, 'mfa_enforced', false);
  END IF;

  RETURN jsonb_build_object(
    'is_admin', true,
    'admin_id', v_admin.id,
    'role', v_admin.role,
    'display_label', v_admin.display_label,
    'mfa_enforced', v_admin.mfa_enforced
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_status() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. Backend Authoritative Scoring Engine + DB-Driven 7/30-day Plan Generator
--    Parity with shared/scoring/engine.ts & shared/plans/generator.ts
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.score_test_session(p_session_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_jwt_role text := COALESCE((SELECT auth.jwt() ->> 'role'), '');
  v_is_service boolean := (v_jwt_role = 'service_role');
  v_is_admin boolean := private.is_active_admin();
  v_session public.test_sessions%ROWTYPE;
  v_demo public.demographics%ROWTYPE;
  v_mv public.methodology_versions%ROWTYPE;

  v_high_min numeric;
  v_medium_min numeric;
  v_min_total_ratio numeric;
  v_min_domain_ratio numeric;

  v_domains text[] := ARRAY[
    'physical_activity', 'nutrition', 'sleep', 'harmful_habits', 'mental_wellbeing', 'motivation'
  ];
  v_domain_names jsonb := '{
    "physical_activity": "Jismoniy faollik",
    "nutrition": "Ovqatlanish",
    "sleep": "Uyqu",
    "harmful_habits": "Zararli odatlar",
    "mental_wellbeing": "Ruhiy holat",
    "motivation": "Motivatsiya"
  }'::jsonb;
  v_d text;
  v_q record;
  v_ans public.user_answers%ROWTYPE;
  v_opt public.answer_options%ROWTYPE;
  v_age_score_text text;
  v_resolved numeric;

  v_weighted_earned numeric;
  v_weighted_max_ans numeric;
  v_weighted_max_tot numeric;
  v_d_answered int;
  v_d_total int;
  v_d_skipped int;
  v_d_pnta int;
  v_d_ratio numeric;
  v_d_sufficient boolean;
  v_d_pct numeric;
  v_d_score numeric;

  v_total_questions int := 0;
  v_total_answered int := 0;
  v_total_skipped int := 0;
  v_total_pnta int := 0;
  v_any_domain_insufficient boolean := false;
  v_valid_score_sum numeric := 0;
  v_valid_max_sum numeric := 0;

  v_domain_scores jsonb := '{}'::jsonb;
  v_domain_pcts jsonb := '{}'::jsonb;
  v_domain_comp jsonb := '{}'::jsonb;
  v_completeness_status text;
  v_stti numeric;
  v_level text;
  v_level_code smallint;
  v_lowest_domains text[];

  v_disclaimer text := 'Diqqat! Ushbu test natijasi o''z-o''zini baholash vositasi bo''lib, tibbiy tashxis hisoblanmaydi. Surunkali kasalliklar, jarohatlar yoki sog''lig''ingiz bilan bog''liq shubhalar mavjud bo''lsa, har qanday jismoniy mashq yoki ovqatlanish rejasini boshlashdan oldin shifokor bilan maslahatlashing.';
  v_result public.diagnostic_results%ROWTYPE;

  -- Plan generation vars
  v_pa_pct numeric;
  v_fitness_tier text;
  v_age_band text;
  v_safety_prefix text := '';
  v_priority text[];
  v_weekly_days jsonb := '[]'::jsonb;
  v_monthly_weeks jsonb := '[]'::jsonb;
  v_day int;
  v_week int;
  v_focus_domain text;
  v_focus_name text;
  v_base_tpl public.plan_templates%ROWTYPE;
  v_overlay_tpl public.plan_templates%ROWTYPE;
  v_tasks jsonb;
  v_task_text text;
  v_idx int;
  v_exercise_adapt text;
  v_weekly_plan public.weekly_plans%ROWTYPE;
  v_monthly_plan public.monthly_plans%ROWTYPE;
BEGIN
  IF v_uid IS NULL AND NOT v_is_service THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_session FROM public.test_sessions WHERE id = p_session_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test sessiyasi topilmadi' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_is_service AND NOT v_is_admin AND v_session.user_id <> v_uid THEN
    RAISE EXCEPTION 'Ruxsat etilmagan: faqat o''z sessiyangizni hisoblashingiz mumkin' USING ERRCODE = '42501';
  END IF;

  -- Rate limit non-admin calls: max 25 per 10 minutes
  IF NOT v_is_service AND NOT v_is_admin THEN
    IF NOT private.check_rate_limit(v_uid::text, 'score_test_session', 25, 600) THEN
      RAISE EXCEPTION 'Juda ko''p so''rov yuborildi. Biroz kutib qayta urining.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  SELECT * INTO v_demo FROM public.demographics WHERE id = v_session.demographics_id;
  SELECT * INTO v_mv FROM public.methodology_versions WHERE id = v_session.methodology_version_id;

  v_high_min := COALESCE((v_mv.thresholds ->> 'highMin')::numeric, 80);
  v_medium_min := COALESCE((v_mv.thresholds ->> 'mediumMin')::numeric, 50);
  v_min_total_ratio := COALESCE((v_mv.completeness_rules ->> 'minTotalRatio')::numeric, 0.70);
  v_min_domain_ratio := COALESCE((v_mv.completeness_rules ->> 'minDomainRatio')::numeric, 0.50);

  -- Evaluate each domain
  FOREACH v_d IN ARRAY v_domains LOOP
    v_weighted_earned := 0;
    v_weighted_max_ans := 0;
    v_weighted_max_tot := 0;
    v_d_answered := 0;
    v_d_total := 0;
    v_d_skipped := 0;
    v_d_pnta := 0;

    FOR v_q IN
      SELECT * FROM public.questions
      WHERE methodology_version_id = v_mv.id AND domain = v_d
      ORDER BY display_order ASC
    LOOP
      v_d_total := v_d_total + 1;
      v_total_questions := v_total_questions + 1;
      v_weighted_max_tot := v_weighted_max_tot + (v_q.max_score * v_q.weight);

      SELECT * INTO v_ans
      FROM public.user_answers
      WHERE session_id = v_session.id AND question_id = v_q.id;

      IF NOT FOUND OR v_ans.is_skipped THEN
        v_d_skipped := v_d_skipped + 1;
        v_total_skipped := v_total_skipped + 1;
        IF FOUND THEN
          UPDATE public.user_answers SET resolved_score = NULL WHERE id = v_ans.id;
        END IF;
        CONTINUE;
      END IF;

      SELECT * INTO v_opt FROM public.answer_options WHERE id = v_ans.answer_option_id;
      IF NOT FOUND OR v_ans.is_prefer_not_to_answer OR v_opt.is_prefer_not_to_answer THEN
        v_d_pnta := v_d_pnta + 1;
        v_total_pnta := v_total_pnta + 1;
        UPDATE public.user_answers SET resolved_score = NULL WHERE id = v_ans.id;
        CONTINUE;
      END IF;

      v_resolved := NULL;
      IF v_q.is_age_adjusted AND v_mv.age_scoring_rules ? v_q.variable_name THEN
        v_age_score_text := v_mv.age_scoring_rules -> v_q.variable_name -> v_demo.age_group ->> (v_opt.option_code::text);
        IF v_age_score_text IS NOT NULL THEN
          v_resolved := v_age_score_text::numeric;
        END IF;
      END IF;
      IF v_resolved IS NULL THEN
        v_resolved := v_opt.score;
      END IF;

      IF v_resolved IS NULL THEN
        v_d_pnta := v_d_pnta + 1;
        v_total_pnta := v_total_pnta + 1;
        UPDATE public.user_answers SET resolved_score = NULL WHERE id = v_ans.id;
        CONTINUE;
      END IF;

      v_resolved := LEAST(v_q.max_score, GREATEST(0, v_resolved));
      UPDATE public.user_answers SET resolved_score = round(v_resolved, 2) WHERE id = v_ans.id;

      v_d_answered := v_d_answered + 1;
      v_total_answered := v_total_answered + 1;
      v_weighted_earned := v_weighted_earned + (v_resolved * v_q.weight);
      v_weighted_max_ans := v_weighted_max_ans + (v_q.max_score * v_q.weight);
    END LOOP;

    v_d_ratio := CASE WHEN v_d_total > 0 THEN v_d_answered::numeric / v_d_total::numeric ELSE 1 END;
    v_d_sufficient := CASE WHEN v_d_total = 0 THEN true ELSE v_d_ratio >= v_min_domain_ratio END;
    IF NOT v_d_sufficient THEN
      v_any_domain_insufficient := true;
    END IF;

    v_domain_comp := v_domain_comp || jsonb_build_object(
      v_d,
      jsonb_build_object(
        'answered', v_d_answered,
        'total', v_d_total,
        'skipped', v_d_skipped,
        'preferNotToAnswer', v_d_pnta,
        'ratio', round(v_d_ratio, 2),
        'sufficient', v_d_sufficient
      )
    );

    IF v_d_answered > 0 AND v_weighted_max_ans > 0 THEN
      v_d_pct := (v_weighted_earned / v_weighted_max_ans) * 100.0;
      v_d_score := (v_d_pct / 100.0) * v_weighted_max_tot;

      v_domain_pcts := v_domain_pcts || jsonb_build_object(v_d, round(v_d_pct, 2));
      v_domain_scores := v_domain_scores || jsonb_build_object(v_d, round(v_d_score, 2));

      v_valid_score_sum := v_valid_score_sum + v_d_score;
      v_valid_max_sum := v_valid_max_sum + v_weighted_max_tot;
    ELSE
      v_domain_pcts := v_domain_pcts || jsonb_build_object(v_d, NULL);
      v_domain_scores := v_domain_scores || jsonb_build_object(v_d, NULL);
    END IF;
  END LOOP;

  -- Completeness & STTI
  IF v_total_questions > 0 AND v_total_answered = v_total_questions THEN
    v_completeness_status := 'complete';
  ELSIF v_total_questions > 0
    AND (v_total_answered::numeric / v_total_questions::numeric) >= v_min_total_ratio
    AND NOT v_any_domain_insufficient THEN
    v_completeness_status := 'renormalized';
  ELSE
    v_completeness_status := 'incomplete';
  END IF;

  IF v_valid_max_sum > 0 THEN
    v_stti := round((v_valid_score_sum / v_valid_max_sum) * 100.0, 2);
  ELSE
    v_stti := NULL;
  END IF;

  IF v_completeness_status = 'incomplete' OR v_stti IS NULL THEN
    v_level := 'incomplete';
    v_level_code := 0;
  ELSIF v_stti >= v_high_min THEN
    v_level := 'high';
    v_level_code := 3;
  ELSIF v_stti >= v_medium_min THEN
    v_level := 'medium';
    v_level_code := 2;
  ELSE
    v_level := 'needs_attention';
    v_level_code := 1;
  END IF;

  -- Lowest 3 answered domains (tie-break: higher domain max, then domain order)
  SELECT COALESCE(array_agg(d_key), '{}')
  INTO v_lowest_domains
  FROM (
    SELECT t.d_key
    FROM (VALUES
      ('physical_activity', 25, 1),
      ('nutrition', 20, 2),
      ('sleep', 15, 3),
      ('harmful_habits', 15, 4),
      ('mental_wellbeing', 15, 5),
      ('motivation', 10, 6)
    ) AS t(d_key, d_max, d_ord)
    WHERE (v_domain_pcts ->> t.d_key) IS NOT NULL
    ORDER BY (v_domain_pcts ->> t.d_key)::numeric ASC, t.d_max DESC, t.d_ord ASC
    LIMIT 3
  ) sub;

  -- Upsert authoritative diagnostic_results
  INSERT INTO public.diagnostic_results (
    session_id, user_id, methodology_version_id,
    stti_score, level, level_code, completeness_status,
    answered_count, total_questions, skipped_count, prefer_not_to_answer_count,
    pct_physical_activity, pct_nutrition, pct_sleep, pct_harmful_habits, pct_mental_wellbeing, pct_motivation,
    domain_scores, domain_percentages, domain_completeness,
    lowest_domains, medical_disclaimer_uz, engine_version, computed_at
  ) VALUES (
    v_session.id, v_session.user_id, v_mv.id,
    v_stti, v_level, v_level_code, v_completeness_status,
    v_total_answered, v_total_questions, v_total_skipped, v_total_pnta,
    (v_domain_pcts ->> 'physical_activity')::numeric,
    (v_domain_pcts ->> 'nutrition')::numeric,
    (v_domain_pcts ->> 'sleep')::numeric,
    (v_domain_pcts ->> 'harmful_habits')::numeric,
    (v_domain_pcts ->> 'mental_wellbeing')::numeric,
    (v_domain_pcts ->> 'motivation')::numeric,
    v_domain_scores, v_domain_pcts, v_domain_comp,
    v_lowest_domains, v_disclaimer, '1.0.0', now()
  )
  ON CONFLICT (session_id) DO UPDATE SET
    stti_score = EXCLUDED.stti_score,
    level = EXCLUDED.level,
    level_code = EXCLUDED.level_code,
    completeness_status = EXCLUDED.completeness_status,
    answered_count = EXCLUDED.answered_count,
    total_questions = EXCLUDED.total_questions,
    skipped_count = EXCLUDED.skipped_count,
    prefer_not_to_answer_count = EXCLUDED.prefer_not_to_answer_count,
    pct_physical_activity = EXCLUDED.pct_physical_activity,
    pct_nutrition = EXCLUDED.pct_nutrition,
    pct_sleep = EXCLUDED.pct_sleep,
    pct_harmful_habits = EXCLUDED.pct_harmful_habits,
    pct_mental_wellbeing = EXCLUDED.pct_mental_wellbeing,
    pct_motivation = EXCLUDED.pct_motivation,
    domain_scores = EXCLUDED.domain_scores,
    domain_percentages = EXCLUDED.domain_percentages,
    domain_completeness = EXCLUDED.domain_completeness,
    lowest_domains = EXCLUDED.lowest_domains,
    medical_disclaimer_uz = EXCLUDED.medical_disclaimer_uz,
    computed_at = now()
  RETURNING * INTO v_result;

  -- Mark test_session completed
  UPDATE public.test_sessions
  SET status = 'completed',
      completed_at = COALESCE(completed_at, now()),
      last_saved_at = now()
  WHERE id = v_session.id;

  -- ---------------------------------------------------------------------------
  -- Generate 7-day & 30-day plans strictly from DB plan_templates
  -- ---------------------------------------------------------------------------
  v_pa_pct := (v_domain_pcts ->> 'physical_activity')::numeric;
  IF v_pa_pct IS NULL OR v_pa_pct < 50 THEN
    v_fitness_tier := 'low';
  ELSIF v_pa_pct < 80 THEN
    v_fitness_tier := 'moderate';
  ELSE
    v_fitness_tier := 'high';
  END IF;

  v_age_band := CASE
    WHEN v_demo.age_group = '15-18' THEN 'youth'
    WHEN v_demo.age_group = '60+' THEN 'senior'
    ELSE 'adult'
  END;

  IF v_demo.age_group = '60+' THEN
    v_safety_prefix := v_safety_prefix || '60+ yosh moslashuvi: keskin sakrash va og''ir yuklamalardan saqlaning; qulay sur''atda sayr va bo''g''im mashqlarini tanlang. ';
  ELSIF v_demo.age_group = '15-18' THEN
    v_safety_prefix := v_safety_prefix || 'O''smirlik (15–18 yosh) moslashuvi: muvozanatli tana vazni mashqlari va 8–10 soat uyqu ustuvor. ';
  END IF;
  IF v_fitness_tier = 'low' THEN
    v_safety_prefix := v_safety_prefix || 'Boshlang''ich daraja: yuklamani 10–20 daqiqadan boshlab asta-sekin oshiring. ';
  ELSIF v_fitness_tier = 'high' THEN
    v_safety_prefix := v_safety_prefix || 'Yuqori faollik darajasi: mashqlar orasida tiklanish va cho''zilishga e''tibor bering. ';
  END IF;
  v_safety_prefix := v_safety_prefix || 'Surunkali kasalliklaringiz bo''lsa, dasturni boshlashdan oldin shifokor bilan maslahatlashing.';

  IF array_length(v_lowest_domains, 1) IS NULL OR array_length(v_lowest_domains, 1) = 0 THEN
    v_priority := ARRAY['physical_activity', 'nutrition', 'sleep'];
  ELSE
    v_priority := v_lowest_domains;
  END IF;

  v_exercise_adapt := CASE
    WHEN v_demo.age_group = '60+' OR v_fitness_tier = 'low'
      THEN ' (Yumshoq moslashuv: qulay sur''atda 15–20 daqiqa yurish va bo''g''im mashqlari yetarli.)'
    ELSE ''
  END;

  -- Build 7 weekly days
  FOR v_day IN 1..7 LOOP
    v_focus_domain := v_priority[((v_day - 1) % array_length(v_priority, 1)) + 1];
    v_focus_name := COALESCE(v_domain_names ->> v_focus_domain, v_focus_domain);

    SELECT * INTO v_base_tpl
    FROM public.plan_templates
    WHERE methodology_version_id = v_mv.id
      AND plan_type = 'weekly'
      AND domain IS NULL
      AND day_or_week_number = v_day
      AND is_active = true
    ORDER BY
      (CASE WHEN age_band = v_age_band THEN 2 ELSE 0 END) +
      (CASE WHEN fitness_tier = v_fitness_tier THEN 1 ELSE 0 END) DESC,
      id ASC
    LIMIT 1;

    SELECT * INTO v_overlay_tpl
    FROM public.plan_templates
    WHERE methodology_version_id = v_mv.id
      AND domain = v_focus_domain
      AND is_active = true
    ORDER BY id ASC
    LIMIT 1;

    v_tasks := '[]'::jsonb;
    v_idx := 0;
    IF v_base_tpl.id IS NOT NULL THEN
      FOR v_task_text IN SELECT jsonb_array_elements_text(v_base_tpl.tasks_uz) LOOP
        v_idx := v_idx + 1;
        v_tasks := v_tasks || jsonb_build_array(
          jsonb_build_object('taskKey', 'w_d' || v_day || '_t' || v_idx, 'textUz', v_task_text)
        );
      END LOOP;
    END IF;

    IF v_overlay_tpl.id IS NOT NULL AND jsonb_array_length(v_overlay_tpl.tasks_uz) > 0 THEN
      v_task_text := v_overlay_tpl.tasks_uz ->> (v_day % jsonb_array_length(v_overlay_tpl.tasks_uz));
      v_tasks := v_tasks || jsonb_build_array(
        jsonb_build_object(
          'taskKey', 'w_d' || v_day || '_focus_' || v_focus_domain,
          'textUz', '[Ustuvor: ' || v_focus_name || '] ' || v_task_text,
          'domain', v_focus_domain
        )
      );
    END IF;

    v_weekly_days := v_weekly_days || jsonb_build_array(
      jsonb_build_object(
        'dayNumber', v_day,
        'titleUz', COALESCE(v_base_tpl.title_uz, v_day || '-kun'),
        'goalUz', trim(COALESCE(v_base_tpl.goal_uz, '') || ' Ustuvor yo''nalish: ' || v_focus_name || '.'),
        'exerciseUz', trim(COALESCE(v_base_tpl.exercise_uz, '') || v_exercise_adapt),
        'nutritionUz', COALESCE(v_base_tpl.nutrition_uz, ''),
        'restSleepUz', COALESCE(v_base_tpl.rest_sleep_uz, ''),
        'tasks', v_tasks,
        'expectedResultUz', COALESCE(v_base_tpl.expected_result_uz, ''),
        'safetyNoteUz', trim(COALESCE(v_base_tpl.safety_note_uz, '') || ' ' || v_safety_prefix)
      )
    );
  END LOOP;

  -- Build 4 monthly weeks
  FOR v_week IN 1..4 LOOP
    v_focus_domain := v_priority[((v_week - 1) % array_length(v_priority, 1)) + 1];
    v_focus_name := COALESCE(v_domain_names ->> v_focus_domain, v_focus_domain);

    SELECT * INTO v_base_tpl
    FROM public.plan_templates
    WHERE methodology_version_id = v_mv.id
      AND plan_type = 'monthly'
      AND domain IS NULL
      AND day_or_week_number = v_week
      AND is_active = true
    ORDER BY
      (CASE WHEN age_band = v_age_band THEN 2 ELSE 0 END) +
      (CASE WHEN fitness_tier = v_fitness_tier THEN 1 ELSE 0 END) DESC,
      id ASC
    LIMIT 1;

    SELECT * INTO v_overlay_tpl
    FROM public.plan_templates
    WHERE methodology_version_id = v_mv.id
      AND domain = v_focus_domain
      AND is_active = true
    ORDER BY id ASC
    LIMIT 1;

    v_tasks := '[]'::jsonb;
    v_idx := 0;
    IF v_base_tpl.id IS NOT NULL THEN
      FOR v_task_text IN SELECT jsonb_array_elements_text(v_base_tpl.tasks_uz) LOOP
        v_idx := v_idx + 1;
        v_tasks := v_tasks || jsonb_build_array(
          jsonb_build_object('taskKey', 'm_w' || v_week || '_t' || v_idx, 'textUz', v_task_text)
        );
      END LOOP;
    END IF;

    IF v_overlay_tpl.id IS NOT NULL AND jsonb_array_length(v_overlay_tpl.tasks_uz) > 0 THEN
      v_task_text := v_overlay_tpl.tasks_uz ->> 0;
      v_tasks := v_tasks || jsonb_build_array(
        jsonb_build_object(
          'taskKey', 'm_w' || v_week || '_focus_' || v_focus_domain,
          'textUz', '[Ustuvor: ' || v_focus_name || '] ' || v_task_text,
          'domain', v_focus_domain
        )
      );
    END IF;

    v_monthly_weeks := v_monthly_weeks || jsonb_build_array(
      jsonb_build_object(
        'weekNumber', v_week,
        'titleUz', COALESCE(v_base_tpl.title_uz, v_week || '-hafta'),
        'goalUz', trim(COALESCE(v_base_tpl.goal_uz, '') || ' Fokus: ' || v_focus_name || '.'),
        'exerciseUz', trim(COALESCE(v_base_tpl.exercise_uz, '') || v_exercise_adapt),
        'nutritionUz', COALESCE(v_base_tpl.nutrition_uz, ''),
        'restSleepUz', COALESCE(v_base_tpl.rest_sleep_uz, ''),
        'tasks', v_tasks,
        'expectedResultUz', COALESCE(v_base_tpl.expected_result_uz, ''),
        'safetyNoteUz', trim(COALESCE(v_base_tpl.safety_note_uz, '') || ' ' || v_safety_prefix)
      )
    );
  END LOOP;

  INSERT INTO public.weekly_plans (
    session_id, result_id, user_id, methodology_version_id,
    priority_domains, adapted_age_group, adapted_fitness_tier, medical_disclaimer_uz, days
  ) VALUES (
    v_session.id, v_result.id, v_session.user_id, v_mv.id,
    v_priority, v_demo.age_group, v_fitness_tier, v_disclaimer, v_weekly_days
  )
  ON CONFLICT (session_id) DO UPDATE SET
    priority_domains = EXCLUDED.priority_domains,
    adapted_age_group = EXCLUDED.adapted_age_group,
    adapted_fitness_tier = EXCLUDED.adapted_fitness_tier,
    days = EXCLUDED.days,
    updated_at = now()
  RETURNING * INTO v_weekly_plan;

  INSERT INTO public.monthly_plans (
    session_id, result_id, user_id, methodology_version_id,
    priority_domains, adapted_age_group, adapted_fitness_tier, medical_disclaimer_uz, weeks
  ) VALUES (
    v_session.id, v_result.id, v_session.user_id, v_mv.id,
    v_priority, v_demo.age_group, v_fitness_tier, v_disclaimer, v_monthly_weeks
  )
  ON CONFLICT (session_id) DO UPDATE SET
    priority_domains = EXCLUDED.priority_domains,
    adapted_age_group = EXCLUDED.adapted_age_group,
    adapted_fitness_tier = EXCLUDED.adapted_fitness_tier,
    weeks = EXCLUDED.weeks,
    updated_at = now()
  RETURNING * INTO v_monthly_plan;

  RETURN jsonb_build_object(
    'result', to_jsonb(v_result),
    'weekly_plan', to_jsonb(v_weekly_plan),
    'monthly_plan', to_jsonb(v_monthly_plan)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.score_test_session(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.score_test_session(bigint) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. Admin-Only: Publish New Methodology Version + Immutable Audit Log
--    Every edit to questions/options/weights/thresholds/recommendations/minor-consent
--    creates a new version so historical test_sessions remain intact & recomputable.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_publish_methodology_version(
  p_label_uz text,
  p_notes_uz text,
  p_thresholds jsonb,
  p_completeness_rules jsonb,
  p_age_scoring_rules jsonb,
  p_minor_consent_config jsonb,
  p_questions jsonb,
  p_recommendations jsonb,
  p_plan_templates jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_admin public.admin_users%ROWTYPE;
  v_prev public.methodology_versions%ROWTYPE;
  v_next_num int;
  v_new_mv public.methodology_versions%ROWTYPE;
  v_q_item jsonb;
  v_opt_item jsonb;
  v_rec_item jsonb;
  v_tpl_item jsonb;
  v_new_q_id bigint;
BEGIN
  IF NOT private.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: faqat faol administratorlar metodikani tahrirlashi mumkin' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_admin FROM public.admin_users WHERE auth_user_id = v_uid AND is_active = true LIMIT 1;
  IF v_admin.role NOT IN ('super_admin', 'research_admin') THEN
    RAISE EXCEPTION 'Forbidden: metodika nashr etish uchun super_admin yoki research_admin huquqi kerak' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_prev FROM public.methodology_versions WHERE status = 'active' LIMIT 1;
  SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_next_num FROM public.methodology_versions;

  -- Archive previous active version cleanly before activating new version
  IF v_prev.id IS NOT NULL THEN
    UPDATE public.methodology_versions SET status = 'archived', updated_at = now() WHERE id = v_prev.id;
  END IF;

  INSERT INTO public.methodology_versions (
    version_number, code, label_uz, status,
    thresholds, completeness_rules, age_scoring_rules, minor_consent_config,
    notes_uz, created_by, published_at
  ) VALUES (
    v_next_num,
    'v' || v_next_num || '.0',
    COALESCE(NULLIF(trim(p_label_uz), ''), 'STTI Metodikasi v' || v_next_num || '.0'),
    'active',
    COALESCE(p_thresholds, v_prev.thresholds, '{"highMin":80,"mediumMin":50}'::jsonb),
    COALESCE(p_completeness_rules, v_prev.completeness_rules, '{"minTotalRatio":0.7,"minDomainRatio":0.5}'::jsonb),
    COALESCE(p_age_scoring_rules, v_prev.age_scoring_rules, '{}'::jsonb),
    COALESCE(p_minor_consent_config, v_prev.minor_consent_config, '{}'::jsonb),
    p_notes_uz,
    v_admin.id,
    now()
  )
  RETURNING * INTO v_new_mv;

  -- Insert questions + answer_options for the new version
  IF p_questions IS NOT NULL AND jsonb_typeof(p_questions) = 'array' AND jsonb_array_length(p_questions) > 0 THEN
    FOR v_q_item IN SELECT jsonb_array_elements(p_questions) LOOP
      INSERT INTO public.questions (
        methodology_version_id, question_number, variable_name, domain, domain_order,
        text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted,
        weight, max_score, display_order
      ) VALUES (
        v_new_mv.id,
        (v_q_item ->> 'question_number')::smallint,
        v_q_item ->> 'variable_name',
        v_q_item ->> 'domain',
        (v_q_item ->> 'domain_order')::smallint,
        v_q_item ->> 'text_uz',
        COALESCE(v_q_item ->> 'methodological_note_uz', ''),
        COALESCE((v_q_item ->> 'is_sensitive')::boolean, false),
        COALESCE((v_q_item ->> 'allow_skip')::boolean, true),
        COALESCE((v_q_item ->> 'is_age_adjusted')::boolean, false),
        COALESCE((v_q_item ->> 'weight')::numeric, 1.000),
        COALESCE((v_q_item ->> 'max_score')::numeric, 5.00),
        (v_q_item ->> 'display_order')::smallint
      )
      RETURNING id INTO v_new_q_id;

      FOR v_opt_item IN SELECT jsonb_array_elements(COALESCE(v_q_item -> 'answer_options', '[]'::jsonb)) LOOP
        INSERT INTO public.answer_options (
          methodology_version_id, question_id, option_code, label_uz,
          score, is_prefer_not_to_answer, display_order
        ) VALUES (
          v_new_mv.id,
          v_new_q_id,
          (v_opt_item ->> 'option_code')::smallint,
          v_opt_item ->> 'label_uz',
          CASE
            WHEN COALESCE((v_opt_item ->> 'is_prefer_not_to_answer')::boolean, false) THEN NULL
            WHEN v_opt_item ->> 'score' IS NULL OR v_opt_item ->> 'score' = '' THEN NULL
            ELSE (v_opt_item ->> 'score')::numeric
          END,
          COALESCE((v_opt_item ->> 'is_prefer_not_to_answer')::boolean, false),
          (v_opt_item ->> 'display_order')::smallint
        );
      END LOOP;
    END LOOP;
  ELSIF v_prev.id IS NOT NULL THEN
    -- Clone questions and options from previous active version
    FOR v_q_item IN
      SELECT to_jsonb(q) || jsonb_build_object(
        'answer_options',
        COALESCE((
          SELECT jsonb_agg(to_jsonb(ao) ORDER BY ao.display_order)
          FROM public.answer_options ao WHERE ao.question_id = q.id
        ), '[]'::jsonb)
      )
      FROM public.questions q
      WHERE q.methodology_version_id = v_prev.id
      ORDER BY q.display_order
    LOOP
      INSERT INTO public.questions (
        methodology_version_id, question_number, variable_name, domain, domain_order,
        text_uz, methodological_note_uz, is_sensitive, allow_skip, is_age_adjusted,
        weight, max_score, display_order
      ) VALUES (
        v_new_mv.id,
        (v_q_item ->> 'question_number')::smallint,
        v_q_item ->> 'variable_name',
        v_q_item ->> 'domain',
        (v_q_item ->> 'domain_order')::smallint,
        v_q_item ->> 'text_uz',
        v_q_item ->> 'methodological_note_uz',
        (v_q_item ->> 'is_sensitive')::boolean,
        (v_q_item ->> 'allow_skip')::boolean,
        (v_q_item ->> 'is_age_adjusted')::boolean,
        (v_q_item ->> 'weight')::numeric,
        (v_q_item ->> 'max_score')::numeric,
        (v_q_item ->> 'display_order')::smallint
      )
      RETURNING id INTO v_new_q_id;

      FOR v_opt_item IN SELECT jsonb_array_elements(COALESCE(v_q_item -> 'answer_options', '[]'::jsonb)) LOOP
        INSERT INTO public.answer_options (
          methodology_version_id, question_id, option_code, label_uz,
          score, is_prefer_not_to_answer, display_order
        ) VALUES (
          v_new_mv.id,
          v_new_q_id,
          (v_opt_item ->> 'option_code')::smallint,
          v_opt_item ->> 'label_uz',
          CASE WHEN (v_opt_item ->> 'is_prefer_not_to_answer')::boolean THEN NULL
               ELSE (v_opt_item ->> 'score')::numeric END,
          (v_opt_item ->> 'is_prefer_not_to_answer')::boolean,
          (v_opt_item ->> 'display_order')::smallint
        );
      END LOOP;
    END LOOP;
  END IF;

  -- Insert or clone recommendations
  IF p_recommendations IS NOT NULL AND jsonb_typeof(p_recommendations) = 'array' AND jsonb_array_length(p_recommendations) > 0 THEN
    FOR v_rec_item IN SELECT jsonb_array_elements(p_recommendations) LOOP
      INSERT INTO public.recommendations (
        methodology_version_id, scope, domain, target_level, age_group,
        title_uz, body_uz, action_tips_uz, medical_note_uz, sort_order, is_active
      ) VALUES (
        v_new_mv.id,
        v_rec_item ->> 'scope',
        v_rec_item ->> 'domain',
        v_rec_item ->> 'target_level',
        NULLIF(v_rec_item ->> 'age_group', ''),
        v_rec_item ->> 'title_uz',
        v_rec_item ->> 'body_uz',
        COALESCE(v_rec_item -> 'action_tips_uz', '[]'::jsonb),
        NULLIF(v_rec_item ->> 'medical_note_uz', ''),
        COALESCE((v_rec_item ->> 'sort_order')::smallint, 1),
        COALESCE((v_rec_item ->> 'is_active')::boolean, true)
      );
    END LOOP;
  ELSIF v_prev.id IS NOT NULL THEN
    INSERT INTO public.recommendations (
      methodology_version_id, scope, domain, target_level, age_group,
      title_uz, body_uz, action_tips_uz, medical_note_uz, sort_order, is_active
    )
    SELECT v_new_mv.id, scope, domain, target_level, age_group,
      title_uz, body_uz, action_tips_uz, medical_note_uz, sort_order, is_active
    FROM public.recommendations
    WHERE methodology_version_id = v_prev.id;
  END IF;

  -- Insert or clone plan_templates
  IF p_plan_templates IS NOT NULL AND jsonb_typeof(p_plan_templates) = 'array' AND jsonb_array_length(p_plan_templates) > 0 THEN
    FOR v_tpl_item IN SELECT jsonb_array_elements(p_plan_templates) LOOP
      INSERT INTO public.plan_templates (
        methodology_version_id, plan_type, domain, fitness_tier, age_band, day_or_week_number,
        title_uz, goal_uz, exercise_uz, nutrition_uz, rest_sleep_uz,
        tasks_uz, expected_result_uz, safety_note_uz, is_active
      ) VALUES (
        v_new_mv.id,
        v_tpl_item ->> 'plan_type',
        NULLIF(v_tpl_item ->> 'domain', ''),
        COALESCE(v_tpl_item ->> 'fitness_tier', 'all'),
        COALESCE(v_tpl_item ->> 'age_band', 'all'),
        (v_tpl_item ->> 'day_or_week_number')::smallint,
        v_tpl_item ->> 'title_uz',
        v_tpl_item ->> 'goal_uz',
        v_tpl_item ->> 'exercise_uz',
        v_tpl_item ->> 'nutrition_uz',
        v_tpl_item ->> 'rest_sleep_uz',
        COALESCE(v_tpl_item -> 'tasks_uz', '[]'::jsonb),
        v_tpl_item ->> 'expected_result_uz',
        NULLIF(v_tpl_item ->> 'safety_note_uz', ''),
        COALESCE((v_tpl_item ->> 'is_active')::boolean, true)
      );
    END LOOP;
  ELSIF v_prev.id IS NOT NULL THEN
    INSERT INTO public.plan_templates (
      methodology_version_id, plan_type, domain, fitness_tier, age_band, day_or_week_number,
      title_uz, goal_uz, exercise_uz, nutrition_uz, rest_sleep_uz,
      tasks_uz, expected_result_uz, safety_note_uz, is_active
    )
    SELECT v_new_mv.id, plan_type, domain, fitness_tier, age_band, day_or_week_number,
      title_uz, goal_uz, exercise_uz, nutrition_uz, rest_sleep_uz,
      tasks_uz, expected_result_uz, safety_note_uz, is_active
    FROM public.plan_templates
    WHERE methodology_version_id = v_prev.id;
  END IF;

  -- Immutable Audit Log entry
  INSERT INTO public.admin_audit_log (
    admin_user_id, auth_user_id, action, entity_type, entity_id,
    methodology_version_id, diff_before, diff_after
  ) VALUES (
    v_admin.id,
    v_uid,
    'publish_methodology_version',
    'methodology_versions',
    v_new_mv.id::text,
    v_new_mv.id,
    CASE WHEN v_prev.id IS NOT NULL THEN jsonb_build_object(
      'version_id', v_prev.id, 'code', v_prev.code, 'thresholds', v_prev.thresholds,
      'minor_consent_config', v_prev.minor_consent_config
    ) ELSE NULL END,
    jsonb_build_object(
      'version_id', v_new_mv.id, 'code', v_new_mv.code, 'label_uz', v_new_mv.label_uz,
      'thresholds', v_new_mv.thresholds, 'minor_consent_config', v_new_mv.minor_consent_config,
      'notes_uz', v_new_mv.notes_uz
    )
  );

  RETURN to_jsonb(v_new_mv);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_publish_methodology_version(text, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_publish_methodology_version(text, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Admin-Only: Anonymized Tidy Research Dataset for Analytics/Science/SPSS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_analytics_dataset(
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL,
  p_region_code text DEFAULT NULL,
  p_district text DEFAULT NULL,
  p_age_group text DEFAULT NULL,
  p_sex text DEFAULT NULL,
  p_level text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rows jsonb;
BEGIN
  IF COALESCE((SELECT auth.jwt() ->> 'role'), '') <> 'service_role' AND NOT private.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: faqat administratorlar uchun' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(row_obj ORDER BY completed_at DESC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT
      ts.completed_at,
      jsonb_build_object(
        'session_id', ts.id,
        'anonymous_code', u.anonymous_code,
        'methodology_version_id', ts.methodology_version_id,
        'methodology_code', mv.code,
        'completed_at', ts.completed_at,
        'age', d.age,
        'age_group', d.age_group,
        'age_group_code', d.age_group_code,
        'sex', d.sex,
        'sex_code', d.sex_code,
        'region_code', d.region_code,
        'region_num', d.region_num,
        'district', d.district,
        'is_minor', d.is_minor,
        'guardian_consent_given', d.guardian_consent_given,
        'stti_score', dr.stti_score,
        'level', dr.level,
        'level_code', dr.level_code,
        'completeness_status', dr.completeness_status,
        'answered_count', dr.answered_count,
        'total_questions', dr.total_questions,
        'pct_physical_activity', dr.pct_physical_activity,
        'pct_nutrition', dr.pct_nutrition,
        'pct_sleep', dr.pct_sleep,
        'pct_harmful_habits', dr.pct_harmful_habits,
        'pct_mental_wellbeing', dr.pct_mental_wellbeing,
        'pct_motivation', dr.pct_motivation,
        'domain_scores', dr.domain_scores,
        'lowest_domains', dr.lowest_domains,
        'answers', COALESCE((
          SELECT jsonb_object_agg(
            q.variable_name,
            jsonb_build_object(
              'spss_code', ua.spss_value_code,
              'score', ua.resolved_score,
              'is_skipped', ua.is_skipped,
              'is_prefer_not', ua.is_prefer_not_to_answer
            )
          )
          FROM public.user_answers ua
          JOIN public.questions q ON q.id = ua.question_id
          WHERE ua.session_id = ts.id
        ), '{}'::jsonb)
      ) AS row_obj
    FROM public.test_sessions ts
    JOIN public.users u ON u.id = ts.user_id
    JOIN public.demographics d ON d.id = ts.demographics_id
    JOIN public.diagnostic_results dr ON dr.session_id = ts.id
    JOIN public.methodology_versions mv ON mv.id = ts.methodology_version_id
    WHERE ts.status = 'completed'
      AND (p_date_from IS NULL OR ts.completed_at >= p_date_from)
      AND (p_date_to IS NULL OR ts.completed_at <= p_date_to)
      AND (p_region_code IS NULL OR p_region_code = '' OR d.region_code = p_region_code)
      AND (p_district IS NULL OR p_district = '' OR COALESCE(d.district, '') ILIKE '%' || p_district || '%')
      AND (p_age_group IS NULL OR p_age_group = '' OR d.age_group = p_age_group)
      AND (p_sex IS NULL OR p_sex = '' OR d.sex = p_sex)
      AND (p_level IS NULL OR p_level = '' OR dr.level = p_level)
  ) sub;

  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_analytics_dataset(timestamptz, timestamptz, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_analytics_dataset(timestamptz, timestamptz, text, text, text, text, text) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 7. Automated & Manual Research Report Generator (Descriptive Statistics Only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_generate_research_report(
  p_report_type text,
  p_period_end timestamptz DEFAULT now(),
  p_mode text DEFAULT 'manual'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_admin_id bigint := NULL;
  v_interval interval;
  v_start timestamptz;
  v_prev_start timestamptz;
  v_prev_end timestamptz;

  v_curr_count int := 0;
  v_curr_avg numeric := NULL;
  v_curr_median numeric := NULL;
  v_curr_sd numeric := NULL;
  v_prev_count int := 0;
  v_prev_avg numeric := NULL;

  v_by_region jsonb;
  v_by_age jsonb;
  v_by_sex jsonb;
  v_by_level jsonb;
  v_domain_avgs jsonb;
  v_metrics jsonb;
  v_comparison jsonb;
  v_summary text;
  v_report public.research_reports%ROWTYPE;
BEGIN
  IF COALESCE((SELECT auth.jwt() ->> 'role'), '') <> 'service_role'
     AND NULLIF(current_setting('request.jwt.claims', true), '') IS NOT NULL
     AND NOT private.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: faqat administratorlar hisobot yaratishi mumkin' USING ERRCODE = '42501';
  END IF;

  IF v_uid IS NOT NULL THEN
    SELECT id INTO v_admin_id FROM public.admin_users WHERE auth_user_id = v_uid AND is_active = true LIMIT 1;
  END IF;

  v_interval := CASE p_report_type
    WHEN 'daily' THEN interval '1 day'
    WHEN 'weekly' THEN interval '7 days'
    WHEN 'monthly' THEN interval '30 days'
    WHEN 'quarterly' THEN interval '90 days'
    WHEN 'annual' THEN interval '365 days'
    ELSE NULL
  END;

  IF v_interval IS NULL THEN
    RAISE EXCEPTION 'Noto''g''ri hisobot turi: %', p_report_type USING ERRCODE = '22023';
  END IF;

  v_start := p_period_end - v_interval;
  v_prev_end := v_start;
  v_prev_start := v_start - v_interval;

  -- Current period headline stats
  SELECT
    count(*)::int,
    round(avg(dr.stti_score), 2),
    round((percentile_cont(0.5) WITHIN GROUP (ORDER BY dr.stti_score))::numeric, 2),
    round(stddev_samp(dr.stti_score), 2)
  INTO v_curr_count, v_curr_avg, v_curr_median, v_curr_sd
  FROM public.test_sessions ts
  JOIN public.diagnostic_results dr ON dr.session_id = ts.id
  WHERE ts.status = 'completed'
    AND ts.completed_at >= v_start
    AND ts.completed_at < p_period_end;

  -- Previous period headline stats
  SELECT count(*)::int, round(avg(dr.stti_score), 2)
  INTO v_prev_count, v_prev_avg
  FROM public.test_sessions ts
  JOIN public.diagnostic_results dr ON dr.session_id = ts.id
  WHERE ts.status = 'completed'
    AND ts.completed_at >= v_prev_start
    AND ts.completed_at < v_prev_end;

  -- Domain averages
  SELECT jsonb_build_object(
    'physical_activity', round(avg(dr.pct_physical_activity), 2),
    'nutrition', round(avg(dr.pct_nutrition), 2),
    'sleep', round(avg(dr.pct_sleep), 2),
    'harmful_habits', round(avg(dr.pct_harmful_habits), 2),
    'mental_wellbeing', round(avg(dr.pct_mental_wellbeing), 2),
    'motivation', round(avg(dr.pct_motivation), 2)
  )
  INTO v_domain_avgs
  FROM public.test_sessions ts
  JOIN public.diagnostic_results dr ON dr.session_id = ts.id
  WHERE ts.status = 'completed' AND ts.completed_at >= v_start AND ts.completed_at < p_period_end;

  -- Regional breakdown
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'region_code', region_code, 'count', cnt, 'avg_stti', avg_stti, 'avg_pa', avg_pa
  ) ORDER BY cnt DESC), '[]'::jsonb)
  INTO v_by_region
  FROM (
    SELECT d.region_code, count(*)::int AS cnt, round(avg(dr.stti_score), 2) AS avg_stti, round(avg(dr.pct_physical_activity), 2) AS avg_pa
    FROM public.test_sessions ts
    JOIN public.demographics d ON d.id = ts.demographics_id
    JOIN public.diagnostic_results dr ON dr.session_id = ts.id
    WHERE ts.status = 'completed' AND ts.completed_at >= v_start AND ts.completed_at < p_period_end
    GROUP BY d.region_code
  ) r;

  -- Age breakdown
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'age_group', age_group, 'count', cnt, 'avg_stti', avg_stti
  ) ORDER BY age_group_code), '[]'::jsonb)
  INTO v_by_age
  FROM (
    SELECT d.age_group, d.age_group_code, count(*)::int AS cnt, round(avg(dr.stti_score), 2) AS avg_stti
    FROM public.test_sessions ts
    JOIN public.demographics d ON d.id = ts.demographics_id
    JOIN public.diagnostic_results dr ON dr.session_id = ts.id
    WHERE ts.status = 'completed' AND ts.completed_at >= v_start AND ts.completed_at < p_period_end
    GROUP BY d.age_group, d.age_group_code
  ) a;

  -- Sex breakdown
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'sex', sex, 'count', cnt, 'avg_stti', avg_stti
  )), '[]'::jsonb)
  INTO v_by_sex
  FROM (
    SELECT d.sex, count(*)::int AS cnt, round(avg(dr.stti_score), 2) AS avg_stti
    FROM public.test_sessions ts
    JOIN public.demographics d ON d.id = ts.demographics_id
    JOIN public.diagnostic_results dr ON dr.session_id = ts.id
    WHERE ts.status = 'completed' AND ts.completed_at >= v_start AND ts.completed_at < p_period_end
    GROUP BY d.sex
  ) s;

  -- Level breakdown
  SELECT COALESCE(jsonb_agg(jsonb_build_object('level', level, 'count', cnt)), '[]'::jsonb)
  INTO v_by_level
  FROM (
    SELECT dr.level, count(*)::int AS cnt
    FROM public.test_sessions ts
    JOIN public.diagnostic_results dr ON dr.session_id = ts.id
    WHERE ts.status = 'completed' AND ts.completed_at >= v_start AND ts.completed_at < p_period_end
    GROUP BY dr.level
  ) l;

  v_metrics := jsonb_build_object(
    'avg_stti', v_curr_avg,
    'median_stti', v_curr_median,
    'sd_stti', v_curr_sd,
    'domain_avgs', v_domain_avgs,
    'by_region', v_by_region,
    'by_age', v_by_age,
    'by_sex', v_by_sex,
    'by_level', v_by_level
  );

  v_comparison := jsonb_build_object(
    'previous_respondent_count', v_prev_count,
    'respondent_count_delta', v_curr_count - v_prev_count,
    'previous_avg_stti', v_prev_avg,
    'avg_stti_delta', CASE WHEN v_curr_avg IS NOT NULL AND v_prev_avg IS NOT NULL THEN round(v_curr_avg - v_prev_avg, 2) ELSE NULL END
  );

  -- Strictly descriptive/statistical summary (NO causal claims)
  IF v_curr_count = 0 THEN
    v_summary := format(
      'Tanlangan %s davrda (%s — %s) yakunlangan test sessiyalari qayd etilmadi (oldingi davrda: %s ta). Eslatma: barcha ko''rsatkichlar faqat kuzatuv statistikasini aks ettiradi.',
      p_report_type,
      to_char(v_start AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD'),
      to_char(p_period_end AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD'),
      v_prev_count
    );
  ELSE
    v_summary := format(
      'Davr (%s — %s): jami %s ta yakunlangan test tahlil qilindi (oldingi davrga nisbatan %s%s ta). O''rtacha STTI: %s ball (mediana: %s, SD: %s). Oldingi davr o''rtacha STTI ko''rsatkichi: %s ball. Eslatma: ushbu ma''lumotlar faqat tavsifiy kuzatuv statistikasi bo''lib, sabab-oqibat xulosasini bermaydi.',
      to_char(v_start AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD'),
      to_char(p_period_end AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD'),
      v_curr_count,
      CASE WHEN (v_curr_count - v_prev_count) >= 0 THEN '+' ELSE '' END,
      v_curr_count - v_prev_count,
      COALESCE(v_curr_avg::text, 'N/A'),
      COALESCE(v_curr_median::text, 'N/A'),
      COALESCE(v_curr_sd::text, 'N/A'),
      COALESCE(v_prev_avg::text, 'mavjud emas')
    );
  END IF;

  INSERT INTO public.research_reports (
    report_type, period_start, period_end, previous_period_start, previous_period_end,
    status, respondent_count, metrics_snapshot, comparison_snapshot, summary_uz,
    generation_mode, generated_by
  ) VALUES (
    p_report_type, v_start, p_period_end, v_prev_start, v_prev_end,
    'ready', v_curr_count, v_metrics, v_comparison, v_summary,
    COALESCE(p_mode, 'manual'), v_admin_id
  )
  RETURNING * INTO v_report;

  IF v_admin_id IS NOT NULL AND v_uid IS NOT NULL THEN
    INSERT INTO public.admin_audit_log (
      admin_user_id, auth_user_id, action, entity_type, entity_id, diff_after
    ) VALUES (
      v_admin_id, v_uid, 'generate_research_report', 'research_reports', v_report.id::text,
      jsonb_build_object('report_type', p_report_type, 'respondent_count', v_curr_count, 'mode', p_mode)
    );
  END IF;

  RETURN to_jsonb(v_report);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_generate_research_report(text, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_generate_research_report(text, timestamptz, text) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 8. Admin-Only: Recompute Historical Session Under Original Methodology Version
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_recompute_session(p_session_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_admin_id bigint;
  v_out jsonb;
BEGIN
  IF NOT private.is_active_admin() THEN
    RAISE EXCEPTION 'Forbidden: faqat administratorlar qayta hisoblashi mumkin' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_admin_id FROM public.admin_users WHERE auth_user_id = v_uid AND is_active = true LIMIT 1;

  v_out := public.score_test_session(p_session_id);

  INSERT INTO public.admin_audit_log (
    admin_user_id, auth_user_id, action, entity_type, entity_id,
    methodology_version_id, diff_after
  ) VALUES (
    v_admin_id,
    v_uid,
    'recompute_session_score',
    'test_sessions',
    p_session_id::text,
    (v_out -> 'result' ->> 'methodology_version_id')::bigint,
    jsonb_build_object(
      'stti_score', v_out -> 'result' -> 'stti_score',
      'level', v_out -> 'result' -> 'level',
      'completeness_status', v_out -> 'result' -> 'completeness_status'
    )
  );

  RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_recompute_session(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_recompute_session(bigint) TO authenticated, service_role;
