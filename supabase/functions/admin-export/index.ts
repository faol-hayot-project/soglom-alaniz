import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function csvEsc(val: unknown): string {
  if (val === null || val === undefined) return '';
  const s = String(val);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Server-side admin check via PostgreSQL RPC (never client-trusted)
  const { data: status, error: statusErr } = await client.rpc('get_admin_status');
  if (statusErr || !status?.is_admin) {
    return new Response(JSON.stringify({ error: 'Forbidden: admin huquqi talab qilinadi' }), {
      status: 403,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const body = await req.json().catch(() => ({}));
  const format: string = body.format || 'csv';
  const filters = body.filters || {};

  const { data: rows, error: dataErr } = await client.rpc('admin_get_analytics_dataset', {
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_region_code: filters.regionCode || null,
    p_district: filters.district || null,
    p_age_group: filters.ageGroup || null,
    p_sex: filters.sex || null,
    p_level: filters.level || null,
  });

  if (dataErr) {
    return new Response(JSON.stringify({ error: dataErr.message }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const dataset = Array.isArray(rows) ? rows : [];
  const qVars = Array.from({ length: 20 }, (_, i) => `q${String(i + 1).padStart(2, '0')}`);

  if (format === 'spss_csv' || format === 'csv') {
    const isSpss = format === 'spss_csv';
    const baseHeaders = isSpss
      ? [
          'anonymous_code',
          'methodology_code',
          'completed_date',
          'age',
          'age_group_code',
          'sex_code',
          'region_num',
          'is_minor',
          'stti_score',
          'level_code',
          'pct_physical_activity',
          'pct_nutrition',
          'pct_sleep',
          'pct_harmful_habits',
          'pct_mental_wellbeing',
          'pct_motivation',
        ]
      : [
          'anonymous_code',
          'methodology_code',
          'completed_date',
          'age',
          'age_group',
          'sex',
          'region_code',
          'district',
          'stti_score',
          'level',
          'pct_physical_activity',
          'pct_nutrition',
          'pct_sleep',
          'pct_harmful_habits',
          'pct_mental_wellbeing',
          'pct_motivation',
        ];

    const firstAnsKeys =
      dataset.length > 0 && dataset[0].answers
        ? Object.keys(dataset[0].answers).sort()
        : qVars;

    const lines = [
      [...baseHeaders, ...firstAnsKeys].map(csvEsc).join(','),
      ...dataset.map((r: Record<string, unknown>) => {
        const answers = (r.answers as Record<string, { spss_code?: number; score?: number | null }>) || {};
        const qCells = firstAnsKeys.map((k) =>
          isSpss ? (answers[k]?.spss_code ?? 98) : (answers[k]?.score ?? ''),
        );
        const core = isSpss
          ? [
              r.anonymous_code,
              r.methodology_code,
              String(r.completed_at ?? '').slice(0, 10),
              r.age,
              r.age_group_code,
              r.sex_code,
              r.region_num,
              r.is_minor ? 1 : 0,
              r.stti_score ?? '',
              r.level_code,
              r.pct_physical_activity ?? '',
              r.pct_nutrition ?? '',
              r.pct_sleep ?? '',
              r.pct_harmful_habits ?? '',
              r.pct_mental_wellbeing ?? '',
              r.pct_motivation ?? '',
            ]
          : [
              r.anonymous_code,
              r.methodology_code,
              String(r.completed_at ?? '').slice(0, 10),
              r.age,
              r.age_group,
              r.sex,
              r.region_code,
              r.district ?? '',
              r.stti_score ?? '',
              r.level,
              r.pct_physical_activity ?? '',
              r.pct_nutrition ?? '',
              r.pct_sleep ?? '',
              r.pct_harmful_habits ?? '',
              r.pct_mental_wellbeing ?? '',
              r.pct_motivation ?? '',
            ];
        return [...core, ...qCells].map(csvEsc).join(',');
      }),
    ];

    return new Response(`\uFEFF${lines.join('\r\n')}`, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="stti_${format}.csv"`,
      },
    });
  }

  return new Response(JSON.stringify({ count: dataset.length, data: dataset }), {
    status: 200,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
});
