'use client';

import { useState } from 'react';
import { simulateCourseGrade, calculateTargetRequirement } from '@/lib/dex/course/grade/simulation';
import type { GradeScenario } from '@/lib/dex/course/grade/simulation';
import { calculateCourseBalance } from '@/lib/dex/course/grade/balance';
import { GRADE_CUTOFFS } from '@/lib/grade/grading-policy';
import type { CourseAssessment, CourseGradeRecord } from '@/lib/dex/course/grade-record';
import type { CourseSubject } from '@/lib/dex/course/course';

/**
 * Figma BOKAK 목표 플랜 (160:986).
 * 목표까지 남은 점수를, 남은 평가에 어떻게 나눠 담을지 전략별로 보여 준다.
 *
 * 계산은 전부 기존 simulateCourseGrade / calculateTargetRequirement 를 쓴다.
 * '우선' 전략은 그 평가를 만점으로 가정한 scenario 를 넣고 나머지 필요율을 다시 푸는 것일 뿐,
 * 새로운 수식을 만들지 않는다. 여기서 보여 주는 값은 예측이며 기록을 바꾸지 않는다.
 */
const n1 = (value: number) => value.toFixed(1);
type GoalGrade = keyof typeof GRADE_CUTOFFS;
const GOALS = Object.keys(GRADE_CUTOFFS) as GoalGrade[];

/** 남은 평가 = 아직 점수가 확정되지 않았고 배점이 있는 항목. */
function remainingAssessments(record: CourseGradeRecord) {
  return record.assessments.filter(item =>
    item.weightPercent > 0 && (item.result.status === 'planned' || item.result.status === 'pending'));
}

type Strategy = {
  id: string;
  label: string;
  /** 만점으로 가정하고 먼저 밀어 넣는 평가. 균형 전략은 없음. */
  assume?: CourseAssessment;
};

function buildStrategies(remaining: readonly CourseAssessment[]): Strategy[] {
  if (remaining.length < 2) return [{ id: 'balance', label: '균형' }];
  // 배점이 큰 평가부터 '우선' 전략을 만든다. 항목이 많아도 선택지가 넘치지 않게 둘까지만.
  const ordered = [...remaining].sort((a, b) => b.weightPercent - a.weightPercent).slice(0, 2);
  return [
    { id: 'balance', label: '균형' },
    ...ordered.map(item => ({ id: item.id, label: `${item.name} 우선`, assume: item })),
  ];
}

export function CourseGoalPlan({ subject, onClose }: { subject: CourseSubject; onClose: () => void }) {
  const record = subject.gradeRecord;
  const [goal, setGoal] = useState<GoalGrade>('A0');
  const [strategyId, setStrategyId] = useState('balance');

  const balance = calculateCourseBalance(record);
  const remaining = record ? remainingAssessments(record) : [];
  const strategies = buildStrategies(remaining);
  const strategy = strategies.find(item => item.id === strategyId) ?? strategies[0];
  const target = GRADE_CUTOFFS[goal];

  const scenario: GradeScenario = strategy?.assume ? { [strategy.assume.id]: strategy.assume.maxScore } : {};
  const simulation = simulateCourseGrade(record, scenario);
  const requirement = calculateTargetRequirement(simulation, target);

  const base = simulateCourseGrade(record);
  const secured = base.status === 'ready' ? base.secured : null;
  const headroom = base.status === 'ready' ? base.remaining : null;
  const needed = secured === null ? null : Math.max(0, target - secured);
  const averageRate = requirement.status === 'possible' ? requirement.requiredRate : null;

  if (!record || base.status !== 'ready') return <section className="course-detail-section course-plan">
    <header className="course-detail-header">
      <h3>목표 플랜</h3>
      <button type="button" className="course-detail-action" onClick={onClose}>닫기</button>
    </header>
    <p className="course-muted">
      {!record ? '평가항목을 먼저 기록하면 목표까지 남은 점수를 계산할 수 있어요.'
        : base.status === 'partial' || balance.status === 'partial' ? '반영비율 합계가 100%가 아니라 아직 계산할 수 없어요.'
          : '평가 기록을 확인해 주세요.'}
    </p>
  </section>;

  const met = requirement.status === 'met';
  const impossible = requirement.status === 'impossible';

  return <section className="course-detail-section course-plan">
    <header className="course-detail-header">
      <h3>목표 플랜</h3>
      <button type="button" className="course-detail-action" onClick={onClose}>닫기</button>
    </header>

    <p className="course-plan-head" data-state={met ? 'met' : impossible ? 'hard' : 'open'}>
      <b>목표 {goal} · {target}점</b>
      <span className="course-plan-badge">{met ? '도달' : impossible ? '남은 배점 부족' : '달성 가능'}</span>
      <strong>{needed === null ? '—' : n1(needed)}</strong>
      <em>점 더 필요</em>
      <u>{headroom === null || headroom <= 0 ? '남은 배점 없음'
        : `남은 ${n1(headroom)}점 중 평균 ${averageRate === null ? '—' : n1(averageRate)}%`}</u>
      <i>지금 확보 {secured === null ? '—' : n1(secured)}</i>
    </p>

    {record.method === 'relative' && <p className="course-relative-hint">
      <b>이 과목은 상대평가예요.</b> 아래 숫자는 <b>절대 기준 환산 점수</b>라서, 요약의 등급 예측과는 다른 이야기예요.
      실제 등급은 다른 사람의 점수에 따라 갈려요. 여기서는 “몇 점을 더 받아야 하는지”만 봐 주세요.
    </p>}

    {strategies.length > 1 && <div className="bk-chip-row" role="group" aria-label="전략 선택">
      {strategies.map(item => <button key={item.id} type="button" aria-pressed={strategy?.id === item.id}
        onClick={() => setStrategyId(item.id)}>{item.label}</button>)}
    </div>}

    <div className="course-plan-body" aria-live="polite">
      <h4>{strategy?.label} 전략</h4>
      <p className="course-muted">
        {strategy?.assume
          ? `${strategy.assume.name}을(를) 만점으로 가정했을 때, 나머지 평가에 필요한 점수예요.`
          : '남은 평가에서 비슷한 득점률을 목표로 할 때 필요한 점수예요.'}
      </p>

      {requirement.status === 'possible' ? <ul className="course-plan-rows">
        {remaining.map(item => {
          const assumed = strategy?.assume?.id === item.id;
          const rate = assumed ? 100 : requirement.requiredRate;
          const score = Math.ceil(item.maxScore * rate / 100 * 10) / 10;
          return <li key={item.id} data-assumed={assumed ? '' : undefined}>
            <b>{item.name}</b>
            <em>반영 {item.weightPercent}%{assumed ? ' · 만점 가정' : ''}</em>
            <span className="course-plan-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, rate)}%` }}/></span>
            <strong>{n1(score)}<u>/{item.maxScore}</u></strong>
          </li>;
        })}
      </ul> : <p className="course-plan-verdict" data-state={met ? 'met' : 'hard'}>
        {met ? '이미 확보한 점수만으로 목표에 도달했어요.'
          : impossible ? `남은 배점 ${n1(headroom ?? 0)}점을 모두 받아도 ${goal}에 닿지 않아요. 목표를 바꿔 볼까요?`
            : '아직 계산할 수 없어요.'}
      </p>}
    </div>

    <details className="course-disclosure">
      <summary>이 계산에 쓴 가정</summary>
      <ul className="course-plan-assumptions">
        <li>남은 평가 {remaining.length}개를 모두 응시한다고 봤어요.</li>
        <li>채점 대기 중인 점수는 아직 확보로 치지 않았어요.</li>
        <li>{strategy?.assume ? `${strategy.assume.name}은(는) 만점을 받는다고 가정했어요.` : '남은 평가의 득점률을 모두 같게 뒀어요.'}</li>
        <li>절대 기준({goal} = {target}점)으로 계산했어요. {record.method === 'relative' ? '상대평가 과목이라 실제 등급은 이 점수와 다를 수 있어요.' : ''}</li>
      </ul>
      <p className="bk-note">여기 숫자는 예측이에요. 기록을 바꾸지 않아요.</p>
    </details>

    <div className="course-plan-goals">
      <span className="bk-form-note">목표 바꾸기</span>
      <div className="bk-chip-row" role="group" aria-label="목표 학점 선택">
        {GOALS.map(grade => <button key={grade} type="button" aria-pressed={goal === grade}
          onClick={() => setGoal(grade)}>{grade}</button>)}
      </div>
    </div>
  </section>;
}
