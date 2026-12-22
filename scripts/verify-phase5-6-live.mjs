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
const userA = authA.user.id;
const userB = authB.user.id;

await clientA.from('users').insert({ id: userA, is_anonymous: true });
await clientB.from('users').insert({ id: userB, is_anonymous: true });

const { data: mv } = await clientA.from('methodology_versions').select('id').eq('status', 'active').single();
const { data: qs } = await clientA.from('questions').select('*').eq('methodology_version_id', mv.id).order('display_order');
const { data: opts } = await clientA.from('answer_options').select('*').eq('methodology_version_id', mv.id);

const { data: demoA } = await clientA
  .from('demographics')
  .insert({
    user_id: userA,
    age: 64,
    age_group: '60+',
    age_group_code: 6,
    sex: 'male',
    sex_code: 1,
    region_code: 'SA',
    region_num: 10,
    research_consent: true,
    is_minor: false,
    guardian_consent_given: false,
  })
  .select('*')
  .single();

const { data: sessA } = await clientA
  .from('test_sessions')
  .insert({
    user_id: userA,
    demographics_id: demoA.id,
    methodology_version_id: mv.id,
    status: 'in_progress',
    current_step: 20,
  })
  .select('*')
  .single();

// Answer all 20 with low physical activity (code=2 -> 40%) and medium/high others
for (const q of qs) {
  const code = q.question_number === 10 ? 4 : q.domain === 'physical_activity' ? 2 : 4;
  const opt = opts.find((o) => o.question_id === q.id && o.option_code === code);
  await clientA.from('user_answers').upsert(
    {
      session_id: sessA.id,
      user_id: userA,
      question_id: q.id,
      answer_option_id: opt.id,
      is_skipped: false,
      is_prefer_not_to_answer: false,
      spss_value_code: opt.option_code,
    },
    { onConflict: 'session_id,question_id' },
  );
}

const { data: scored, error: scoreErr } = await clientA.rpc('score_test_session', { p_session_id: sessA.id });
check(
  'Senior (60+) low-activity plan adapted safely & prioritizes physical_activity',
  !scoreErr &&
    scored?.weekly_plan?.adapted_age_group === '60+' &&
    scored?.weekly_plan?.adapted_fitness_tier === 'low' &&
    scored?.result?.lowest_domains?.[0] === 'physical_activity' &&
    String(scored?.weekly_plan?.days?.[0]?.safetyNoteUz).includes('60+'),
  scoreErr?.message ??
    `age=${scored?.weekly_plan?.adapted_age_group}, tier=${scored?.weekly_plan?.adapted_fitness_tier}, lowest=${scored?.result?.lowest_domains?.join(',')}`,
);

// Persist task completion checkbox for User A
const firstTaskKey = scored.weekly_plan.days[0].tasks[0].taskKey;
const { data: progressRow, error: progErr } = await clientA
  .from('plan_task_progress')
  .upsert(
    {
      user_id: userA,
      session_id: sessA.id,
      plan_type: 'weekly',
      plan_id: scored.weekly_plan.id,
      day_or_week: 1,
      task_key: firstTaskKey,
      is_completed: true,
      completed_at: new Date().toISOString(),
    },
    { onConflict: 'plan_type,plan_id,task_key' },
  )
  .select('*')
  .single();
check('Phase 5: Task completion persisted to plan_task_progress', !progErr && progressRow?.is_completed === true, progErr?.message ?? firstTaskKey);

// Prove User B cannot read or mutate User A's task progress!
const { data: bProg } = await clientB.from('plan_task_progress').select('id').eq('session_id', sessA.id);
const { error: bMutateErr } = await clientB.from('plan_task_progress').insert({
  user_id: userB,
  session_id: sessA.id,
  plan_type: 'weekly',
  plan_id: scored.weekly_plan.id,
  day_or_week: 1,
  task_key: 'hacked_task',
  is_completed: true,
});
check(
  'Phase 6 RLS: User B cannot read or insert task progress on User A session',
  (bProg?.length ?? 0) === 0 && Boolean(bMutateErr),
  `bReads=${bProg?.length ?? 0}`,
);

// Verify User A reads DB recommendations (24 active)
const { data: recs } = await clientA.from('recommendations').select('id,scope').eq('methodology_version_id', mv.id);
check('Phase 5: Cabinet reads DB-driven recommendations (no hardcoding)', (recs?.length ?? 0) === 24, `count=${recs?.length}`);

process.exit(failures > 0 ? 1 : 0);
