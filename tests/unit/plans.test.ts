import { describe, expect, it } from 'vitest';
import {
  generatePersonalizedPlans,
  resolveFitnessTier,
  type DbPlanTemplate,
} from '@shared/plans/generator';

function buildSeedTemplates(): DbPlanTemplate[] {
  const list: DbPlanTemplate[] = [];
  for (let d = 1; d <= 7; d++) {
    list.push({
      id: d,
      plan_type: 'weekly',
      domain: null,
      fitness_tier: 'all',
      age_band: 'all',
      day_or_week_number: d,
      title_uz: `${d}-kun`,
      goal_uz: `${d}-kun maqsadi.`,
      exercise_uz: '20-30 daqiqa piyoda yurish.',
      nutrition_uz: 'Meva-sabzavot va suv.',
      rest_sleep_uz: 'Ekransiz barqaror uyqu.',
      tasks_uz: [`${d}-kun vazifa 1`, `${d}-kun vazifa 2`],
      expected_result_uz: `${d}-kun kutilayotgan natija.`,
      safety_note_uz: 'Shifokor bilan maslahatlashing.',
    });
  }
  for (let w = 1; w <= 4; w++) {
    list.push({
      id: 100 + w,
      plan_type: 'monthly',
      domain: null,
      fitness_tier: 'all',
      age_band: 'all',
      day_or_week_number: w,
      title_uz: `${w}-hafta`,
      goal_uz: `${w}-hafta maqsadi.`,
      exercise_uz: 'Haftalik mashqlar.',
      nutrition_uz: 'Haftalik ovqatlanish.',
      rest_sleep_uz: 'Haftalik uyqu rejimi.',
      tasks_uz: [`${w}-hafta vazifa 1`],
      expected_result_uz: `${w}-hafta natijasi.`,
      safety_note_uz: null,
    });
  }
  list.push({
    id: 201,
    plan_type: 'weekly',
    domain: 'sleep',
    fitness_tier: 'all',
    age_band: 'all',
    day_or_week_number: 1,
    title_uz: 'Ustuvor uyqu',
    goal_uz: 'Uyquni tiklash',
    exercise_uz: 'Ertalabki sayr',
    nutrition_uz: 'Kofeinni cheklash',
    rest_sleep_uz: '23:00 gacha uxlash',
    tasks_uz: ['Uxlashdan 45 daqiqa oldin telefonni qo‘yish'],
    expected_result_uz: 'Tetik uyg‘onish',
    safety_note_uz: null,
  });
  return list;
}

describe('Phase 5 — DB-driven 7-day and 30-day plan generator', () => {
  const templates = buildSeedTemplates();

  it('generates 7 daily entries and 4 weekly entries prioritizing the 3 lowest domains', () => {
    const out = generatePersonalizedPlans({
      templates,
      lowestDomains: ['sleep', 'nutrition', 'physical_activity'],
      ageGroup: '60+',
      physicalActivityPct: 35,
    });

    expect(out.adaptedFitnessTier).toBe('low');
    expect(out.priorityDomains).toEqual(['sleep', 'nutrition', 'physical_activity']);
    expect(out.weeklyDays).toHaveLength(7);
    expect(out.monthlyWeeks).toHaveLength(4);
    expect(out.weeklyDays[0].safetyNoteUz).toMatch(/60\+ yosh moslashuvi/);
    expect(out.weeklyDays[0].safetyNoteUz).toMatch(/shifokor bilan maslahatlashing/i);
    expect(out.weeklyDays[0].tasks.some((t) => t.domain === 'sleep')).toBe(true);
    expect(out.medicalDisclaimerUz).toMatch(/tibbiy tashxis hisoblanmaydi/i);
  });

  it('maps physical activity percentages to fitness tiers correctly', () => {
    expect(resolveFitnessTier(null)).toBe('low');
    expect(resolveFitnessTier(49.9)).toBe('low');
    expect(resolveFitnessTier(50)).toBe('moderate');
    expect(resolveFitnessTier(79.9)).toBe('moderate');
    expect(resolveFitnessTier(80)).toBe('high');
  });
});
