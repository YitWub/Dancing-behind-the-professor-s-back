import type { CourseGradeRecord } from '../grade-record.ts';
import { calculateTargetRequirement } from './simulation.ts';
import type { CourseGradeSimulation, GradeScenario } from './simulation.ts';
import type { CourseGradeBalance } from './balance.ts';
import { GRADE_CUTOFFS } from '../../../grade/grading-policy.ts';

export function estimateAbsoluteGrade(balance: CourseGradeBalance) {
  if (!('secured' in balance)) return undefined;
  const scoredWeight = balance.secured + balance.lost;
  if (scoredWeight <= 0) return undefined;
  const score = 100 * balance.secured / scoredWeight;
  return Object.entries(GRADE_CUTOFFS).find(([, cutoff]) => score + 1e-10 >= cutoff)?.[0] ?? 'F';
}

export function planCourseTarget(record: CourseGradeRecord, simulation: CourseGradeSimulation, target: number, scenario: GradeScenario = {}) {
  const requirement = calculateTargetRequirement(simulation, target);
  const remaining = record.assessments.filter(item =>
    item.weightPercent > 0 && (item.result.status === 'planned' || item.result.status === 'pending') && !Object.hasOwn(scenario, item.id));
  const only = remaining.length === 1 ? remaining[0] : undefined;
  const raw = requirement.status === 'possible' && only
    ? { name: only.name, pending: only.result.status === 'pending', needed: only.maxScore * (requirement.requiredRate / 100), maxScore: only.maxScore }
    : null;
  return { requirement, raw };
}
