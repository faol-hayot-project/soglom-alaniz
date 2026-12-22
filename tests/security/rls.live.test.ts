import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), '.env.local');
  const map: Record<string, string> = {};
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) map[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  return map;
}

const env = loadEnvLocal();
const supabaseUrl = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || '';
const supabaseKey =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
const runLiveRls = process.env.RUN_LIVE_RLS === '1' && Boolean(supabaseUrl && supabaseKey);

function makeAnonClient() {
  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describe.skipIf(!runLiveRls)('Phase 10 — Live PostgreSQL RLS & Authorization Proof', () => {
  it('proves User A and User B are strictly isolated across all tables and blocked from admin APIs', async () => {
    const anonClient = makeAnonClient();
    const clientA = makeAnonClient();
    const clientB = makeAnonClient();

    // 1. Unauthenticated anon cannot read any user/admin tables
    for (const table of [
      'users',
      'demographics',
      'test_sessions',
      'user_answers',
      'diagnostic_results',
      'weekly_plans',
      'monthly_plans',
      'plan_task_progress',
      'admin_users',
      'research_reports',
      'admin_audit_log',
    ]) {
      const { data, error } = await anonClient.from(table).select('id').limit(1);
      expect(
        Boolean(error) || (Array.isArray(data) && data.length === 0),
        `Anon unexpectedly read rows from ${table}`,
      ).toBe(true);
    }

    // 2. Sign in two distinct anonymous respondents
    const { data: authA, error: errA } = await clientA.auth.signInAnonymously();
    const { data: authB, error: errB } = await clientB.auth.signInAnonymously();
    expect(errA).toBeNull();
    expect(errB).toBeNull();
    const uidA = authA.user!.id;
    const uidB = authB.user!.id;

    await clientA.from('users').insert({ id: uidA, is_anonymous: true });
    await clientB.from('users').insert({ id: uidB, is_anonymous: true });

    const { data: mv } = await clientA
      .from('methodology_versions')
      .select('id')
      .eq('status', 'active')
      .single();
    const { data: qs } = await clientA
      .from('questions')
      .select('id,question_number')
      .eq('methodology_version_id', mv!.id)
      .order('display_order');
    const { data: opts } = await clientA
      .from('answer_options')
      .select('id,question_id,option_code,is_prefer_not_to_answer')
      .eq('methodology_version_id', mv!.id);

    // User A creates demographics & in-progress session
    const { data: demoA, error: demoErr } = await clientA
      .from('demographics')
      .insert({
        user_id: uidA,
        age: 29,
        age_group: '26-35',
        age_group_code: 3,
        sex: 'male',
        sex_code: 1,
        region_code: 'TO',
        region_num: 13,
        research_consent: true,
        is_minor: false,
        guardian_consent_given: false,
      })
      .select('id')
      .single();
    expect(demoErr).toBeNull();

    const { data: sessA, error: sessErr } = await clientA
      .from('test_sessions')
      .insert({
        user_id: uidA,
        demographics_id: demoA!.id,
        methodology_version_id: mv!.id,
        status: 'in_progress',
        current_step: 1,
      })
      .select('id')
      .single();
    expect(sessErr).toBeNull();

    const q1 = qs![0];
    const opt5 = opts!.find((o) => o.question_id === q1.id && o.option_code === 5)!;
    const { data: ansA } = await clientA
      .from('user_answers')
      .insert({
        session_id: sessA!.id,
        user_id: uidA,
        question_id: q1.id,
        answer_option_id: opt5.id,
        is_skipped: false,
        is_prefer_not_to_answer: false,
        resolved_score: 5, // attempted client forgery
        spss_value_code: 5,
      })
      .select('resolved_score')
      .single();
    // Server trigger must strip client-supplied resolved_score to NULL
    expect(ansA!.resolved_score).toBeNull();

    // 3. User B CANNOT read ANY of User A's rows
    const readsByB = await Promise.all([
      clientB.from('users').select('id').eq('id', uidA),
      clientB.from('demographics').select('id').eq('id', demoA!.id),
      clientB.from('test_sessions').select('id').eq('id', sessA!.id),
      clientB.from('user_answers').select('id').eq('session_id', sessA!.id),
    ]);
    for (const r of readsByB) {
      expect(r.data ?? []).toHaveLength(0);
    }

    // 4. User B CANNOT insert answers into User A's session or score User A's session
    const { error: crossInsertErr } = await clientB.from('user_answers').insert({
      session_id: sessA!.id,
      user_id: uidB,
      question_id: qs![1].id,
      answer_option_id: null,
      is_skipped: true,
      is_prefer_not_to_answer: false,
      spss_value_code: 98,
    });
    expect(crossInsertErr).not.toBeNull();

    const { error: crossScoreErr } = await clientB.rpc('score_test_session', {
      p_session_id: sessA!.id,
    });
    expect(crossScoreErr).not.toBeNull();

    // 5. Neither user can access admin RPCs or forge diagnostic_results
    const { data: adminStatus } = await clientA.rpc('get_admin_status');
    expect((adminStatus as { is_admin: boolean }).is_admin).toBe(false);

    const { error: adminAnalyticsErr } = await clientA.rpc('admin_get_analytics_dataset');
    expect(adminAnalyticsErr).not.toBeNull();

    const { error: adminPublishErr } = await clientA.rpc('admin_publish_methodology_version', {
      p_label_uz: 'Hack',
      p_notes_uz: 'Hack',
      p_thresholds: { highMin: 10, mediumMin: 5 },
      p_completeness_rules: { minTotalRatio: 0.7, minDomainRatio: 0.5 },
      p_age_scoring_rules: {},
      p_minor_consent_config: {},
      p_questions: null,
      p_recommendations: null,
      p_plan_templates: null,
    });
    expect(adminPublishErr).not.toBeNull();

    const { error: adminReportErr } = await clientA.rpc('admin_generate_research_report', {
      p_report_type: 'daily',
    });
    expect(adminReportErr).not.toBeNull();

    // Cleanly mark User A's test session abandoned (keeps completed production stats clean)
    await clientA.from('test_sessions').update({ status: 'abandoned' }).eq('id', sessA!.id);
  }, 30_000);
});
