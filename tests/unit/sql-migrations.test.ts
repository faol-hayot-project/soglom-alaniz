import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Phase 2 — SQL migration static integrity', () => {
  const migrationDir = path.resolve(process.cwd(), 'supabase/migrations');
  const m1 = fs.readFileSync(path.join(migrationDir, '0001_initial_schema.sql'), 'utf8');
  const m2 = fs.readFileSync(path.join(migrationDir, '0002_rls_policies.sql'), 'utf8');
  const m3 = fs.readFileSync(path.join(migrationDir, '0003_seed_methodology_v1.sql'), 'utf8');

  it('parses every ::jsonb literal in schema and seed migrations cleanly', () => {
    const combined = `${m1}\n${m3}`;
    const re = /'((?:''|[^'])*)'::jsonb/g;
    let match: RegExpExecArray | null;
    let count = 0;
    while ((match = re.exec(combined)) !== null) {
      count++;
      const raw = match[1].replace(/''/g, "'");
      expect(() => JSON.parse(raw), `Invalid JSONB #${count}: ${raw.slice(0, 80)}`).not.toThrow();
    }
    expect(count).toBeGreaterThanOrEqual(45);
  });

  it('enables RLS on all 16 required public tables and never uses deprecated auth.role() or user_metadata', () => {
    const requiredTables = [
      'admin_users',
      'methodology_versions',
      'users',
      'demographics',
      'questions',
      'answer_options',
      'test_sessions',
      'user_answers',
      'diagnostic_results',
      'recommendations',
      'plan_templates',
      'weekly_plans',
      'monthly_plans',
      'plan_task_progress',
      'research_reports',
      'admin_audit_log',
    ];

    for (const table of requiredTables) {
      expect(m2).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }

    const executableSql = m2.replace(/--.*$/gm, '');
    expect(executableSql).not.toMatch(/auth\.role\s*\(/i);
    expect(executableSql).not.toMatch(/user_metadata/i);
  });

  it('seeds all 20 unique question variables q01..q20 and Q10 age scoring matrix', () => {
    const qVars = [...m3.matchAll(/'(q\d{2}_[a-z_]+)'/g)].map((m) => m[1]);
    const uniqueQVars = new Set(qVars);
    expect(uniqueQVars.size).toBe(20);
    expect(m3).toContain('q10_sleep_duration');
    expect(m3).toContain('"15-18"');
    expect(m3).toContain('"60+"');
  });

  it('locks down code-only admin auth tables in private schema with bcrypt and rate limiting', () => {
    const m6 = fs.readFileSync(path.join(migrationDir, '0006_code_only_admin_auth.sql'), 'utf8');
    expect(m6).toContain('ALTER TABLE private.admin_access_codes ENABLE ROW LEVEL SECURITY;');
    expect(m6).toContain('ALTER TABLE private.admin_code_sessions ENABLE ROW LEVEL SECURITY;');
    expect(m6).toContain('REVOKE ALL ON TABLE private.admin_access_codes FROM PUBLIC, anon, authenticated;');
    expect(m6).toContain('REVOKE ALL ON TABLE private.admin_code_sessions FROM PUBLIC, anon, authenticated;');
    expect(m6).toContain('extensions.crypt(');
    expect(m6).toContain('private.check_rate_limit(');
    expect(m6).toContain('public.admin_login_with_code(p_code text)');
    expect(m6).toContain('public.admin_logout_session()');
    expect(m6).toContain('public.admin_rotate_access_code(');
  });
});
