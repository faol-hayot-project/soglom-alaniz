import { describe, expect, it } from 'vitest';
import {
  computeDiagnosticScore,
  resolveQuestionScore,
  type ScoringAnswerOption,
  type ScoringMethodologyConfig,
  type ScoringQuestion,
  type ScoringUserAnswer,
} from '@shared/scoring/engine';
import { LIFESTYLE_DOMAINS, type DomainKey } from '@shared/constants/domains';
import type { AgeGroupCode } from '@shared/constants/regions';

const Q10_AGE_MATRIX: ScoringMethodologyConfig['ageScoringRules'] = {
  q10_sleep_duration: {
    '15-18': { '1': 0, '2': 1, '3': 3, '4': 4, '5': 5, '6': 5, '7': 2 },
    '19-25': { '1': 0, '2': 2, '3': 4, '4': 5, '5': 5, '6': 3, '7': 1 },
    '26-35': { '1': 0, '2': 2, '3': 4, '4': 5, '5': 5, '6': 3, '7': 1 },
    '36-45': { '1': 0, '2': 2, '3': 4, '4': 5, '5': 5, '6': 3, '7': 1 },
    '46-60': { '1': 0, '2': 2, '3': 4, '4': 5, '5': 4, '6': 2, '7': 1 },
    '60+': { '1': 0, '2': 2, '3': 4, '4': 5, '5': 4, '6': 2, '7': 1 },
  },
};

function buildStandardMethodology(): {
  questions: ScoringQuestion[];
  options: ScoringAnswerOption[];
} {
  const domainPlan: Array<{ domain: DomainKey; order: number; count: number }> =
    LIFESTYLE_DOMAINS.map((d) => ({ domain: d.key, order: d.order, count: d.questionCount }));

  const questions: ScoringQuestion[] = [];
  const options: ScoringAnswerOption[] = [];
  let qNum = 1;
  let optId = 100;

  for (const d of domainPlan) {
    for (let i = 0; i < d.count; i++) {
      const isQ10 = qNum === 10;
      const q: ScoringQuestion = {
        id: qNum,
        question_number: qNum,
        variable_name: isQ10 ? 'q10_sleep_duration' : `q${String(qNum).padStart(2, '0')}_item`,
        domain: d.domain,
        domain_order: d.order,
        weight: 1,
        max_score: 5,
        is_age_adjusted: isQ10,
      };
      questions.push(q);

      if (isQ10) {
        const adultScores = [0, 2, 4, 5, 5, 3, 1];
        adultScores.forEach((sc, idx) => {
          options.push({
            id: optId++,
            question_id: q.id,
            option_code: idx + 1,
            score: sc,
            is_prefer_not_to_answer: false,
          });
        });
      } else {
        for (const sc of [5, 4, 3, 2, 0]) {
          options.push({
            id: optId++,
            question_id: q.id,
            option_code: sc,
            score: sc,
            is_prefer_not_to_answer: false,
          });
        }
      }

      options.push({
        id: optId++,
        question_id: q.id,
        option_code: 99,
        score: null,
        is_prefer_not_to_answer: true,
      });

      qNum++;
    }
  }

  return { questions, options };
}

function findOption(options: ScoringAnswerOption[], questionId: number, optionCode: number) {
  const opt = options.find((o) => o.question_id === questionId && o.option_code === optionCode);
  if (!opt) throw new Error(`Option not found q=${questionId} code=${optionCode}`);
  return opt;
}

describe('Phase 4 — Authoritative STTI Scoring Engine', () => {
  const { questions, options } = buildStandardMethodology();
  const baseConfig: ScoringMethodologyConfig = {
    thresholds: { highMin: 80, mediumMin: 50 },
    completenessRules: { minTotalRatio: 0.7, minDomainRatio: 0.5 },
    ageScoringRules: Q10_AGE_MATRIX,
  };

  it('computes perfect 100 STTI score and high level when all 20 questions are answered optimally', () => {
    const answers: ScoringUserAnswer[] = questions.map((q) => {
      const code = q.question_number === 10 ? 4 : 5; // 7-8h optimal for 26-35
      return {
        question_id: q.id,
        answer_option_id: findOption(options, q.id, code).id,
        is_skipped: false,
        is_prefer_not_to_answer: false,
      };
    });

    const result = computeDiagnosticScore({
      questions,
      options,
      answers,
      ageGroup: '26-35',
      config: baseConfig,
    });

    expect(result.sttiScore).toBe(100);
    expect(result.level).toBe('high');
    expect(result.levelCode).toBe(3);
    expect(result.completenessStatus).toBe('complete');
    expect(result.answeredCount).toBe(20);
    expect(result.domainScores).toEqual({
      physical_activity: 25,
      nutrition: 20,
      sleep: 15,
      harmful_habits: 15,
      mental_wellbeing: 15,
      motivation: 10,
    });
    expect(result.medicalDisclaimerUz).toMatch(/tibbiy tashxis hisoblanmaydi/i);
  });

  it('NEVER counts prefer_not_to_answer or skipped as 0; renormalizes over answered questions', () => {
    // Answer 17 questions with max score (5) and skip/refuse 1 question in 3 different domains
    // Expected: STTI must remain 100.00 (NOT 85.00!), completenessStatus = 'renormalized'
    const answers: ScoringUserAnswer[] = questions.map((q) => {
      if (q.question_number === 1) {
        return {
          question_id: q.id,
          answer_option_id: null,
          is_skipped: true,
          is_prefer_not_to_answer: false,
        };
      }
      if (q.question_number === 13 || q.question_number === 16) {
        const pnta = findOption(options, q.id, 99);
        return {
          question_id: q.id,
          answer_option_id: pnta.id,
          is_skipped: false,
          is_prefer_not_to_answer: true,
        };
      }
      const code = q.question_number === 10 ? 4 : 5;
      return {
        question_id: q.id,
        answer_option_id: findOption(options, q.id, code).id,
        is_skipped: false,
        is_prefer_not_to_answer: false,
      };
    });

    const result = computeDiagnosticScore({
      questions,
      options,
      answers,
      ageGroup: '26-35',
      config: baseConfig,
    });

    expect(result.completenessStatus).toBe('renormalized');
    expect(result.answeredCount).toBe(17);
    expect(result.skippedCount).toBe(1);
    expect(result.preferNotToAnswerCount).toBe(2);
    expect(result.sttiScore).toBe(100);
    expect(result.domainPercentages.physical_activity).toBe(100);
    expect(result.domainScores.physical_activity).toBe(25);
    expect(result.domainPercentages.harmful_habits).toBe(100);
    expect(result.domainScores.harmful_habits).toBe(15);
    expect(result.domainPercentages.mental_wellbeing).toBe(100);
    expect(result.level).toBe('high');

    // Verify skipped & prefer_not_to_answer resolved scores are strictly NULL, never 0
    const q1Res = result.resolvedAnswers.find((r) => r.questionId === 1);
    const q13Res = result.resolvedAnswers.find((r) => r.questionId === 13);
    expect(q1Res?.resolvedScore).toBeNull();
    expect(q13Res?.resolvedScore).toBeNull();
  });

  it('marks result as incomplete when total answered < 70% OR any domain has < 50% answered', () => {
    // Case A: Only 10 questions answered (< 14)
    const sparseAnswers: ScoringUserAnswer[] = questions.slice(0, 10).map((q) => ({
      question_id: q.id,
      answer_option_id: findOption(options, q.id, q.question_number === 10 ? 4 : 5).id,
      is_skipped: false,
      is_prefer_not_to_answer: false,
    }));

    const resA = computeDiagnosticScore({
      questions,
      options,
      answers: sparseAnswers,
      ageGroup: '26-35',
      config: baseConfig,
    });
    expect(resA.completenessStatus).toBe('incomplete');
    expect(resA.level).toBe('incomplete');
    expect(resA.levelCode).toBe(0);

    // Case B: 18/20 answered (90% total), BUT both Motivation questions (Q19, Q20) are skipped (0% in domain!)
    const missingDomainAnswers: ScoringUserAnswer[] = questions
      .filter((q) => q.domain !== 'motivation')
      .map((q) => ({
        question_id: q.id,
        answer_option_id: findOption(options, q.id, q.question_number === 10 ? 4 : 5).id,
        is_skipped: false,
        is_prefer_not_to_answer: false,
      }));

    const resB = computeDiagnosticScore({
      questions,
      options,
      answers: missingDomainAnswers,
      ageGroup: '26-35',
      config: baseConfig,
    });
    expect(resB.completenessStatus).toBe('incomplete');
    expect(resB.level).toBe('incomplete');
    expect(resB.domainCompleteness.motivation.sufficient).toBe(false);
    expect(resB.domainPercentages.motivation).toBeNull();
  });

  it('applies age-adjusted Q10 sleep duration scoring across age groups', () => {
    const q10 = questions.find((q) => q.question_number === 10)!;
    const opt9to10h = findOption(options, q10.id, 6); // 9-10 hours

    const teenScore = resolveQuestionScore(q10, opt9to10h, '15-18', Q10_AGE_MATRIX);
    const adultScore = resolveQuestionScore(q10, opt9to10h, '26-35', Q10_AGE_MATRIX);
    const seniorScore = resolveQuestionScore(q10, opt9to10h, '60+', Q10_AGE_MATRIX);

    expect(teenScore).toBe(5); // 9-10h is optimal for teens (15-18)
    expect(adultScore).toBe(3); // 9-10h is slightly long for adults
    expect(seniorScore).toBe(2); // 9-10h is lower for 60+

    // Verify all 6 age groups resolve cleanly for option 4 (7-8h)
    const opt7to8h = findOption(options, q10.id, 4);
    const expectedByGroup: Record<AgeGroupCode, number> = {
      '15-18': 4,
      '19-25': 5,
      '26-35': 5,
      '36-45': 5,
      '46-60': 5,
      '60+': 5,
    };
    for (const [group, expected] of Object.entries(expectedByGroup)) {
      expect(resolveQuestionScore(q10, opt7to8h, group as AgeGroupCode, Q10_AGE_MATRIX)).toBe(
        expected,
      );
    }
  });

  it('identifies the exact 3 lowest domains and classifies medium & needs_attention thresholds', () => {
    // Give specific scores per domain:
    // physical_activity=2 (40%), nutrition=3 (60%), sleep=0 (0%), harmful_habits=5 (100%), mental=2 (40%), motivation=5 (100%)
    const domainTargetCode: Record<DomainKey, number> = {
      physical_activity: 2, // 40% (max 25)
      nutrition: 3, // 60% (max 20)
      sleep: 0, // 0% (Q10 code 1 = 0, Q11-12 = 0)
      harmful_habits: 5, // 100%
      mental_wellbeing: 2, // 40% (max 15)
      motivation: 5, // 100%
    };

    const answers: ScoringUserAnswer[] = questions.map((q) => {
      const code = q.question_number === 10 ? 1 : domainTargetCode[q.domain];
      return {
        question_id: q.id,
        answer_option_id: findOption(options, q.id, code).id,
        is_skipped: false,
        is_prefer_not_to_answer: false,
      };
    });

    const result = computeDiagnosticScore({
      questions,
      options,
      answers,
      ageGroup: '26-35',
      config: baseConfig,
    });

    // Expected total: 10 + 12 + 0 + 15 + 6 + 10 = 53
    expect(result.sttiScore).toBe(53);
    expect(result.level).toBe('medium');
    expect(result.levelCode).toBe(2);
    // Lowest 3: sleep (0%), physical_activity (40%, max 25 > mental max 15), mental_wellbeing (40%)
    expect(result.lowestDomains).toEqual(['sleep', 'physical_activity', 'mental_wellbeing']);

    // Custom admin-edited thresholds (mediumMin = 60 -> 53 becomes needs_attention)
    const strictResult = computeDiagnosticScore({
      questions,
      options,
      answers,
      ageGroup: '26-35',
      config: { ...baseConfig, thresholds: { highMin: 85, mediumMin: 60 } },
    });
    expect(strictResult.level).toBe('needs_attention');
    expect(strictResult.levelCode).toBe(1);
  });

  it('handles 0 answered questions gracefully without NaN or division by zero', () => {
    const result = computeDiagnosticScore({
      questions,
      options,
      answers: [],
      ageGroup: '26-35',
      config: baseConfig,
    });

    expect(result.sttiScore).toBeNull();
    expect(result.completenessStatus).toBe('incomplete');
    expect(result.level).toBe('incomplete');
    expect(result.lowestDomains).toEqual([]);
    expect(result.skippedCount).toBe(20);
  });
});
