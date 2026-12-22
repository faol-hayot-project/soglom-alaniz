import { describe, expect, it } from 'vitest';
import { validateClientEnv } from '@/lib/env';
import {
  LIFESTYLE_DOMAINS,
  TOTAL_MAX_SCORE,
  TOTAL_QUESTIONS_V1,
} from '@shared/constants/domains';
import { AGE_GROUPS, resolveAgeGroup, UZBEKISTAN_REGIONS } from '@shared/constants/regions';

describe('Phase 1 — Env safety and SPEC constants invariants', () => {
  it('allows empty Supabase config cleanly during initial setup', () => {
    const result = validateClientEnv({});
    expect(result.isSupabaseConfigured).toBe(false);
    expect(result.supabaseUrl).toBeNull();
    expect(result.supabasePublishableKey).toBeNull();
  });

  it('accepts valid public Supabase env vars', () => {
    const result = validateClientEnv({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_123456',
    });
    expect(result.isSupabaseConfigured).toBe(true);
    expect(result.supabaseUrl).toBe('https://example.supabase.co');
  });

  it('rejects any VITE_ env variable containing SERVICE_ROLE or SECRET', () => {
    expect(() =>
      validateClientEnv({
        VITE_SUPABASE_SERVICE_ROLE_KEY: 'danger',
      }),
    ).toThrow(/Xavfsizlik xatosi/);

    expect(() =>
      validateClientEnv({
        VITE_APP_SECRET: 'danger',
      }),
    ).toThrow(/Xavfsizlik xatosi/);
  });

  it('matches SPEC.md domain structure: 6 domains, 20 questions, total max score 100', () => {
    expect(LIFESTYLE_DOMAINS).toHaveLength(6);
    expect(TOTAL_QUESTIONS_V1).toBe(20);
    expect(TOTAL_MAX_SCORE).toBe(100);
    expect(LIFESTYLE_DOMAINS.map((d) => [d.key, d.questionCount, d.maxScore])).toEqual([
      ['physical_activity', 5, 25],
      ['nutrition', 4, 20],
      ['sleep', 3, 15],
      ['harmful_habits', 3, 15],
      ['mental_wellbeing', 3, 15],
      ['motivation', 2, 10],
    ]);
  });

  it('contains all 14 Uzbekistan regions with unique SPSS codes 1..14', () => {
    expect(UZBEKISTAN_REGIONS).toHaveLength(14);
    const spssCodes = UZBEKISTAN_REGIONS.map((r) => r.spssCode);
    expect(spssCodes).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });

  it('resolves all 6 SPEC age groups accurately', () => {
    expect(AGE_GROUPS).toHaveLength(6);
    expect(resolveAgeGroup(15).code).toBe('15-18');
    expect(resolveAgeGroup(18).code).toBe('15-18');
    expect(resolveAgeGroup(19).code).toBe('19-25');
    expect(resolveAgeGroup(26).code).toBe('26-35');
    expect(resolveAgeGroup(40).code).toBe('36-45');
    expect(resolveAgeGroup(55).code).toBe('46-60');
    expect(resolveAgeGroup(61).code).toBe('60+');
  });
});
