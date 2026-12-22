import { DOMAIN_BY_KEY, MEDICAL_DISCLAIMER_UZ, type DomainKey } from '../constants/domains';
import type { AgeGroupCode } from '../constants/regions';

export interface DbPlanTemplate {
  id: number;
  plan_type: 'weekly' | 'monthly';
  domain: DomainKey | null;
  fitness_tier: 'all' | 'low' | 'moderate' | 'high';
  age_band: 'all' | 'youth' | 'adult' | 'senior';
  day_or_week_number: number;
  title_uz: string;
  goal_uz: string;
  exercise_uz: string;
  nutrition_uz: string;
  rest_sleep_uz: string;
  tasks_uz: string[];
  expected_result_uz: string;
  safety_note_uz: string | null;
}

export interface GeneratedPlanTask {
  taskKey: string;
  textUz: string;
  domain?: DomainKey;
}

export interface GeneratedWeeklyDay {
  dayNumber: number;
  titleUz: string;
  goalUz: string;
  exerciseUz: string;
  nutritionUz: string;
  restSleepUz: string;
  tasks: GeneratedPlanTask[];
  expectedResultUz: string;
  safetyNoteUz: string;
}

export interface GeneratedMonthlyWeek {
  weekNumber: number;
  titleUz: string;
  goalUz: string;
  exerciseUz: string;
  nutritionUz: string;
  restSleepUz: string;
  tasks: GeneratedPlanTask[];
  expectedResultUz: string;
  safetyNoteUz: string;
}

export type FitnessTier = 'low' | 'moderate' | 'high';

export function resolveFitnessTier(physicalActivityPct: number | null): FitnessTier {
  if (physicalActivityPct === null || physicalActivityPct < 50) return 'low';
  if (physicalActivityPct < 80) return 'moderate';
  return 'high';
}

export function resolveAgeBand(ageGroup: AgeGroupCode): 'youth' | 'adult' | 'senior' {
  if (ageGroup === '15-18') return 'youth';
  if (ageGroup === '60+') return 'senior';
  return 'adult';
}

function buildSafetyPrefix(ageGroup: AgeGroupCode, fitnessTier: FitnessTier): string {
  const parts: string[] = [];
  if (ageGroup === '60+') {
    parts.push(
      "60+ yosh moslashuvi: keskin sakrash va og'ir yuklamalardan saqlaning; qulay sur'atda sayr va bo'g'im mashqlarini tanlang.",
    );
  } else if (ageGroup === '15-18') {
    parts.push(
      "O'smirlik (15–18 yosh) moslashuvi: o'suvchi organizm uchun muvozanatli tana vazni mashqlari va 8–10 soat uyqu ustuvor.",
    );
  }

  if (fitnessTier === 'low') {
    parts.push(
      "Boshlang'ich daraja: yuklamani minimal (10–20 daqiqa) darajadan boshlab, nafas qisilmasdan bosqichma-bosqich oshiring.",
    );
  } else if (fitnessTier === 'high') {
    parts.push(
      "Yuqori faollik darajasi: mashqlar orasida tiklanish va cho'zilish (stretching) ga alohida vaqt ajrating.",
    );
  }

  parts.push("Surunkali kasalliklaringiz bo'lsa, dasturni boshlashdan oldin shifokor bilan maslahatlashing.");
  return parts.join(' ');
}

export function generatePersonalizedPlans(params: {
  templates: DbPlanTemplate[];
  lowestDomains: DomainKey[];
  ageGroup: AgeGroupCode;
  physicalActivityPct: number | null;
}): {
  adaptedFitnessTier: FitnessTier;
  priorityDomains: DomainKey[];
  weeklyDays: GeneratedWeeklyDay[];
  monthlyWeeks: GeneratedMonthlyWeek[];
  medicalDisclaimerUz: string;
} {
  const { templates, lowestDomains, ageGroup, physicalActivityPct } = params;
  const fitnessTier = resolveFitnessTier(physicalActivityPct);
  const ageBand = resolveAgeBand(ageGroup);
  const safetyPrefix = buildSafetyPrefix(ageGroup, fitnessTier);

  const priorityDomains: DomainKey[] =
    lowestDomains.length > 0 ? lowestDomains.slice(0, 3) : ['physical_activity', 'nutrition', 'sleep'];

  const domainOverlayByKey = new Map<DomainKey, DbPlanTemplate>();
  for (const tpl of templates) {
    if (tpl.domain && !domainOverlayByKey.has(tpl.domain)) {
      domainOverlayByKey.set(tpl.domain, tpl);
    }
  }

  function pickBaseTemplate(planType: 'weekly' | 'monthly', num: number): DbPlanTemplate | null {
    const candidates = templates.filter(
      (t) => t.plan_type === planType && t.domain === null && t.day_or_week_number === num,
    );
    if (candidates.length === 0) return null;
    // Prefer most specific age_band & fitness_tier match
    candidates.sort((a, b) => {
      const scoreA = (a.age_band === ageBand ? 2 : 0) + (a.fitness_tier === fitnessTier ? 1 : 0);
      const scoreB = (b.age_band === ageBand ? 2 : 0) + (b.fitness_tier === fitnessTier ? 1 : 0);
      return scoreB - scoreA;
    });
    return candidates[0];
  }

  // 7-day weekly plan
  const weeklyDays: GeneratedWeeklyDay[] = [];
  for (let day = 1; day <= 7; day++) {
    const base = pickBaseTemplate('weekly', day);
    const focusDomain = priorityDomains[(day - 1) % priorityDomains.length];
    const overlay = domainOverlayByKey.get(focusDomain);
    const domainName = DOMAIN_BY_KEY.get(focusDomain)?.shortNameUz ?? focusDomain;

    const baseTasks: GeneratedPlanTask[] = (base?.tasks_uz ?? []).map((text, idx) => ({
      taskKey: `w_d${day}_t${idx + 1}`,
      textUz: text,
    }));

    const focusTaskText = overlay?.tasks_uz?.[day % Math.max(1, overlay.tasks_uz.length)];
    if (focusTaskText && !baseTasks.some((t) => t.textUz === focusTaskText)) {
      baseTasks.push({
        taskKey: `w_d${day}_focus_${focusDomain}`,
        textUz: `[Ustuvor: ${domainName}] ${focusTaskText}`,
        domain: focusDomain,
      });
    }

    const exerciseAdaptNote =
      ageGroup === '60+' || fitnessTier === 'low'
        ? " (Yumshoq moslashuv: qulay sur'atda 15–20 daqiqa yurish va bo'g'im mashqlari yetarli.)"
        : '';

    weeklyDays.push({
      dayNumber: day,
      titleUz: base?.title_uz ?? `${day}-kun: Sog'lom odatlar rejasi`,
      goalUz: `${base?.goal_uz ?? ''} Ustuvor yo'nalish: ${domainName}.`.trim(),
      exerciseUz: `${base?.exercise_uz ?? overlay?.exercise_uz ?? ''}${exerciseAdaptNote}`.trim(),
      nutritionUz: base?.nutrition_uz ?? overlay?.nutrition_uz ?? '',
      restSleepUz: base?.rest_sleep_uz ?? overlay?.rest_sleep_uz ?? '',
      tasks: baseTasks,
      expectedResultUz: base?.expected_result_uz ?? '',
      safetyNoteUz: `${base?.safety_note_uz ? `${base.safety_note_uz} ` : ''}${safetyPrefix}`,
    });
  }

  // 30-day monthly plan (4 structured weeks)
  const monthlyWeeks: GeneratedMonthlyWeek[] = [];
  for (let week = 1; week <= 4; week++) {
    const base = pickBaseTemplate('monthly', week);
    const focusDomain = priorityDomains[(week - 1) % priorityDomains.length];
    const overlay = domainOverlayByKey.get(focusDomain);
    const domainName = DOMAIN_BY_KEY.get(focusDomain)?.shortNameUz ?? focusDomain;

    const tasks: GeneratedPlanTask[] = (base?.tasks_uz ?? []).map((text, idx) => ({
      taskKey: `m_w${week}_t${idx + 1}`,
      textUz: text,
    }));

    if (overlay?.tasks_uz?.[0]) {
      tasks.push({
        taskKey: `m_w${week}_focus_${focusDomain}`,
        textUz: `[Ustuvor: ${domainName}] ${overlay.tasks_uz[0]}`,
        domain: focusDomain,
      });
    }

    monthlyWeeks.push({
      weekNumber: week,
      titleUz: base?.title_uz ?? `${week}-hafta`,
      goalUz: `${base?.goal_uz ?? ''} Fokus: ${priorityDomains.map((k) => DOMAIN_BY_KEY.get(k)?.shortNameUz ?? k).join(', ')}.`.trim(),
      exerciseUz:
        ageGroup === '60+' || fitnessTier === 'low'
          ? `${base?.exercise_uz ?? ''} (Yoshingiz/faolligingizga moslab yuklamani bosqichma-bosqich yumshoq oshiring.)`.trim()
          : (base?.exercise_uz ?? ''),
      nutritionUz: base?.nutrition_uz ?? '',
      restSleepUz: base?.rest_sleep_uz ?? '',
      tasks,
      expectedResultUz: base?.expected_result_uz ?? '',
      safetyNoteUz: `${base?.safety_note_uz ? `${base.safety_note_uz} ` : ''}${safetyPrefix}`,
    });
  }

  return {
    adaptedFitnessTier: fitnessTier,
    priorityDomains,
    weeklyDays,
    monthlyWeeks,
    medicalDisclaimerUz: MEDICAL_DISCLAIMER_UZ,
  };
}
