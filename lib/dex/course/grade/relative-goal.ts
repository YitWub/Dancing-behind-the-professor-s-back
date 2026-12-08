import { normalCdf, normalQuantile } from '../../../grade/math.ts';
import { assessmentWeight, confirmedScore } from '../grade-record.ts';
import type { CourseGradeRecord } from '../grade-record.ts';
import { effectiveRelativePolicy, statisticsConcern } from './relative.ts';
import { estimateRelativeGrade } from './relative-estimate.ts';

export type RelativeGoal = 'A+' | 'A0' | 'B+' | 'B0';

export function forecastRelativeGoal(record: CourseGradeRecord, goal: RelativeGoal) {
  const policy = effectiveRelativePolicy(record.relative);
  const a = policy?.source === 'unconfirmed' ? undefined : policy?.aCap;
  const ab = policy?.source === 'unconfirmed' ? undefined : policy?.abCap;
  const cutoffs = { 'A+': a === undefined ? undefined : a / 2, A0: a,
    'B+': a === undefined || ab === undefined ? undefined : (a + ab) / 2, B0: ab };

  let secured = 0, remaining = 0, currentMean = 0, currentVariance = 0, totalMean = 0, totalVariance = 0;
  let hasCurrentStats = true, hasTotalStats = true;
  for (const item of record.assessments) {
    if (item.weightPercent <= 0) continue;
    const score = confirmedScore(item.result);
    const factor = item.weightPercent / item.maxScore;
    if (score === undefined) remaining += item.weightPercent;
    else secured += score * factor;

    const stats = item.statistics;
    if (stats?.mean === undefined || stats.standardDeviation === undefined || statisticsConcern(item.maxScore, stats)) {
      hasTotalStats = false;
      if (score !== undefined) hasCurrentStats = false;
      continue;
    }
    const mean = stats.mean * factor;
    const variance = (stats.standardDeviation * factor) ** 2;
    totalMean += mean;
    totalVariance += variance;
    if (score !== undefined) {
      currentMean += mean;
      currentVariance += variance;
    }
  }

  let position: { lower: number; upper: number } | undefined;
  if (hasCurrentStats && currentVariance > 0) {
    const top = 100 * normalCdf((currentMean - secured) / Math.sqrt(currentVariance));
    position = { lower: top, upper: top };
  } else {
    const estimate = estimateRelativeGrade(record);
    if (estimate.status === 'modeled') position = {
      lower: Math.min(...estimate.scenarios.map(row => row.above)),
      upper: Math.max(...estimate.scenarios.map(row => row.atOrAbove)),
    };
  }

  const band = position && (a !== undefined && a > 0 && position.upper <= a ? 'A'
    : a !== undefined && ab !== undefined && position.lower > a && position.upper <= ab ? 'B' : undefined);
  const cutoff = cutoffs[goal];
  // Approximate the weighted total as normal with independent assessment scores.
  const needed = hasTotalStats && assessmentWeight(record.assessments) === 100 && totalVariance > 0 &&
    cutoff !== undefined && cutoff > 0 && cutoff < 100
    ? Math.max(0, totalMean + Math.sqrt(totalVariance) * normalQuantile(1 - cutoff / 100) - secured)
    : undefined;
  return { position, band, remaining, needed };
}
