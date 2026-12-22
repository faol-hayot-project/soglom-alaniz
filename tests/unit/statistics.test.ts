import { describe, expect, it } from 'vitest';
import {
  compareMultipleGroups,
  compareTwoGroups,
  computeCorrelation,
  computeDescriptiveStats,
  computeReliability,
  kruskalWallisTest,
  mannWhitneyUTest,
  oneWayAnova,
  welchTTest,
} from '@shared/statistics/engine';

describe('Phase 8 — Verified Statistical Engine (cross-checked against analytical / R / SciPy reference values)', () => {
  it('computes exact descriptive statistics (R type-7 quantiles)', () => {
    const stats = computeDescriptiveStats([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(stats.n).toBe(8);
    expect(stats.mean).toBe(5);
    expect(stats.median).toBe(4.5);
    expect(stats.sd).toBeCloseTo(2.1381, 4);
    expect(stats.q1).toBe(4);
    expect(stats.q3).toBe(5.5);
    expect(stats.iqr).toBe(1.5);
    expect(stats.min).toBe(2);
    expect(stats.max).toBe(9);
  });

  it('matches exact analytical Welch t-test and Cohen d', () => {
    const res = welchTTest([10, 12, 14, 16, 18], [20, 22, 24, 26, 28]);
    expect(res).not.toBeNull();
    expect(res!.statistic).toBeCloseTo(-5.0, 4);
    expect(res!.df).toBeCloseTo(8.0, 4);
    expect(res!.pValue).toBeCloseTo(0.0011, 3);
    expect(res!.cohensD).toBeCloseTo(-3.1623, 3);
  });

  it('matches exact Mann-Whitney U with continuity correction and rank-biserial r', () => {
    const res = mannWhitneyUTest([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]);
    expect(res).not.toBeNull();
    expect(res!.uStatistic).toBe(0);
    expect(res!.zStatistic).toBeCloseTo(-2.5067, 3);
    expect(res!.pValue).toBeCloseTo(0.0122, 3);
    expect(res!.rankBiserialR).toBe(-1);
  });

  it('matches exact closed-form One-Way ANOVA F, p-value, and eta-squared', () => {
    // Analytical closed form for df1=2: P(F_{2,6} >= 27) = (1 + 2*27/6)^(-3) = 0.001 exact
    const res = oneWayAnova([
      [2, 3, 4],
      [5, 6, 7],
      [8, 9, 10],
    ]);
    expect(res).not.toBeNull();
    expect(res!.fStatistic).toBe(27);
    expect(res!.dfBetween).toBe(2);
    expect(res!.dfWithin).toBe(6);
    expect(res!.pValue).toBeCloseTo(0.001, 4);
    expect(res!.etaSquared).toBeCloseTo(0.9, 4);
  });

  it('matches exact closed-form Kruskal-Wallis H, chi2 p-value, and epsilon-squared', () => {
    // Analytical closed form for df=2: H=7.2, P(Chi2_2 >= 7.2) = exp(-3.6) = 0.02732
    const res = kruskalWallisTest([
      [2, 3, 4],
      [5, 6, 7],
      [8, 9, 10],
    ]);
    expect(res).not.toBeNull();
    expect(res!.hStatistic).toBeCloseTo(7.2, 4);
    expect(res!.df).toBe(2);
    expect(res!.pValue).toBeCloseTo(0.0273, 4);
    expect(res!.epsilonSquared).toBeCloseTo(0.8667, 4);
  });

  it('auto-selects non-parametric tests on small samples and parametric on large normal-like samples', () => {
    const small = compareTwoGroups(
      { label: 'Erkak', values: [50, 55, 60, 62, 65] },
      { label: 'Ayol', values: [70, 75, 80, 82, 85] },
    );
    expect(small.selectedTest).toBe('mann_whitney');

    // Construct two n=35 symmetric samples
    const g1 = Array.from({ length: 35 }, (_, i) => 50 + ((i - 17) * 0.6));
    const g2 = Array.from({ length: 35 }, (_, i) => 70 + ((i - 17) * 0.6));
    const large = compareTwoGroups({ label: 'A', values: g1 }, { label: 'B', values: g2 });
    expect(large.selectedTest).toBe('welch_t');
    expect(large.pValue!).toBeLessThan(0.001);

    const multiSmall = compareMultipleGroups([
      { label: 'G1', values: [20, 25, 30] },
      { label: 'G2', values: [50, 55, 60] },
      { label: 'G3', values: [80, 85, 90] },
    ]);
    expect(multiSmall.selectedTest).toBe('kruskal_wallis');
  });

  it('matches exact Pearson r, Spearman rho, and Student-t p-values', () => {
    const res = computeCorrelation([1, 2, 3, 4, 5, 6], [2, 1, 4, 3, 6, 5]);
    expect(res.n).toBe(6);
    expect(res.pearsonR).toBeCloseTo(14.5 / 17.5, 4);
    expect(res.pearsonP).toBeCloseTo(0.0416, 3);
    expect(res.spearmanRho).toBeCloseTo(14.5 / 17.5, 4);
    expect(res.spearmanP).toBeCloseTo(0.0416, 3);
  });

  it('matches exact analytical Cronbach alpha (57/58) and computes valid McDonald omega', () => {
    const res = computeReliability([
      [1, 2, 1],
      [2, 3, 2],
      [4, 4, 3],
      [5, 5, 4],
    ]);
    expect(res.completeCases).toBe(4);
    expect(res.itemCount).toBe(3);
    expect(res.cronbachAlpha).toBeCloseTo(57 / 58, 4);
    expect(res.mcdonaldOmega).not.toBeNull();
    expect(res.mcdonaldOmega!).toBeGreaterThan(0.95);
    expect(res.mcdonaldOmega!).toBeLessThanOrEqual(1.0);
  });
});
