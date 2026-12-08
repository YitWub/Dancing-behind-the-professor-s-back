'use client';

import { CourseRelativePanel, RelativeFields, StatisticsFields, readRelative, readStatistics } from './CourseRelativePanel';
import { useState } from 'react';
import { validateCourseGrade } from '@/lib/dex/core/validation';
import { ASSESSMENT_NAMES, GRADING_METHODS, SCORE_STATES, assessmentWeight, confirmedScore } from '@/lib/dex/course/grade-record';
import type { CourseAssessment, CourseGradeRecord } from '@/lib/dex/course/grade-record';
import type { CourseEntry } from '@/lib/dex/course/course';
import { GRADE_CUTOFFS } from '@/lib/grade/grading-policy';
import Link from 'next/link';

type DraftItem = Omit<CourseAssessment, 'weightPercent' | 'maxScore' | 'result'> & {
  weight: string; max: string; score: string; status: CourseAssessment['result']['status'];
};
type Draft = { entry: CourseEntry; method: CourseGradeRecord['method']; items: DraftItem[] };
const input = 'bk-input';

function newAssessment(): DraftItem {
  return { id: crypto.randomUUID(), name: '', weight: '', max: '100', score: '', status: 'planned' };
}

export function CourseGradePanel({ entry, busy, onSave, view = 'record' }: {
  entry: CourseEntry;
  busy: boolean;
  onSave: (entry: CourseEntry, grade?: CourseGradeRecord) => Promise<boolean>;
  /** Figma 160:1071 기록 탭 / 160:1172 설정 탭. 설정은 평가항목을 건드리지 않는다. */
  view?: 'record' | 'settings';
}) {
  const record = entry.subject.gradeRecord;
  const cohortKey = JSON.stringify(record?.relative);
  const [confirmedCohort, setConfirmedCohort] = useState<string>();
  const sameCohort = confirmedCohort !== undefined && confirmedCohort === cohortKey;
  const canResetRelative = record?.method === 'relative' && (record.relative || record.assessments.some(item => item.statistics));
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState('');
  /** 점수 칸에 타이핑 중인 값. 칸을 벗어나거나 Enter 를 누를 때만 저장한다. */
  const [scoreDraft, setScoreDraft] = useState<Record<string, string>>({});
  function start() {
    setError('');
    setDraft({
      entry, method: record?.method ?? 'unknown',
      items: record?.assessments.length ? record.assessments.map(item => ({
        id: item.id, name: item.name, weight: String(item.weightPercent), max: String(item.maxScore),
        status: item.result.status, score: item.result.status === 'graded' ? String(item.result.score) : '',
      })) : [newAssessment()],
    });
  }

  function patch(id: string, change: Partial<DraftItem>) {
    setDraft(previous => previous && { ...previous, items: previous.items.map(item => item.id === id ? { ...item, ...change } : item) });
  }

  async function save(current: Draft, fields: FormData) {
    setError('');
    const previous = current.entry.subject.gradeRecord;
    const grade: CourseGradeRecord = {
      method: current.method,
      relative: readRelative(fields, previous?.relative),
      assessments: current.items.map(item => ({
        statistics: readStatistics(fields, item.id, previous?.assessments.find(saved => saved.id === item.id)?.statistics),
        id: item.id, name: item.name.trim(), weightPercent: item.weight.trim() ? Number(item.weight) : NaN,
        maxScore: Number(item.max), result: item.status === 'graded'
          ? { status: 'graded', score: item.score.trim() ? Number(item.score) : NaN }
          : { status: item.status },
      })),
    };
    try {
      validateCourseGrade(grade);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '성적 입력을 확인해 주세요.');
      return;
    }
    if (await onSave(current.entry, grade)) setDraft(undefined);
  }

  /** 수정 버튼 없이 값을 눌러 바로 고치는 경로. 평가항목 구성은 그대로 두고 점수·상태만 바꾼다. */
  async function commitAssessment(id: string, change: { score?: string; status?: CourseAssessment['result']['status'] }) {
    if (!record) return;
    if (change.status === 'graded') {
      const current = record.assessments.find(item => item.id === id);
      if (current && confirmedScore(current.result) === undefined) {
        setError('점수를 먼저 입력하면 점수 확정으로 바뀌어요.');
        return;
      }
    }
    const grade: CourseGradeRecord = {
      ...record,
      assessments: record.assessments.map(item => {
        if (item.id !== id) return item;
        if (change.score !== undefined) {
          const typed = change.score.trim();
          // 점수를 지우면 '평가 예정' 으로 되돌린다. 점수를 넣으면 그 자체로 확정이다.
          if (!typed) return { ...item, result: { status: 'planned' as const } };
          return { ...item, result: { status: 'graded' as const, score: Number(typed) } };
        }
        const status = change.status ?? item.result.status;
        // '점수 확정' 은 점수가 있을 때만 성립한다. 점수 없이 0 을 박으면 상실로 잡혀 HP 가 떨어진다.
        return { ...item, result: status === 'graded'
          ? { status: 'graded' as const, score: confirmedScore(item.result)! }
          : { status } };
      }),
    };
    try {
      validateCourseGrade(grade);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '점수를 확인해 주세요.');
      return;
    }
    setError('');
    await onSave(entry, grade);
  }

  async function saveSettings(method: CourseGradeRecord['method'], fields: FormData) {
    setError('');
    const grade: CourseGradeRecord = {
      method,
      relative: readRelative(fields, record?.relative),
      assessments: record?.assessments ?? [],
    };
    try {
      validateCourseGrade(grade);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '평가 기준을 확인해 주세요.');
      return;
    }
    await onSave(entry, grade);
  }

  const total = assessmentWeight(draft
    ? draft.items.map(item => ({ weightPercent: Number(item.weight) }))
    : record?.assessments ?? []);
  if (view === 'settings') return <CourseGradeSettings entry={entry} busy={busy} error={error} onSave={saveSettings} />;

  return <section className="course-detail-section">
    <header className="course-detail-header">
      <h3>성적 기록</h3>
      {!draft && <button type="button" className="course-detail-action" disabled={busy} onClick={start}>{record ? '항목 편집' : '성적 입력'}</button>}
    </header>
    {draft && <p aria-live="polite">반영비율 {Number.isFinite(total) ? `${total}% / 100%` : '확인 필요'}
      {total > 100 && ' · 100% 초과'}
    </p>}
    {draft ? <form onSubmit={event => { event.preventDefault(); if (!busy) void save(draft, new FormData(event.currentTarget)); }}>
      <fieldset disabled={busy} className="space-y-3">
        {/* 평가 방식 — Figma 설정 탭 160:1186~160:1193 의 칩 */}
        <fieldset className="course-method-chips">
          <legend>평가 방식</legend>
          {Object.entries(GRADING_METHODS).map(([key, label]) => <label key={key} data-selected={draft.method === key ? '' : undefined}>
            <input type="radio" name="course-grading-method" value={key} checked={draft.method === key}
              onChange={() => setDraft({ ...draft, method: key as Draft['method'] })}/>{label}
          </label>)}
        </fieldset>
        <p className="course-absolute-preview">
          <b>{draft.method === 'absolute' ? '절대평가 기준' : '절대평가를 고르면'}</b>
          <span>{Object.entries(GRADE_CUTOFFS).map(([grade, cut]) => `${grade} ${cut}`).join(' · ')}</span>
        </p>
        <div hidden={draft.method !== 'relative'}><RelativeFields relative={draft.entry.subject.gradeRecord?.relative} /></div>
        <datalist id="course-assessment-names">{ASSESSMENT_NAMES.map(name => <option key={name} value={name} />)}</datalist>
        {draft.items.map((item, index) => <fieldset key={item.id} className="space-y-2 rounded border p-3">
          <legend>평가항목 {index + 1}</legend>
          <label className="block">항목 이름<input className={input} list="course-assessment-names" required maxLength={100} value={item.name} onChange={e => patch(item.id, { name: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label>반영비율 (%)<input className={input} required type="number" min="0" max="100" step=".01" value={item.weight} onChange={e => patch(item.id, { weight: e.target.value })} /></label>
            <label>만점<input className={input} required type="number" step="any" value={item.max} onChange={e => patch(item.id, { max: e.target.value })} /></label>
          </div>
          <label className="block">점수 상태<select className={input} value={item.status} onChange={e => patch(item.id, { status: e.target.value as DraftItem['status'], score: '' })}>
            {Object.entries(SCORE_STATES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          {item.status === 'graded' && <label className="block">실제 점수<input className={input} required type="number" min="0" max={item.max || undefined} step="any" value={item.score} onChange={e => patch(item.id, { score: e.target.value })} /></label>}
          <div hidden={draft.method !== 'relative'}><StatisticsFields id={item.id}
            statistics={draft.entry.subject.gradeRecord?.assessments.find(saved => saved.id === item.id)?.statistics} /></div>
          <button type="button" className="dex-button course-danger" onClick={() => setDraft({ ...draft, items: draft.items.filter(row => row.id !== item.id) })}>항목 삭제</button>
        </fieldset>)}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="dex-button" disabled={draft.items.length >= 100} onClick={() => setDraft({
            ...draft, items: [...draft.items, newAssessment()],
          })}>평가항목 추가</button>
          <button type="submit" className="dex-button">성적 저장</button>
          <button type="button" className="dex-button" onClick={() => { setDraft(undefined); setError(''); }}>취소</button>
        </div>
      </fieldset>
    </form> : record && <div className="course-record-tab">
      <p className="course-weight-band" data-complete={total === 100 ? '' : undefined}>
        <b>반영비율 합계 {Number.isFinite(total) ? `${total}%` : '확인 필요'}</b>
        <span>{total === 100 ? '설정 완료 · HP 계산 가능' : total > 100 ? '100% 초과 · 확인이 필요해요' : '남은 비율 ' + (100 - total) + '%'}</span>
      </p>

      <ul className="course-assessment-list">{record.assessments.map(item => {
        const score = confirmedScore(item.result);
        // 환산 점수 = 실제 점수 ÷ 만점 × 반영비율. 확정 전에는 미확보 비율만 보여 준다.
        const converted = score === undefined || !(item.maxScore > 0) ? undefined
          : Math.round((score / item.maxScore) * item.weightPercent * 10) / 10;
        const fill = converted === undefined ? 0 : Math.max(0, Math.min(100, (converted / item.weightPercent) * 100));
        const typing = scoreDraft[item.id];
        return <li key={item.id} className="course-assessment-card" data-settled={score === undefined ? undefined : ''}>
          <strong>{item.name}</strong>
          <em>반영 {item.weightPercent}%</em>
          <select className="course-assessment-state" data-settled={score === undefined ? undefined : ''}
            aria-label={`${item.name} 점수 상태`} disabled={busy} value={item.result.status}
            onChange={event => void commitAssessment(item.id, { status: event.target.value as CourseAssessment['result']['status'] })}>
            {Object.entries(SCORE_STATES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <span className="course-assessment-score" data-settled={score === undefined ? undefined : ''}>
            <input type="number" inputMode="decimal" aria-label={`${item.name} 점수`} placeholder="—"
              min="0" max={item.maxScore} step="any" disabled={busy}
              value={typing ?? (score === undefined ? '' : String(score))}
              onChange={event => { setError(''); setScoreDraft(previous => ({ ...previous, [item.id]: event.target.value })); }}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
              onBlur={() => {
                if (typing === undefined) return;
                setScoreDraft(previous => { const next = { ...previous }; delete next[item.id]; return next; });
                void commitAssessment(item.id, { score: typing });
              }}/>
            <i aria-hidden="true">/ {item.maxScore}</i>
          </span>
          <span className="course-assessment-bar" aria-hidden="true"><i style={{ width: `${fill}%` }} data-settled={score === undefined ? undefined : ''}/></span>
          <small>{converted === undefined ? `환산 대기 · 미확보 ${item.weightPercent}%` : `환산 ${converted}점`}</small>
        </li>;
      })}</ul>

      {error && <p role="alert" className="course-form-error">{error}</p>}
      <p className="course-save-hint">입력하면 바로 저장돼요 · 예측과 목표는 기록을 바꾸지 않아요</p>
      {/* 시안 160:1131 의 결석·지각 카운터는 출석 기록 모델이 없어 준비 중으로 보낸다. */}
      <Link href="/dex/soon?feature=attendance&from=/dex/course" className="course-soon-row">
        <span><b>출석 기록</b><em>결석·지각을 세어 환산하는 기능</em></span>
        <span className="course-soon-badge">준비 중</span>
      </Link>
      <button type="button" className="course-add-assessment" disabled={busy} onClick={start}>＋ 평가항목 추가</button>

      {record.method === 'relative' && <details className="course-disclosure"><summary>상대평가 상세</summary><CourseRelativePanel record={record} sameCohort={sameCohort} onSameCohort={value => setConfirmedCohort(value ? cohortKey : undefined)} /></details>}
      <div className="course-detail-actions">
        {canResetRelative && <button type="button" className="course-detail-action course-danger" disabled={busy} onClick={() => {
            if (!window.confirm('상대평가 통계와 정책만 초기화할까요?')) return;
            const assessments = record.assessments.map(item => {
              const clean = { ...item };
              delete clean.statistics;
              return clean;
            });
            void onSave(entry, { method: record.method, assessments });
          }}>상대평가 정보 초기화</button>}
        <button type="button" className="course-detail-action course-danger" disabled={busy} onClick={() => {
          if (window.confirm('이 수강 기록의 평가항목과 점수를 초기화할까요?')) void onSave(entry);
        }}>성적 초기화</button>
      </div>
    </div>}
  </section>;
}

/** Figma 160:1172 설정 탭 — 평가 방식과 ERICA 공식 기준만 바꾸는 화면. */
function CourseGradeSettings({ entry, busy, error, onSave }: {
  entry: CourseEntry; busy: boolean; error: string;
  onSave: (method: CourseGradeRecord['method'], fields: FormData) => Promise<void>;
}) {
  const record = entry.subject.gradeRecord;
  const [method, setMethod] = useState<CourseGradeRecord['method']>(record?.method ?? 'unknown');
  return <section className="course-detail-section">
    <header className="course-detail-header"><h3>평가 기준 설정</h3></header>
    <form className="bk-form" onSubmit={event => { event.preventDefault(); if (!busy) void onSave(method, new FormData(event.currentTarget)); }}>
      <fieldset disabled={busy} className="bk-form">
        <fieldset className="course-method-chips">
          <legend>평가 방식</legend>
          {Object.entries(GRADING_METHODS).map(([key, label]) => <label key={key} data-selected={method === key ? '' : undefined}>
            <input type="radio" name="course-grading-method" value={key} checked={method === key}
              onChange={() => setMethod(key as CourseGradeRecord['method'])}/>{label}
          </label>)}
        </fieldset>
        <p className="course-absolute-preview">
          <b>{method === 'absolute' ? '절대평가 기준' : '절대평가를 고르면'}</b>
          <span>{Object.entries(GRADE_CUTOFFS).map(([grade, cut]) => `${grade} ${cut}`).join(' · ')}</span>
        </p>
        <div hidden={method !== 'relative'}><RelativeFields relative={record?.relative} /></div>
        {error && <p role="alert" className="course-form-error">{error}</p>}
        <div className="bk-form-actions"><button className="dex-button" type="submit">{busy ? '저장 중…' : '평가 기준 저장'}</button></div>
      </fieldset>
    </form>
    <p className="bk-form-note">평가항목과 점수는 ‘기록’ 탭에서 관리해요. 이 화면은 평가 기준만 바꿔요.</p>
  </section>;
}
