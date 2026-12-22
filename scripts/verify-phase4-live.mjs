import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  const map = {};
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) map[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  return map;
}

const env = loadEnvLocal();
const url = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;

function makeClient() {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? '[OK]' : '[FAIL]'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const clientA = makeClient();
const clientB = makeClient();

const { data: authA } = await clientA.auth.signInAnonymously();
const { data: authB } = await clientB.auth.signInAnonymously();
const userAId = authA.user.id;
const userBId = authB.user.id;

await clientA.from('users').insert({ id: userAId, is_anonymous: true });
await clientB.from('users').insert({ id: userBId, is_anonymous: true });

// Fetch active methodology, questions, options
const { data: mv } = await clientA.from('methodology_versions').select('id,code').eq('status', 'active').single();
const { data: qs } = await clientA.from('questions').select('*').eq('methodology_version_id', mv.id).order('display_order');
const { data: opts } = await clientA.from('answer_options').select('*').eq('methodology_version_id', mv.id);

// Create minor demographics (17 y.o., 15-18 -> Q10 9-10h = 5 pts!)
const nowIso = new Date().toISOString();
const { data: demoA, error: demoErr } = await clientA
  .from('demographics')
  .insert({
    user_id: userAId,
    age: 17,
    age_group: '15-18',
    age_group_code: 1,
    sex: 'female',
    sex_code: 2,
    region_code: 'TS',
    region_num: 14,
    district: 'Chilonzor',
    research_consent: true,
    consent_version: '1.0',
    consent_given_at: nowIso,
    is_minor: true,
    guardian_consent_given: true,
    guardian_role: 'ona',
    guardian_consent_at: nowIso,
  })
  .select('*')
  .single();
check('Phase 3: Minor demographics created', !demoErr && Boolean(demoA?.id), demoErr?.message ?? '');

const { data: sessA, error: sessErr } = await clientA
  .from('test_sessions')
  .insert({
    user_id: userAId,
    demographics_id: demoA.id,
    methodology_version_id: mv.id,
    status: 'in_progress',
    current_step: 1,
  })
  .select('*')
  .single();
check('Phase 3: Session created without RLS recursion', !sessErr && Boolean(sessA?.id), sessErr?.message ?? `id=${sessA?.id}`);

// Save 18 optimal answers (including Q10 code 6 = 9-10h which is 5 pts for 15-18!)
// + 1 skipped (Q1) + 1 prefer_not_to_answer (Q13) -> renormalized STTI MUST BE 100.00!
for (const q of qs) {
  if (q.question_number === 1) {
    await clientA.from('user_answers').upsert(
      {
        session_id: sessA.id,
        user_id: userAId,
        question_id: q.id,
        answer_option_id: null,
        is_skipped: true,
        is_prefer_not_to_answer: false,
        spss_value_code: 98,
      },
      { onConflict: 'session_id,question_id' },
    );
    continue;
  }
  if (q.question_number === 13) {
    const pnta = opts.find((o) => o.question_id === q.id && o.is_prefer_not_to_answer);
    await clientA.from('user_answers').upsert(
      {
        session_id: sessA.id,
        user_id: userAId,
        question_id: q.id,
        answer_option_id: pnta.id,
        is_skipped: false,
        is_prefer_not_to_answer: true,
        spss_value_code: 99,
      },
      { onConflict: 'session_id,question_id' },
    );
    continue;
  }

  const targetCode = q.question_number === 10 ? 6 : 5; // 9-10h is 5 pts for age 15-18!
  const opt = opts.find((o) => o.question_id === q.id && o.option_code === targetCode);
  await clientA.from('user_answers').upsert(
    {
      session_id: sessA.id,
      user_id: userAId,
      question_id: q.id,
      answer_option_id: opt.id,
      is_skipped: false,
      is_prefer_not_to_answer: false,
      resolved_score: 0, // Attempt forgery -> trigger must ignore
      spss_value_code: opt.option_code,
    },
    { onConflict: 'session_id,question_id' },
  );
}

// Verify User B CANNOT score User A's session!
const { error: crossScoreErr } = await clientB.rpc('score_test_session', { p_session_id: sessA.id });
check('Security: User B blocked from scoring User A session', Boolean(crossScoreErr), crossScoreErr?.message ?? '');

// Score User A's session authoritatively on backend!
const { data: scored, error: scoreErr } = await clientA.rpc('score_test_session', { p_session_id: sessA.id });
check(
  'Phase 4: Backend score_test_session computes renormalized STTI=100 & Q10 teen norm=5',
  !scoreErr &&
    Number(scored?.result?.stti_score) === 100 &&
    scored?.result?.completeness_status === 'renormalized' &&
    scored?.result?.level === 'high' &&
    scored?.result?.answered_count === 18 &&
    scored?.result?.skipped_count === 1 &&
    scored?.result?.prefer_not_to_answer_count === 1,
  scoreErr?.message ??
    `stti=${scored?.result?.stti_score}, status=${scored?.result?.completeness_status}, level=${scored?.result?.level}`,
);

check(
  'Phase 5: Backend generates 7-day weekly_plan & 4-week monthly_plan from DB templates',
  Array.isArray(scored?.weekly_plan?.days) &&
    scored.weekly_plan.days.length === 7 &&
    Array.isArray(scored?.monthly_plan?.weeks) &&
    scored.monthly_plan.weeks.length === 4,
  `days=${scored?.weekly_plan?.days?.length}, weeks=${scored?.monthly_plan?.weeks?.length}`,
);

// Verify User B CANNOT read User A's result, weekly_plan, monthly_plan, demographics, or answers!
const [rB, wB, mB, dB, sB, aB] = await Promise.all([
  clientB.from('diagnostic_results').select('id').eq('session_id', sessA.id),
  clientB.from('weekly_plans').select('id').eq('session_id', sessA.id),
  clientB.from('monthly_plans').select('id').eq('session_id', sessA.id),
  clientB.from('demographics').select('id').eq('id', demoA.id),
  clientB.from('test_sessions').select('id').eq('id', sessA.id),
  clientB.from('user_answers').select('id').eq('session_id', sessA.id),
]);
const leakedRows = [rB, wB, mB, dB, sB, aB].reduce((sum, x) => sum + (x.data?.length ?? 0), 0);
check('RLS Isolation: User B reads 0 rows across all 6 user-owned tables', leakedRows === 0, `leaked=${leakedRows}`);

// Verify non-admin blocked from admin RPCs!
const { data: adminStatus } = await clientA.rpc('get_admin_status');
const { error: adminDataErr } = await clientA.rpc('admin_get_analytics_dataset');
const { error: adminReportErr } = await clientA.rpc('admin_generate_research_report', { p_report_type: 'daily' });
check(
  'Security: Non-admin user gets is_admin=false & 403 on admin RPCs',
  adminStatus?.is_admin === false && Boolean(adminDataErr) && Boolean(adminReportErr),
  `is_admin=${adminStatus?.is_admin}`,
);

process.exit(failures > 0 ? 1 : 0);
