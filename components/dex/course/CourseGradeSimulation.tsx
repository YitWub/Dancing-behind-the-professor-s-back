'use client';

import { useState } from 'react';
import type { CourseGradeBalance } from '@/lib/dex/course/grade/balance';
import { estimateAbsoluteGrade } from '@/lib/dex/course/grade/goal';
import type { CourseGradeRecord } from '@/lib/dex/course/grade-record';
import { forecastRelativeGoal, type RelativeGoal } from '@/lib/dex/course/grade/relative-goal';
import { GRADE_CUTOFFS } from '@/lib/grade/grading-policy';

type GoalGrade = keyof typeof GRADE_CUTOFFS;
const grades = Object.keys(GRADE_CUTOFFS) as GoalGrade[];
const relativeGrades: RelativeGoal[] = ['A+', 'A0', 'B+', 'B0'];
const format = new Intl.NumberFormat('ko', { maximumFractionDigits: 1 });
const insufficient = '정보가 부족해 예측할 수 없어요.';

export function CourseGradeSimulation({ balance, record }: { balance: CourseGradeBalance; record?: CourseGradeRecord }) {
  const [goal, setGoal] = useState<GoalGrade>('A0');
  const method = record?.method;

  if (method === 'passFail') {
    return <section className="bk-block bk-block--goal">
      <h4 className="font-semibold">나의 목표 학점 · Pass</h4>
      <p>과목의 Pass 기준점수가 필요해요.</p>
    </section>;
  }

  const hasBalance = balance.status === 'complete' || balance.status === 'partial';
  const relativeGoal = relativeGrades.find(grade => grade === goal) ?? 'A0';
  const relative = record?.method === 'relative' && hasBalance
    ? forecastRelativeGoal(record, relativeGoal) : undefined;
  const absolute = method === 'absolute' && hasBalance;
  const cutoff = absolute ? GRADE_CUTOFFS[goal] : undefined;
  const needed = relative?.needed ?? (cutoff !== undefined && hasBalance ? Math.max(0, cutoff - balance.secured) : undefined);
  const remaining = relative?.remaining ?? (hasBalance ? balance.unconfirmed + balance.unallocatedWeight : 0);
  const tolerance = 1e-10;
  const predicted = relative?.band ?? (absolute ? estimateAbsoluteGrade(balance) : undefined);
  const position = relative?.position;
  const share = position && (position.lower === position.upper
    ? `상위 약 ${Math.max(1, Math.round(position.upper))}%`
    : `상위 약 ${Math.floor(position.lower)}~${Math.ceil(position.upper)}%`);
  const showForecast = predicted !== undefined || share !== undefined;

  let result = insufficient;
  const unreachable = needed !== undefined && needed - remaining > tolerance;
  if (needed !== undefined) {
    if (needed <= tolerance) result = '목표 점수 도달';
    else if (unreachable) result = `목표까지 약 ${format.format(needed)}점 · 남은 배점 부족`;
    else result = `남은 평가에서 약 ${format.format(needed)}점 더 필요`;
  }

  // 상대평가인데 분포 근거가 없으면 등급을 추정하지 않는다. 다만 '아무것도 못 한다'로
  // 끝내지 않고, 확정된 사실과 무엇을 넣으면 되는지는 알려 준다.
  const relativeBlocked = method === 'relative' && !showForecast && hasBalance;

  return <>
    <section className="bk-block text-center">
      <h3>예상 학점</h3>
      {predicted && <p className="text-7xl font-bold leading-none">{predicted}</p>}
      {share && <p className="font-semibold">{share} · 기록된 평가 기준</p>}
      {!showForecast && <p className="bk-muted">{insufficient}</p>}
      {relativeBlocked && <div className="course-relative-hint">
        <p><b>확정된 건 여기까지예요</b></p>
        <p>100점 환산으로 <b>{format.format(balance.secured)}점</b> 확보 · 남은 배점 {format.format(remaining)}점.</p>
        <p>상대평가는 다른 사람의 점수에 따라 등급이 갈려서, 수강인원·내 등수나 시험 평균·표준편차가 있어야 등급을 추정할 수 있어요. <b>설정 탭</b>에서 넣을 수 있어요.</p>
      </div>}
    </section>
    <section className="bk-block bk-block--goal" aria-labelledby="course-goal-heading">
    <h3 id="course-goal-heading">나의 목표 학점</h3>
    <div className="bk-goal-chips" role="group" aria-label="목표 학점 선택">
      {(method === 'relative' ? relativeGrades : grades).map(grade => <button key={grade} type="button" aria-pressed={(method === 'relative' ? relativeGoal : goal) === grade}
        onClick={() => setGoal(grade)}>{grade}</button>)}
    </div>
    <div aria-live="polite">
      {(needed !== undefined || showForecast) && <p className={needed === undefined ? 'bk-muted' : 'bk-goal-main'} data-bad={unreachable ? '' : undefined}>{result}</p>}
      {needed !== undefined && relative && <p className="bk-note">100점 환산 · 분포 추정{relativeGoal.endsWith('+') && ' · + 등급은 상위 절반 가정'}</p>}
    </div>
    </section>
  </>;
}
