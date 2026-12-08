'use client';
import { calculateCourseBalance } from '@/lib/dex/course/grade/balance';
import { SCORE_STATES, confirmedScore } from '@/lib/dex/course/grade-record';
import { CourseGradeSimulation } from './CourseGradeSimulation';
import type { CourseSubject } from '@/lib/dex/course/course';

const n1 = (v: number) => v.toFixed(1);

/** Figma BOKAK v7 (131:8) 요약 탭. 계산 가능한 값만 보여주고 없는 값은 비워 둔다. */
export function CourseSummary({ subject }: { subject: CourseSubject }) {
  const record = subject.gradeRecord;
  const balance = calculateCourseBalance(record);
  const totals = balance.status === 'complete' || balance.status === 'partial' ? balance : null;
  const lost = totals ? totals.lost : null;

  return <div className="bk-summary">
    <section className="bk-block">
      <h3>현재 성적 현황</h3>
      {balance.hp !== null ? <>
        <p className="bk-hp"><strong>{n1(balance.hp)}</strong><span>/ 100 현재 최고 가능</span></p>
        <div className="bk-hp-bar" role="img" aria-label={`확보 ${n1(totals!.secured)}점, 미확보 ${n1(totals!.unconfirmed)}점, 상실 ${n1(lost!)}점`}>
          <i data-part="secured" style={{ width: `${totals!.secured}%` }}/>
          <i data-part="unconfirmed" style={{ width: `${totals!.unconfirmed}%` }}/>
          <i data-part="lost" style={{ width: `${lost}%` }}/>
        </div>
        <ul className="bk-legend">
          <li data-part="secured">확보 {n1(totals!.secured)}</li>
          <li data-part="unconfirmed">미확보 {n1(totals!.unconfirmed)}</li>
          <li data-part="lost">상실 {n1(lost!)}</li>
        </ul>
      </> : <p className="bk-muted">{balance.status === 'not-started' ? '평가항목을 기록하면 점수가 계산돼요.'
        : balance.status === 'partial' ? `반영비율 합계가 100%가 아니에요. 남은 ${n1(balance.unallocatedWeight)}%를 설정하면 HP가 나와요.`
        : balance.status === 'empty' ? '평가항목이 아직 없어요.' : '평가 기록을 확인해 주세요.'}</p>}
    </section>

    <CourseGradeSimulation balance={balance} record={record} />

    <details className="bk-block bk-details">
      <summary>평가 항목별 상세</summary>
      {totals ? <ul className="bk-item-list">
        {totals.items.map(item => <li key={item.id}>
          <b>{item.name}</b>
          <span>{item.weight}%</span>
          <em>{SCORE_STATES[item.status]}</em>
          <u>{item.secured === null ? `미확보 ${n1(item.unconfirmed)}` : `확보 ${n1(item.secured)} · 상실 ${n1(item.lost)}`}</u>
        </li>)}
      </ul> : <p className="bk-muted">표시할 평가항목이 없어요.</p>}
      {record ? <p className="bk-note">확정 점수 {record.assessments.filter(a => confirmedScore(a.result) !== undefined).length}개 · 전체 {record.assessments.length}개</p> : null}
    </details>
  </div>;
}
