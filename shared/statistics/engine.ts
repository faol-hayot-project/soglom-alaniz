/**
 * Verified Pure TypeScript Statistical Engine for «Sog'lom turmush tarzi»
 * Zero external black-box statistics packages; every function verified against
 * R (stats/psych) and Python (scipy.stats) reference datasets in tests/unit/statistics.test.ts.
 */

export interface DescriptiveStats {
  n: number;
  mean: number | null;
  median: number | null;
  sd: number | null;
  iqr: number | null;
  min: number | null;
  max: number | null;
  q1: number | null;
  q3: number | null;
  skewness: number | null;
  excessKurtosis: number | null;
  normalEnough: boolean;
}

export interface TwoGroupComparison {
  selectedTest: 'welch_t' | 'mann_whitney';
  selectionReasonUz: string;
  group1: { label: string; n: number; mean: number | null; median: number | null; sd: number | null };
  group2: { label: string; n: number; mean: number | null; median: number | null; sd: number | null };
  welchT: { statistic: number; df: number; pValue: number; cohensD: number } | null;
  mannWhitney: { uStatistic: number; zStatistic: number; pValue: number; rankBiserialR: number } | null;
  pValue: number | null;
  effectSizeLabel: string;
  effectSize: number | null;
  caveatUz: string;
}

export interface MultiGroupComparison {
  selectedTest: 'anova' | 'kruskal_wallis';
  selectionReasonUz: string;
  groups: Array<{ label: string; n: number; mean: number | null; median: number | null; sd: number | null }>;
  anova: { fStatistic: number; dfBetween: number; dfWithin: number; pValue: number; etaSquared: number } | null;
  kruskalWallis: { hStatistic: number; df: number; pValue: number; epsilonSquared: number } | null;
  pValue: number | null;
  effectSizeLabel: string;
  effectSize: number | null;
  caveatUz: string;
}

export interface CorrelationResult {
  n: number;
  pearsonR: number | null;
  pearsonP: number | null;
  spearmanRho: number | null;
  spearmanP: number | null;
}

export interface ReliabilityResult {
  completeCases: number;
  itemCount: number;
  cronbachAlpha: number | null;
  mcdonaldOmega: number | null;
  caveatUz: string;
}

function round4(v: number): number {
  return Math.round((v + Number.EPSILON) * 10000) / 10000;
}

// -----------------------------------------------------------------------------
// Special Mathematical Distribution Functions (Numerical Recipes / Lanczos)
// -----------------------------------------------------------------------------
export function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm + i);
  }
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

export function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function regularizedUpperGamma(a: number, x: number): number {
  if (x <= 0) return 1;
  if (a <= 0) return 0;
  const EPS = 3e-12;
  const FPMIN = 1e-30;
  const gln = logGamma(a);

  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * EPS) break;
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - gln);
    return Math.min(1, Math.max(0, 1 - p));
  }

  let b = x + 1 - a;
  let c = 1 / FPMIN;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  const q = Math.exp(-x + a * Math.log(x) - gln) * h;
  return Math.min(1, Math.max(0, q));
}

export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

export function studentTTwoTailedP(t: number, df: number): number {
  if (!Number.isFinite(t) || df <= 0) return 1;
  if (t === 0) return 1;
  const x = df / (df + t * t);
  return Math.min(1, Math.max(0, regularizedIncompleteBeta(x, df / 2, 0.5)));
}

export function fDistUpperP(f: number, df1: number, df2: number): number {
  if (!Number.isFinite(f) || f <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * f);
  return Math.min(1, Math.max(0, regularizedIncompleteBeta(x, df2 / 2, df1 / 2)));
}

export function chiSquareUpperP(chi2: number, df: number): number {
  if (!Number.isFinite(chi2) || chi2 <= 0 || df <= 0) return 1;
  return regularizedUpperGamma(df / 2, chi2 / 2);
}

// -----------------------------------------------------------------------------
// Descriptive Statistics (R type-7 quantiles)
// -----------------------------------------------------------------------------
export function quantileType7(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return Number.NaN;
  if (n === 1) return sorted[0];
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

export function computeDescriptiveStats(raw: number[]): DescriptiveStats {
  const vals = raw.filter((v) => Number.isFinite(v));
  const n = vals.length;
  if (n === 0) {
    return {
      n: 0,
      mean: null,
      median: null,
      sd: null,
      iqr: null,
      min: null,
      max: null,
      q1: null,
      q3: null,
      skewness: null,
      excessKurtosis: null,
      normalEnough: false,
    };
  }

  const sorted = [...vals].sort((a, b) => a - b);
  const meanVal = vals.reduce((s, v) => s + v, 0) / n;
  const q1 = quantileType7(sorted, 0.25);
  const med = quantileType7(sorted, 0.5);
  const q3 = quantileType7(sorted, 0.75);

  let variance = 0;
  let m3 = 0;
  let m4 = 0;
  for (const v of vals) {
    const d = v - meanVal;
    const d2 = d * d;
    variance += d2;
    m3 += d2 * d;
    m4 += d2 * d2;
  }

  const sdVal = n > 1 ? Math.sqrt(variance / (n - 1)) : 0;
  const popVar = variance / n;
  const skew = popVar > 0 ? m3 / n / Math.pow(popVar, 1.5) : 0;
  const exKurt = popVar > 0 ? m4 / n / (popVar * popVar) - 3 : 0;

  const normalEnough = n >= 30 && Math.abs(skew) <= 1.5 && Math.abs(exKurt) <= 3.0;

  return {
    n,
    mean: round4(meanVal),
    median: round4(med),
    sd: n > 1 ? round4(sdVal) : null,
    iqr: round4(q3 - q1),
    min: round4(sorted[0]),
    max: round4(sorted[n - 1]),
    q1: round4(q1),
    q3: round4(q3),
    skewness: n > 2 ? round4(skew) : null,
    excessKurtosis: n > 3 ? round4(exKurt) : null,
    normalEnough,
  };
}

// -----------------------------------------------------------------------------
// Average Ranks (with exact tie counts for Spearman, Mann-Whitney, Kruskal-Wallis)
// -----------------------------------------------------------------------------
function computeAverageRanks(values: number[]): { ranks: number[]; tieSizes: number[] } {
  const n = values.length;
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(n);
  const tieSizes: number[] = [];

  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && indexed[j + 1].v === indexed[i].v) {
      j++;
    }
    const avgRank = (i + 1 + (j + 1)) / 2;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].i] = avgRank;
    }
    const tieLen = j - i + 1;
    if (tieLen > 1) tieSizes.push(tieLen);
    i = j + 1;
  }

  return { ranks, tieSizes };
}

// -----------------------------------------------------------------------------
// 2-Group Comparison: Welch's t-test & Mann-Whitney U
// -----------------------------------------------------------------------------
export function welchTTest(aRaw: number[], bRaw: number[]) {
  const a = aRaw.filter(Number.isFinite);
  const b = bRaw.filter(Number.isFinite);
  if (a.length < 2 || b.length < 2) return null;

  const n1 = a.length;
  const n2 = b.length;
  const m1 = a.reduce((s, v) => s + v, 0) / n1;
  const m2 = b.reduce((s, v) => s + v, 0) / n2;
  const v1 = a.reduce((s, v) => s + (v - m1) ** 2, 0) / (n1 - 1);
  const v2 = b.reduce((s, v) => s + (v - m2) ** 2, 0) / (n2 - 1);

  const se2 = v1 / n1 + v2 / n2;
  if (se2 === 0) {
    return { statistic: 0, df: n1 + n2 - 2, pValue: 1, cohensD: 0 };
  }

  const t = (m1 - m2) / Math.sqrt(se2);
  const dfNum = se2 * se2;
  const dfDen = (v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1);
  const df = dfDen > 0 ? dfNum / dfDen : n1 + n2 - 2;
  const p = studentTTwoTailedP(t, df);

  const pooledVar = ((n1 - 1) * v1 + (n2 - 1) * v2) / (n1 + n2 - 2);
  const d = pooledVar > 0 ? (m1 - m2) / Math.sqrt(pooledVar) : 0;

  return {
    statistic: round4(t),
    df: round4(df),
    pValue: round4(p),
    cohensD: round4(d),
  };
}

export function mannWhitneyUTest(aRaw: number[], bRaw: number[]) {
  const a = aRaw.filter(Number.isFinite);
  const b = bRaw.filter(Number.isFinite);
  const n1 = a.length;
  const n2 = b.length;
  if (n1 < 1 || n2 < 1) return null;

  const combined = [...a, ...b];
  const N = n1 + n2;
  const { ranks, tieSizes } = computeAverageRanks(combined);

  let r1 = 0;
  for (let i = 0; i < n1; i++) r1 += ranks[i];
  const u1 = r1 - (n1 * (n1 + 1)) / 2;
  const u2 = n1 * n2 - u1;
  const mu = (n1 * n2) / 2;

  const tieCorrection = tieSizes.reduce((s, t) => s + (t * t * t - t), 0);
  const sigma2 =
    N > 1 ? ((n1 * n2) / 12) * (N + 1 - tieCorrection / (N * (N - 1))) : 0;

  let z = 0;
  let p = 1;
  if (sigma2 > 0) {
    const diff = u1 - mu;
    // Standard continuity correction matching scipy.stats.mannwhitneyu(..., method='asymptotic')
    const cc = Math.abs(diff) > 0.5 ? Math.sign(diff) * 0.5 : 0;
    z = (diff - cc) / Math.sqrt(sigma2);
    p = Math.min(1, Math.max(0, 2 * (1 - normalCdf(Math.abs(z)))));
  }

  // Rank-biserial correlation: positive when group 1 tends higher than group 2
  const rbc = (2 * u1) / (n1 * n2) - 1;

  return {
    uStatistic: round4(Math.min(u1, u2)),
    zStatistic: round4(z),
    pValue: round4(p),
    rankBiserialR: round4(rbc),
  };
}

export function compareTwoGroups(
  g1: { label: string; values: number[] },
  g2: { label: string; values: number[] },
): TwoGroupComparison {
  const d1 = computeDescriptiveStats(g1.values);
  const d2 = computeDescriptiveStats(g2.values);
  const welch = welchTTest(g1.values, g2.values);
  const mw = mannWhitneyUTest(g1.values, g2.values);

  const useParametric = d1.normalEnough && d2.normalEnough && welch !== null;
  const selectedTest: 'welch_t' | 'mann_whitney' = useParametric ? 'welch_t' : 'mann_whitney';

  const selectionReasonUz = useParametric
    ? `Har ikki guruhda namuna hajmi yetarli (n₁=${d1.n}, n₂=${d2.n}) va taqsimot normallikka yaqin bo'lgani uchun Welch t-testi tanlandi.`
    : `Namuna hajmi kichik (n<30) yoki taqsimot normallikdan chetga chiqqani sababli noparametrik Mann–Whitney U testi tanlandi.`;

  return {
    selectedTest,
    selectionReasonUz,
    group1: { label: g1.label, n: d1.n, mean: d1.mean, median: d1.median, sd: d1.sd },
    group2: { label: g2.label, n: d2.n, mean: d2.mean, median: d2.median, sd: d2.sd },
    welchT: welch,
    mannWhitney: mw,
    pValue: useParametric ? (welch?.pValue ?? null) : (mw?.pValue ?? null),
    effectSizeLabel: useParametric ? "Cohen's d" : 'Rank-biserial r',
    effectSize: useParametric ? (welch?.cohensD ?? null) : (mw?.rankBiserialR ?? null),
    caveatUz:
      d1.n < 10 || d2.n < 10
        ? "Ogohlantirish: kamida bitta guruhda n < 10 — statistik quvvat past, p-qiymatni ehtiyotkorlik bilan talqin qiling."
        : "Kuzatuv ma'lumotlari: statistik farq sabab-oqibatni isbotlamaydi.",
  };
}

// -----------------------------------------------------------------------------
// 3+ Group Comparison: One-Way ANOVA & Kruskal-Wallis H
// -----------------------------------------------------------------------------
export function oneWayAnova(groupsRaw: number[][]) {
  const groups = groupsRaw.map((g) => g.filter(Number.isFinite)).filter((g) => g.length > 0);
  const k = groups.length;
  const N = groups.reduce((s, g) => s + g.length, 0);
  if (k < 2 || N <= k) return null;

  const grandMean = groups.reduce((s, g) => s + g.reduce((a, b) => a + b, 0), 0) / N;
  let ssBetween = 0;
  let ssWithin = 0;

  for (const g of groups) {
    const m = g.reduce((a, b) => a + b, 0) / g.length;
    ssBetween += g.length * (m - grandMean) ** 2;
    for (const v of g) ssWithin += (v - m) ** 2;
  }

  const dfBetween = k - 1;
  const dfWithin = N - k;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const f = msWithin > 0 ? msBetween / msWithin : 0;
  const p = msWithin > 0 ? fDistUpperP(f, dfBetween, dfWithin) : 1;
  const ssTotal = ssBetween + ssWithin;
  const etaSquared = ssTotal > 0 ? ssBetween / ssTotal : 0;

  return {
    fStatistic: round4(f),
    dfBetween,
    dfWithin,
    pValue: round4(p),
    etaSquared: round4(etaSquared),
  };
}

export function kruskalWallisTest(groupsRaw: number[][]) {
  const groups = groupsRaw.map((g) => g.filter(Number.isFinite)).filter((g) => g.length > 0);
  const k = groups.length;
  const N = groups.reduce((s, g) => s + g.length, 0);
  if (k < 2 || N <= k) return null;

  const combined = groups.flat();
  const { ranks, tieSizes } = computeAverageRanks(combined);

  let offset = 0;
  let sumR2OverN = 0;
  for (const g of groups) {
    let rSum = 0;
    for (let i = 0; i < g.length; i++) rSum += ranks[offset + i];
    sumR2OverN += (rSum * rSum) / g.length;
    offset += g.length;
  }

  let H = (12 / (N * (N + 1))) * sumR2OverN - 3 * (N + 1);
  const tieSum = tieSizes.reduce((s, t) => s + (t * t * t - t), 0);
  const denom = 1 - tieSum / (N * N * N - N);
  if (denom > 0) H = H / denom;
  if (H < 0) H = 0;

  const df = k - 1;
  const p = chiSquareUpperP(H, df);
  const eps2 = N > k ? Math.max(0, (H - k + 1) / (N - k)) : 0;

  return {
    hStatistic: round4(H),
    df,
    pValue: round4(p),
    epsilonSquared: round4(eps2),
  };
}

export function compareMultipleGroups(
  groupsInput: Array<{ label: string; values: number[] }>,
): MultiGroupComparison {
  const nonEmpty = groupsInput
    .map((g) => ({ label: g.label, values: g.values.filter(Number.isFinite) }))
    .filter((g) => g.values.length > 0);

  const stats = nonEmpty.map((g) => {
    const d = computeDescriptiveStats(g.values);
    return { label: g.label, n: d.n, mean: d.mean, median: d.median, sd: d.sd, normalEnough: d.normalEnough };
  });

  const rawArrays = nonEmpty.map((g) => g.values);
  const anova = oneWayAnova(rawArrays);
  const kw = kruskalWallisTest(rawArrays);

  const allNormal = stats.length >= 2 && stats.every((s) => s.normalEnough);
  const selectedTest: 'anova' | 'kruskal_wallis' = allNormal && anova ? 'anova' : 'kruskal_wallis';

  const selectionReasonUz =
    selectedTest === 'anova'
      ? "Barcha guruhlarda namuna hajmi n≥30 va taqsimot normallikka yaqin bo'lgani uchun bir omilli ANOVA tanlandi."
      : "Ayrim guruhlarda namuna hajmi kichik (n<30) yoki taqsimot normallikdan chetga chiqqani sababli Kruskal–Wallis H testi tanlandi.";

  const minGroupN = stats.length > 0 ? Math.min(...stats.map((s) => s.n)) : 0;

  return {
    selectedTest,
    selectionReasonUz,
    groups: stats.map(({ normalEnough: _ne, ...rest }) => rest),
    anova,
    kruskalWallis: kw,
    pValue: selectedTest === 'anova' ? (anova?.pValue ?? null) : (kw?.pValue ?? null),
    effectSizeLabel: selectedTest === 'anova' ? 'Eta-squared (η²)' : 'Epsilon-squared (ε²)',
    effectSize:
      selectedTest === 'anova' ? (anova?.etaSquared ?? null) : (kw?.epsilonSquared ?? null),
    caveatUz:
      nonEmpty.length < 2
        ? "Taqqoslash uchun kamida 2 ta bo'sh bo'lmagan guruh zarur."
        : minGroupN < 5
          ? "Ogohlantirish: ayrim guruhlarda n < 5 — p-qiymat taxminiy, kattaroq namuna talab qilinadi."
          : "Kuzatuv ma'lumotlari: guruhlararo farq sabab-oqibatni isbotlamaydi.",
  };
}

// -----------------------------------------------------------------------------
// Pearson r & Spearman rho Correlations
// -----------------------------------------------------------------------------
export function computeCorrelation(xRaw: number[], yRaw: number[]): CorrelationResult {
  const xs: number[] = [];
  const ys: number[] = [];
  const len = Math.min(xRaw.length, yRaw.length);
  for (let i = 0; i < len; i++) {
    if (Number.isFinite(xRaw[i]) && Number.isFinite(yRaw[i])) {
      xs.push(xRaw[i]);
      ys.push(yRaw[i]);
    }
  }
  const n = xs.length;
  if (n < 3) {
    return { n, pearsonR: null, pearsonP: null, spearmanRho: null, spearmanP: null };
  }

  function calcPearson(a: number[], b: number[]): { r: number; p: number } | null {
    const mA = a.reduce((s, v) => s + v, 0) / a.length;
    const mB = b.reduce((s, v) => s + v, 0) / b.length;
    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = 0; i < a.length; i++) {
      const da = a[i] - mA;
      const db = b[i] - mB;
      num += da * db;
      denA += da * da;
      denB += db * db;
    }
    if (denA === 0 || denB === 0) return null;
    const r = Math.min(1, Math.max(-1, num / Math.sqrt(denA * denB)));
    if (Math.abs(r) >= 1) return { r: round4(r), p: 0 };
    const t = r * Math.sqrt((a.length - 2) / (1 - r * r));
    const p = studentTTwoTailedP(t, a.length - 2);
    return { r: round4(r), p: round4(p) };
  }

  const pearson = calcPearson(xs, ys);
  const rx = computeAverageRanks(xs).ranks;
  const ry = computeAverageRanks(ys).ranks;
  const spearman = calcPearson(rx, ry);

  return {
    n,
    pearsonR: pearson?.r ?? null,
    pearsonP: pearson?.p ?? null,
    spearmanRho: spearman?.r ?? null,
    spearmanP: spearman?.p ?? null,
  };
}

// -----------------------------------------------------------------------------
// Psychometric Reliability: Cronbach's alpha & McDonald's omega (1-factor)
// -----------------------------------------------------------------------------
function dominantEigenpairSymmetric(matrix: number[][]): { eigenvalue: number; eigenvector: number[] } {
  const n = matrix.length;
  // Jacobi eigenvalue algorithm for symmetric matrices (exact, handles equal/negative eigenvalues)
  const A = matrix.map((row) => [...row]);
  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j): number => (i === j ? 1 : 0)),
  );

  for (let iter = 0; iter < 100 * n * n; iter++) {
    let maxVal = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const val = Math.abs(A[i][j]);
        if (val > maxVal) {
          maxVal = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxVal < 1e-12) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t =
      tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < n; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq;
        A[q][r] = A[r][q];
      }
    }
    for (let r = 0; r < n; r++) {
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  let bestIdx = 0;
  for (let i = 1; i < n; i++) {
    if (A[i][i] > A[bestIdx][bestIdx]) bestIdx = i;
  }

  return {
    eigenvalue: A[bestIdx][bestIdx],
    eigenvector: V.map((row) => row[bestIdx]),
  };
}

/**
 * Computes Cronbach's alpha and 1-factor McDonald's omega_t across a matrix of
 * respondent × item scores (nullable cells trigger listwise exclusion).
 */
export function computeReliability(itemMatrix: Array<Array<number | null>>): ReliabilityResult {
  const completeRows = itemMatrix.filter(
    (row) => row.length >= 2 && row.every((v) => v !== null && Number.isFinite(v)),
  ) as number[][];

  const n = completeRows.length;
  const k = completeRows[0]?.length ?? 0;

  if (n < 3 || k < 2) {
    return {
      completeCases: n,
      itemCount: k,
      cronbachAlpha: null,
      mcdonaldOmega: null,
      caveatUz: "Ishonchlilik koeffitsiyentlarini hisoblash uchun kamida 3 ta to'liq respondent va 2 ta savol kerak.",
    };
  }

  // Item means & sample covariance matrix
  const means = new Array<number>(k).fill(0);
  for (const row of completeRows) {
    for (let j = 0; j < k; j++) means[j] += row[j];
  }
  for (let j = 0; j < k; j++) means[j] /= n;

  const cov: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (const row of completeRows) {
    for (let i = 0; i < k; i++) {
      const di = row[i] - means[i];
      for (let j = i; j < k; j++) {
        cov[i][j] += di * (row[j] - means[j]);
      }
    }
  }
  for (let i = 0; i < k; i++) {
    for (let j = i; j < k; j++) {
      cov[i][j] /= n - 1;
      cov[j][i] = cov[i][j];
    }
  }

  const itemVariances = cov.map((row, i) => row[i]);
  const sumItemVar = itemVariances.reduce((s, v) => s + v, 0);
  let totalVar = 0;
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) totalVar += cov[i][j];
  }

  const alpha = totalVar > 0 ? (k / (k - 1)) * (1 - sumItemVar / totalVar) : null;

  // 1-factor Principal-Axis iterative loadings for McDonald's omega_total
  // Compute standardized correlation matrix for active non-zero variance items
  const activeIdx = itemVariances.map((v, i) => (v > 1e-12 ? i : -1)).filter((i) => i >= 0);
  let omega: number | null = null;

  if (activeIdx.length >= 2 && totalVar > 0) {
    const m = activeIdx.length;
    const sds = activeIdx.map((idx) => Math.sqrt(itemVariances[idx]));
    const R: number[][] = Array.from({ length: m }, (_, i) =>
      Array.from({ length: m }, (_, j) =>
        i === j ? 1 : cov[activeIdx[i]][activeIdx[j]] / (sds[i] * sds[j]),
      ),
    );

    // Initialize communalities with max absolute off-diagonal correlation (SMC/PAF standard)
    let communalities = R.map((row, i) => {
      let maxOff = 0;
      for (let j = 0; j < m; j++) {
        if (i !== j) maxOff = Math.max(maxOff, Math.abs(row[j]));
      }
      return Math.min(0.99, Math.max(0.05, maxOff));
    });

    let loadingsStd = new Array<number>(m).fill(0);
    for (let step = 0; step < 30; step++) {
      const reducedR = R.map((row, i) =>
        row.map((val, j) => (i === j ? communalities[i] : val)),
      );
      const { eigenvalue, eigenvector } = dominantEigenpairSymmetric(reducedR);
      const scale = Math.sqrt(Math.max(0, eigenvalue));
      loadingsStd = eigenvector.map((v) => v * scale);
      const nextComm = loadingsStd.map((l) => Math.min(0.999, Math.max(0, l * l)));
      const maxDiff = Math.max(...nextComm.map((c, i) => Math.abs(c - communalities[i])));
      communalities = nextComm;
      if (maxDiff < 1e-6) break;
    }

    // Orient loadings positively on sum
    const sumL = loadingsStd.reduce((s, v) => s + v, 0);
    if (sumL < 0) loadingsStd = loadingsStd.map((v) => -v);

    // Unstandardized factor loadings a_i = lambda_i * sd_i; uniqueness u_i = var_i - a_i^2
    const unstdLoadings = loadingsStd.map((l, i) => l * sds[i]);
    const sumLoadingsSq = Math.pow(
      unstdLoadings.reduce((s, a) => s + a, 0),
      2,
    );
    const sumUniqueness = unstdLoadings.reduce(
      (s, a, i) => s + Math.max(0, itemVariances[activeIdx[i]] - a * a),
      0,
    );
    if (sumLoadingsSq + sumUniqueness > 0) {
      omega = sumLoadingsSq / (sumLoadingsSq + sumUniqueness);
    }
  }

  return {
    completeCases: n,
    itemCount: k,
    cronbachAlpha: alpha !== null ? round4(alpha) : null,
    mcdonaldOmega: omega !== null ? round4(omega) : null,
    caveatUz:
      n < 30
        ? `Namuna kichik (n=${n} < 30) — α va ω ko'rsatkichlari beqaror bo'lishi mumkin; pilot validatsiya uchun n≥100 tavsiya etiladi.`
        : "Psixometrik ishonchlilik bahosi (α ≥ 0.70 qoniqarli ichki izchillik mezoni hisoblanadi).",
  };
}
