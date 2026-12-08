import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forecastRelativeGoal } from '../grade/relative-goal.ts';
import type { CourseGradeRecord } from '../grade-record.ts';

const record: CourseGradeRecord = {
  method: 'relative',
  relative: { preset: 'relative1' },
  assessments: [
    { id: 'mid', name: '중간', weightPercent: 40, maxScore: 100,
      result: { status: 'graded', score: 54 }, statistics: { mean: 36, standardDeviation: 15 } },
    { id: 'final', name: '기말', weightPercent: 60, maxScore: 100,
      result: { status: 'planned' }, statistics: { mean: 50, standardDeviation: 15 } },
  ],
};

test('uses the class distribution for current position and weighted goal points', () => {
  const a0 = forecastRelativeGoal(record, 'A0');
  const aPlus = forecastRelativeGoal(record, 'A+');
  assert.equal(a0.band, 'A');
  assert.equal(Math.round(a0.position!.upper), 12);
  assert.ok(a0.needed !== undefined && Math.abs(a0.needed - 28.47) < 0.01);
  assert.ok(aPlus.needed !== undefined && aPlus.needed > a0.needed);
  assert.equal(a0.remaining, 60);
});

test('mean alone gives a model range, while missing future statistics or policy withhold the target', () => {
  const assessments = record.assessments.map(item => ({ ...item, statistics: { mean: item.statistics!.mean } }));
  const meanOnly = forecastRelativeGoal({ ...record, assessments }, 'A0');
  assert.ok(meanOnly.position && meanOnly.position.lower < meanOnly.position.upper);
  assert.equal(meanOnly.needed, undefined);
  assert.equal(forecastRelativeGoal({ ...record, relative: undefined }, 'A0').needed, undefined);
  const noStats = forecastRelativeGoal({ ...record, assessments: assessments.map(item => ({ ...item, statistics: undefined })) }, 'A0');
  assert.equal(noStats.position, undefined);
  assert.equal(noStats.needed, undefined);
});
