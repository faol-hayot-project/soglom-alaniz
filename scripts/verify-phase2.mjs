import fs from 'node:fs';
import path from 'node:path';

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

if (!url || !key) {
  console.error('XATO: VITE_SUPABASE_URL yoki VITE_SUPABASE_PUBLISHABLE_KEY topilmadi');
  process.exit(1);
}

async function getJson(endpoint) {
  const res = await fetch(`${url}${endpoint}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? '[OK]' : '[FAIL]'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const authSettings = await getJson('/auth/v1/settings');
check(
  'Auth anonymous sign-ins enabled',
  authSettings.status === 200 && authSettings.data?.external?.anonymous_users === true,
  `anonymous_users=${authSettings.data?.external?.anonymous_users}`,
);

const mv = await getJson('/rest/v1/methodology_versions?select=id,code,version_number,status,thresholds');
check(
  'methodology_versions active v1.0 seeded',
  mv.status === 200 && Array.isArray(mv.data) && mv.data.length === 1 && mv.data[0].code === 'v1.0',
  `status=${mv.status}, rows=${Array.isArray(mv.data) ? mv.data.length : JSON.stringify(mv.data)}`,
);

const qs = await getJson('/rest/v1/questions?select=id,question_number,variable_name,domain,max_score,is_age_adjusted&order=question_number.asc');
const qSum = Array.isArray(qs.data) ? qs.data.reduce((s, q) => s + Number(q.max_score), 0) : 0;
check(
  'questions: 20 questions totaling 100 max score',
  qs.status === 200 && Array.isArray(qs.data) && qs.data.length === 20 && qSum === 100,
  `count=${Array.isArray(qs.data) ? qs.data.length : 0}, maxSum=${qSum}`,
);

const opts = await getJson('/rest/v1/answer_options?select=id,option_code,score,is_prefer_not_to_answer');
const pnta = Array.isArray(opts.data) ? opts.data.filter((o) => o.is_prefer_not_to_answer) : [];
const allPntaNull = pnta.every((o) => o.score === null && o.option_code === 99);
check(
  'answer_options: 122 options & 20 prefer_not_to_answer with score=NULL',
  opts.status === 200 && Array.isArray(opts.data) && opts.data.length === 122 && pnta.length === 20 && allPntaNull,
  `count=${Array.isArray(opts.data) ? opts.data.length : 0}, pnta=${pnta.length}, allNull=${allPntaNull}`,
);

const recs = await getJson('/rest/v1/recommendations?select=id,scope,domain');
check(
  'recommendations: 24 seeded (6 general + 18 domain)',
  recs.status === 200 && Array.isArray(recs.data) && recs.data.length === 24,
  `count=${Array.isArray(recs.data) ? recs.data.length : 0}`,
);

const plans = await getJson('/rest/v1/plan_templates?select=id,plan_type');
check(
  'plan_templates: 17 seeded (7 weekly + 4 monthly + 6 domain focus)',
  plans.status === 200 && Array.isArray(plans.data) && plans.data.length === 17,
  `count=${Array.isArray(plans.data) ? plans.data.length : 0}`,
);

// Verify anon cannot read private/user/admin tables
for (const restricted of [
  'users',
  'demographics',
  'test_sessions',
  'user_answers',
  'diagnostic_results',
  'weekly_plans',
  'monthly_plans',
  'admin_users',
  'research_reports',
  'admin_audit_log',
]) {
  const res = await getJson(`/rest/v1/${restricted}?select=id&limit=5`);
  const blocked = res.status === 401 || res.status === 403 || (res.status === 200 && Array.isArray(res.data) && res.data.length === 0);
  check(`RLS blocks anon access to ${restricted}`, blocked, `http=${res.status}`);
}

process.exit(failures > 0 ? 1 : 0);
