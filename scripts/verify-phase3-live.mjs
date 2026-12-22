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

// 1. Anonymous sign-in for User A & User B
const { data: authA, error: errA } = await clientA.auth.signInAnonymously();
check('User A anonymous sign-in', !errA && Boolean(authA.user), errA?.message ?? authA.user?.id);

const { data: authB, error: errB } = await clientB.auth.signInAnonymously();
check('User B anonymous sign-in', !errB && Boolean(authB.user), errB?.message ?? authB.user?.id);

const userAId = authA.user.id;
const userBId = authB.user.id;

// 2. Create anonymous profile with STT-YYYY-XXXXXX code
const { data: profA, error: profAErr } = await clientA
  .from('users')
  .insert({ id: userAId, is_anonymous: true })
  .select('*')
  .single();
check(
  'User A anonymous code assigned',
  !profAErr && /^STT-\d{4}-[A-Z0-9]{6}$/.test(profA?.anonymous_code ?? ''),
  profAErr?.message ?? profA?.anonymous_code,
);

await clientB.from('users').insert({ id: userBId, is_anonymous: true }).select('*').single();

// 3. Fetch active methodology & questions
const { data: mv } = await clientA
  .from('methodology_versions')
  .select('id,code')
  .eq('status', 'active')
  .single();
const { data: qs } = await clientA
  .from('questions')
  .select('id,question_number,variable_name')
  .eq('methodology_version_id', mv.id)
  .order('display_order', { ascending: true });
const { data: opts } = await clientA
  .from('answer_options')
  .select('id,question_id,option_code,score,is_prefer_not_to_answer')
  .eq('methodology_version_id', mv.id);

// 4. Insert minor demographics + guardian consent for User A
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
    district: 'Yunusobod',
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
check('User A minor demographics + guardian consent saved', !demoErr && Boolean(demoA?.id), demoErr?.message ?? `id=${demoA?.id}`);

// 5. Create test_session bound to active methodology_version_id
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
check('User A test session created', !sessErr && sessA?.methodology_version_id === mv.id, sessErr?.message ?? `id=${sessA?.id}`);

// 6. Autosave answer + attempt to forge resolved_score=5 -> trigger must force NULL!
const q1 = qs[0];
const q1Opt = opts.find((o) => o.question_id === q1.id && o.option_code === 4);
const { data: ans1, error: ans1Err } = await clientA
  .from('user_answers')
  .upsert(
    {
      session_id: sessA.id,
      user_id: userAId,
      question_id: q1.id,
      answer_option_id: q1Opt.id,
      is_skipped: false,
      is_prefer_not_to_answer: false,
      resolved_score: 5, // attempted client forgery!
      spss_value_code: q1Opt.option_code,
    },
    { onConflict: 'session_id,question_id' },
  )
  .select('*')
  .single();
check(
  'User A autosave works & trigger strips client-forged resolved_score to NULL',
  !ans1Err && ans1?.resolved_score === null && ans1?.spss_value_code === 4,
  ans1Err?.message ?? `resolved_score=${ans1?.resolved_score}, code=${ans1?.spss_value_code}`,
);

// 7. Change answer (upsert) + save prefer_not_to_answer (code 99) + skipped (code 98)
const q2 = qs[1];
const q2Pnta = opts.find((o) => o.question_id === q2.id && o.is_prefer_not_to_answer);
const { data: ans2, error: ans2Err } = await clientA
  .from('user_answers')
  .upsert(
    {
      session_id: sessA.id,
      user_id: userAId,
      question_id: q2.id,
      answer_option_id: q2Pnta.id,
      is_skipped: false,
      is_prefer_not_to_answer: true,
      spss_value_code: 99,
    },
    { onConflict: 'session_id,question_id' },
  )
  .select('*')
  .single();
check('Prefer not to answer saved with code=99 & NULL score', !ans2Err && ans2?.spss_value_code === 99 && ans2?.resolved_score === null, ans2Err?.message ?? '');

const q3 = qs[2];
const { data: ans3, error: ans3Err } = await clientA
  .from('user_answers')
  .upsert(
    {
      session_id: sessA.id,
      user_id: userAId,
      question_id: q3.id,
      answer_option_id: null,
      is_skipped: true,
      is_prefer_not_to_answer: false,
      spss_value_code: 98,
    },
    { onConflict: 'session_id,question_id' },
  )
  .select('*')
  .single();
check('Skipped question saved with code=98 & NULL score', !ans3Err && ans3?.spss_value_code === 98 && ans3?.resolved_score === null, ans3Err?.message ?? '');

// 8. RLS ISOLATION PROOF: User B CANNOT read User A's rows!
const { data: bSeesUsers } = await clientB.from('users').select('id').eq('id', userAId);
const { data: bSeesDemo } = await clientB.from('demographics').select('id').eq('id', demoA.id);
const { data: bSeesSess } = await clientB.from('test_sessions').select('id').eq('id', sessA.id);
const { data: bSeesAns } = await clientB.from('user_answers').select('id').eq('session_id', sessA.id);
check(
  'RLS isolation: User B reads 0 rows of User A (users, demographics, sessions, answers)',
  (bSeesUsers?.length ?? 0) === 0 &&
    (bSeesDemo?.length ?? 0) === 0 &&
    (bSeesSess?.length ?? 0) === 0 &&
    (bSeesAns?.length ?? 0) === 0,
  `counts=${[bSeesUsers?.length, bSeesDemo?.length, bSeesSess?.length, bSeesAns?.length].join(',')}`,
);

// 9. Client CANNOT insert directly into diagnostic_results
const { error: forgeResErr } = await clientA.from('diagnostic_results').insert({
  session_id: sessA.id,
  user_id: userAId,
  methodology_version_id: mv.id,
  stti_score: 100,
  level: 'high',
  level_code: 3,
  completeness_status: 'complete',
  answered_count: 20,
  total_questions: 20,
  domain_scores: {},
  domain_percentages: {},
  domain_completeness: {},
  lowest_domains: [],
  medical_disclaimer_uz: 'x',
});
check('RLS/Grants block client from forging diagnostic_results', Boolean(forgeResErr), forgeResErr?.message ?? '');

// Clean up: mark test session abandoned so zero completed test rows exist
await clientA.from('test_sessions').update({ status: 'abandoned' }).eq('id', sessA.id);

process.exit(failures > 0 ? 1 : 0);
