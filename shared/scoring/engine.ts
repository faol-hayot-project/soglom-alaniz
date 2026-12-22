import {
  DEFAULT_STTI_THRESHOLDS,
  LIFESTYLE_DOMAINS,
  MEDICAL_DISCLAIMER_UZ,
  type DomainKey,
  type SttiLevel,
  type SttiThresholds,
} from '../constants/domains';
import type { AgeGroupCode } from '../constants/regions';

export interface ScoringQuestion {
  id: number;
  question_number: number;
  variable_name: string;
  domain: DomainKey;
  domain_order: number;
  weight: number;
  max_score: number;
  is_age_adjusted: boolean;
}

export interface ScoringAnswerOption {
  id: number;
  question_id: number;
  option_code: number;
  score: number | null;
  is_prefer_not_to_answer: boolean;
}

export interface ScoringUserAnswer {
  question_id: number;
  answer_option_id: number | null;
  is_skipped: boolean;
  is_prefer_not_to_answer: boolean;
}

export interface ScoringMethodologyConfig {
  thresholds?: SttiThresholds;
  completenessRules?: {
    minTotalRatio: number;
    minDomainRatio: number;
  };
  ageScoringRules?: Record<string, Record<string, Record<string, number>>>;
}

export interface DomainCompletenessResult {
  answered: number;
  total: number;
  skipped: number;
  preferNotToAnswer: number;
  ratio: number;
  sufficient: boolean;
}

export interface ResolvedAnswerScore {
  questionId: number;
  resolvedScore: number | null;
  isSkipped: boolean;
  isPreferNotToAnswer: boolean;
}

export interface DiagnosticScoringOutput {
  sttiScore: number | null;
  level: SttiLevel;
  levelCode: 0 | 1 | 2 | 3;
  completenessStatus: 'complete' | 'renormalized' | 'incomplete';
  answeredCount: number;
  totalQuestions: number;
  skippedCount: number;
  preferNotToAnswerCount: number;
  domainScores: Record<DomainKey, number | null>;
  domainPercentages: Record<DomainKey, number | null>;
  domainCompleteness: Record<DomainKey, DomainCompletenessResult>;
  lowestDomains: DomainKey[];
  resolvedAnswers: ResolvedAnswerScore[];
  medicalDisclaimerUz: string;
  engineVersion: string;
}

export const SCORING_ENGINE_VERSION = '1.0.0';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function resolveQuestionScore(
  question: ScoringQuestion,
  option: ScoringAnswerOption | null,
  ageGroup: AgeGroupCode,
  ageScoringRules?: Record<string, Record<string, Record<string, number>>>,
): number | null {
  if (!option || option.is_prefer_not_to_answer) {
    return null;
  }

  if (question.is_age_adjusted && ageScoringRules) {
    const varRules = ageScoringRules[question.variable_name];
    const ageRules = varRules?.[ageGroup];
    const codeKey = String(option.option_code);
    if (ageRules && typeof ageRules[codeKey] === 'number' && Number.isFinite(ageRules[codeKey])) {
      return ageRules[codeKey];
    }
  }

  return option.score === null || option.score === undefined ? null : Number(option.score);
}

export function classifySttiLevel(
  sttiScore: number | null,
  completenessStatus: 'complete' | 'renormalized' | 'incomplete',
  thresholds: SttiThresholds = DEFAULT_STTI_THRESHOLDS,
): { level: SttiLevel; levelCode: 0 | 1 | 2 | 3 } {
  if (completenessStatus === 'incomplete' || sttiScore === null) {
    return { level: 'incomplete', levelCode: 0 };
  }
  if (sttiScore >= thresholds.highMin) {
    return { level: 'high', levelCode: 3 };
  }
  if (sttiScore >= thresholds.mediumMin) {
    return { level: 'medium', levelCode: 2 };
  }
  return { level: 'needs_attention', levelCode: 1 };
}

export function computeDiagnosticScore(params: {
  questions: ScoringQuestion[];
  options: ScoringAnswerOption[];
  answers: ScoringUserAnswer[];
  ageGroup: AgeGroupCode;
  config?: ScoringMethodologyConfig;
}): DiagnosticScoringOutput {
  const { questions, options, answers, ageGroup, config } = params;
  const thresholds = config?.thresholds ?? DEFAULT_STTI_THRESHOLDS;
  const minTotalRatio = config?.completenessRules?.minTotalRatio ?? 0.7;
  const minDomainRatio = config?.completenessRules?.minDomainRatio ?? 0.5;

  const optionById = new Map<number, ScoringAnswerOption>();
  for (const opt of options) {
    optionById.set(opt.id, opt);
  }

  const answerByQuestionId = new Map<number, ScoringUserAnswer>();
  for (const ans of answers) {
    answerByQuestionId.set(ans.question_id, ans);
  }

  // Group questions by domain
  const domainAgg = new Map<
    DomainKey,
    {
      weightedEarned: number;
      weightedMaxAnswered: number;
      weightedMaxTotal: number;
      answered: number;
      total: number;
      skipped: number;
      preferNotToAnswer: number;
    }
  >();

  for (const d of LIFESTYLE_DOMAINS) {
    domainAgg.set(d.key, {
      weightedEarned: 0,
      weightedMaxAnswered: 0,
      weightedMaxTotal: 0,
      answered: 0,
      total: 0,
      skipped: 0,
      preferNotToAnswer: 0,
    });
  }

  const resolvedAnswers: ResolvedAnswerScore[] = [];
  let totalAnswered = 0;
  let totalSkipped = 0;
  let totalPreferNot = 0;

  for (const q of questions) {
    const agg = domainAgg.get(q.domain);
    if (!agg) continue;

    const w = Number(q.weight);
    const maxScore = Number(q.max_score);
    agg.total += 1;
    agg.weightedMaxTotal += maxScore * w;

    const userAns = answerByQuestionId.get(q.id);
    if (!userAns || userAns.is_skipped) {
      agg.skipped += 1;
      totalSkipped += 1;
      resolvedAnswers.push({
        questionId: q.id,
        resolvedScore: null,
        isSkipped: true,
        isPreferNotToAnswer: false,
      });
      continue;
    }

    const opt = userAns.answer_option_id !== null ? optionById.get(userAns.answer_option_id) ?? null : null;
    if (userAns.is_prefer_not_to_answer || !opt || opt.is_prefer_not_to_answer) {
      agg.preferNotToAnswer += 1;
      totalPreferNot += 1;
      resolvedAnswers.push({
        questionId: q.id,
        resolvedScore: null,
        isSkipped: false,
        isPreferNotToAnswer: true,
      });
      continue;
    }

    const resolvedScore = resolveQuestionScore(q, opt, ageGroup, config?.ageScoringRules);
    if (resolvedScore === null) {
      agg.preferNotToAnswer += 1;
      totalPreferNot += 1;
      resolvedAnswers.push({
        questionId: q.id,
        resolvedScore: null,
        isSkipped: false,
        isPreferNotToAnswer: true,
      });
      continue;
    }

    // Clamp to valid [0, maxScore] defensively
    const clampedScore = Math.min(maxScore, Math.max(0, resolvedScore));
    agg.answered += 1;
    agg.weightedEarned += clampedScore * w;
    agg.weightedMaxAnswered += maxScore * w;
    totalAnswered += 1;

    resolvedAnswers.push({
      questionId: q.id,
      resolvedScore: round2(clampedScore),
      isSkipped: false,
      isPreferNotToAnswer: false,
    });
  }

  const totalQuestions = questions.length;
  const domainScores = {} as Record<DomainKey, number | null>;
  const domainPercentages = {} as Record<DomainKey, number | null>;
  const domainCompleteness = {} as Record<DomainKey, DomainCompletenessResult>;

  let anyDomainInsufficient = false;
  let validDomainScoreSum = 0;
  let validDomainMaxSum = 0;

  for (const d of LIFESTYLE_DOMAINS) {
    const agg = domainAgg.get(d.key)!;
    const ratio = agg.total > 0 ? agg.answered / agg.total : 1;
    const sufficient = agg.total === 0 ? true : ratio >= minDomainRatio;
    if (!sufficient) {
      anyDomainInsufficient = true;
    }

    domainCompleteness[d.key] = {
      answered: agg.answered,
      total: agg.total,
      skipped: agg.skipped,
      preferNotToAnswer: agg.preferNotToAnswer,
      ratio: round2(ratio),
      sufficient,
    };

    if (agg.answered > 0 && agg.weightedMaxAnswered > 0) {
      const pct = (agg.weightedEarned / agg.weightedMaxAnswered) * 100;
      const domainMaxCap = agg.weightedMaxTotal > 0 ? agg.weightedMaxTotal : d.maxScore;
      const scaledDomainScore = (pct / 100) * domainMaxCap;

      domainPercentages[d.key] = round2(pct);
      domainScores[d.key] = round2(scaledDomainScore);

      validDomainScoreSum += scaledDomainScore;
      validDomainMaxSum += domainMaxCap;
    } else {
      domainPercentages[d.key] = null;
      domainScores[d.key] = null;
    }
  }

  const totalRatio = totalQuestions > 0 ? totalAnswered / totalQuestions : 0;
  let completenessStatus: 'complete' | 'renormalized' | 'incomplete';
  if (totalQuestions > 0 && totalAnswered === totalQuestions) {
    completenessStatus = 'complete';
  } else if (totalRatio >= minTotalRatio && !anyDomainInsufficient) {
    completenessStatus = 'renormalized';
  } else {
    completenessStatus = 'incomplete';
  }

  const sttiScore =
    validDomainMaxSum > 0 ? round2((validDomainScoreSum / validDomainMaxSum) * 100) : null;

  const { level, levelCode } = classifySttiLevel(sttiScore, completenessStatus, thresholds);

  // Pick up to 3 lowest domains among answered domains (tie-break: larger maxScore, then domain order)
  const rankedDomains = LIFESTYLE_DOMAINS.filter((d) => domainPercentages[d.key] !== null).sort(
    (a, b) => {
      const pctDiff = (domainPercentages[a.key] ?? 0) - (domainPercentages[b.key] ?? 0);
      if (Math.abs(pctDiff) > 0.001) return pctDiff;
      if (b.maxScore !== a.maxScore) return b.maxScore - a.maxScore;
      return a.order - b.order;
    },
  );

  const lowestDomains = rankedDomains.slice(0, 3).map((d) => d.key);

  return {
    sttiScore,
    level,
    levelCode,
    completenessStatus,
    answeredCount: totalAnswered,
    totalQuestions,
    skippedCount: totalSkipped,
    preferNotToAnswerCount: totalPreferNot,
    domainScores,
    domainPercentages,
    domainCompleteness,
    lowestDomains,
    resolvedAnswers,
    medicalDisclaimerUz: MEDICAL_DISCLAIMER_UZ,
    engineVersion: SCORING_ENGINE_VERSION,
  };
}
