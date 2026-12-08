'use client';

import Link from 'next/link';
import { CourseProfessorPicker } from './CourseProfessorPicker';
import { professorFaculty } from '@/lib/dex/professor/catalog';
import type { Faculty } from '@/lib/dex/professor/catalog';
import type { CollectionEntry } from '@/lib/dex/core/types';
import type { CourseProfessorLink } from '@/lib/dex/course/course';
import { DiscoveryReveal } from '../discovery/CollectionFeedback';
import { CollectionArtwork } from '../common/CollectionArtwork';
import './course.css';
import { CourseGradePanel } from './CourseGradePanel';
import { CourseSummary } from './CourseSummary';
import { CourseGoalPlan } from './CourseGoalPlan';
import type { CourseGradeRecord } from '@/lib/dex/course/grade-record';
import { ASSESSMENT_NAMES } from '@/lib/dex/course/grade-record';
import { validateCourseGrade } from '@/lib/dex/core/validation';
import { CourseReviewPanel, CourseCompletion } from './CourseReviewPanel';
import type { CourseReview } from '@/lib/dex/course/review';
import { courseProgress } from '@/lib/dex/course/progress';
import { DexPageHeader } from '@/components/dex/common/DexPageHeader';
import { CourseCollection } from './CourseCollection';
import { calculateCourseBalance } from '@/lib/dex/course/grade/balance';
import { useEffect, useRef, useState } from 'react';

type WeightRow = { id: string; name: string; weight: string };
/** 새 강의 등록에서 바로 채우는 기본 평가항목. 비율을 비워 두면 저장하지 않는다. */
const DEFAULT_WEIGHTS = ['중간고사', '기말고사', '퀴즈'];

type CourseTab = 'summary' | 'record' | 'settings';
const COURSE_TABS: readonly (readonly [CourseTab, string])[] = [['summary', '요약'], ['record', '기록'], ['settings', '설정']];
import type { FormEvent } from 'react';
import { useDexDocument } from '../scaffold/useDexDocument';
import { getBrowserRepository } from '@/lib/dex/storage/browser';
import { kstToday, kstYear } from '@/lib/datetime';
import { CATEGORIES, STATUSES, TERMS, courseEntries, saveCourse, similarEnrollment } from '@/lib/dex/course/course';
import type { CourseEntry, CourseSubject } from '@/lib/dex/course/course';
import { courseGrade } from '@/lib/dex/game/exp';

export function CourseDex({ catalog, initialEntryId, initiallyAdding = false }: { catalog: Faculty[]; initialEntryId?: string; initiallyAdding?: boolean }) {
  const { data, loading, error, reload } = useDexDocument();
  const [selectedId, select] = useState(initialEntryId);
  const [newProfessor, showProfessor] = useState<CollectionEntry>();
  const [mode, setMode] = useState<'create' | 'edit' | null>(initiallyAdding ? 'create' : null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [tab, setTab] = useState<CourseTab>('summary');
  const [plan, setPlan] = useState(false);
  const pending = useRef(false);
  const request = useRef<{ payload: string; id: string; date: string } | null>(null);
  const editTarget = useRef<CourseEntry | undefined>(undefined);
  const entries = data ? courseEntries(data) : [];
  const progress = courseProgress(entries);
  const selected = entries.find(entry => entry.id === selectedId);
  const faculty = new Map(catalog.map(item => [item.id, item]));
  for (const course of entries) if (course.subject.professorLink) {
    const item = course.subject.professorLink.faculty;
    if (!faculty.has(item.professorId)) faculty.set(item.professorId, professorFaculty(item));
  }
  for (const entry of data?.entries ?? []) if (entry.subject.kind === 'professor') faculty.set(entry.subject.professorId, professorFaculty(entry.subject));
  const detail = useRef<HTMLElement>(null);
  const hps = entries.map(entry => calculateCourseBalance(entry.subject.gradeRecord).hp).filter((hp): hp is number => hp !== null);
  const average = hps.length ? Math.round(hps.reduce((sum, hp) => sum + hp, 0) / hps.length) : null;
  const visibleEntryId = selected?.id;
  useEffect(() => {
    if (visibleEntryId && mode === null) detail.current?.focus();
  }, [visibleEntryId, mode]);

  function navigate(id?: string, nextMode: typeof mode = null) {
    editTarget.current = nextMode === 'edit' ? entries.find(entry => entry.id === id) : undefined;
    select(id);
    setMode(nextMode);
    setPlan(false);
    setFailure('');
    request.current = null;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || pending.current) return;
    const fields = new FormData(event.currentTarget);
    const field = (name: string) => String(fields.get(name) ?? '').trim();
    const subject: CourseSubject = {
      kind: 'course', title: field('title'), year: Number(field('year')),
      term: field('term') as CourseSubject['term'], status: field('status') as CourseSubject['status'],
      professor: field('professor') || undefined, code: field('code') || undefined,
      credits: field('credits') ? Number(field('credits')) : undefined,
      category: (field('category') || undefined) as CourseSubject['category'], memo: field('memo') || undefined,
    };
    const professorLink = field('professorLink');
    if (professorLink) {
      subject.professorLink = JSON.parse(professorLink) as CourseProfessorLink;
      if (subject.status === 'planned') delete subject.professorLink.cardId;
    }
    const collect = fields.has('collectProfessor');
    const editing = mode === 'edit' ? editTarget.current : undefined;
    if (mode === 'edit' && !editing) return;

    // 등록·수정 화면에서 받은 반영비율을 평가항목으로 만든다.
    // 이미 점수가 들어간 항목은 id 로 찾아 점수·만점·통계를 그대로 유지한다.
    const previousGrade = editing?.subject.gradeRecord;
    const rows = (JSON.parse(field('assessments') || '[]') as WeightRow[])
      .filter(row => row.name.trim() && row.weight.trim());
    if (rows.length) {
      const grade: CourseGradeRecord = {
        method: previousGrade?.method ?? 'unknown',
        ...(previousGrade?.relative ? { relative: previousGrade.relative } : {}),
        assessments: rows.map(row => {
          const saved = previousGrade?.assessments.find(item => item.id === row.id);
          return saved
            ? { ...saved, name: row.name.trim(), weightPercent: Number(row.weight) }
            : { id: row.id, name: row.name.trim(), weightPercent: Number(row.weight), maxScore: 100, result: { status: 'planned' as const } };
        }),
      };
      try {
        validateCourseGrade(grade);
      } catch (cause) {
        setFailure(cause instanceof Error ? cause.message : '반영비율을 확인해 주세요.');
        return;
      }
      subject.gradeRecord = grade;
    } else if (previousGrade) subject.gradeRecord = previousGrade;

    if (entries.some(e => e.id !== editing?.id && similarEnrollment(e.subject, subject)) &&
        !window.confirm('같은 학기에 이름·교수·코드가 같은 기록이 있어요. 별개의 수강 기록으로 저장할까요?')) return;
    const payload = JSON.stringify([subject, collect]);
    const attempt = request.current?.payload === payload ? request.current : { payload, id: crypto.randomUUID(), date: kstToday() };
    request.current = attempt;
    await run(async () => {
      const result = await saveCourse(getBrowserRepository(), data, subject, attempt.id, attempt.date, editing, { collect, onDiscovery: showProfessor });
      if (!result.ok) { setFailure(result.error.message); return; }
      await reload();
      navigate(result.value.id);
      const grade = courseGrade(subject);
      setNotice(`${editing ? '강의 정보를 저장했어요.' : '강의를 등록했어요.'} 현재 ${grade.label} 등급 · ${grade.exp} EXP`);
    });
  }

  async function run(operation: () => Promise<void>) {
    pending.current = true;
    setNotice('');
    setBusy(true);
    setFailure('');
    try { await operation(); }
    catch { setFailure('저장 결과를 확인할 수 없어요. 다시 시도해 주세요.'); }
    finally { pending.current = false; setBusy(false); }
  }

  async function saveReview(entry: CourseEntry, review?: CourseReview) {
    if (!data || pending.current) return false;
    let saved = false;
    await run(async () => {
      const subject = { ...entry.subject };
      if (review) subject.review = review;
      else delete subject.review;
      const result = await getBrowserRepository().updateEntry(data.profile.ownerId, entry.id, entry.revision, { subject });
      if (!result.ok) { setFailure(result.error.message); return; }
      await reload();
      setNotice(review ? '평가를 저장했어요.' : '평가를 초기화했어요.');
      saved = true;
    });
    return saved;
  }

  async function saveGrade(entry: CourseEntry, gradeRecord?: CourseGradeRecord) {
    if (!data || pending.current) return false;
    let saved = false;
    await run(async () => {
      const subject = { ...entry.subject };
      if (gradeRecord) subject.gradeRecord = gradeRecord;
      else delete subject.gradeRecord;
      const result = await getBrowserRepository().updateEntry(data.profile.ownerId, entry.id, entry.revision, { subject });
      if (!result.ok) { setFailure(result.error.message); return; }
      await reload();
      setNotice(gradeRecord ? '성적 정보를 저장했어요.' : '성적 정보를 초기화했어요.');
      saved = true;
    });
    return saved;
  }

  async function remove(entry: CourseEntry) {
    if (!data || pending.current || !window.confirm('이 수강 기록을 삭제할까요?')) return;
    await run(async () => {
      const result = await getBrowserRepository().deleteEntry(data.profile.ownerId, entry.id, entry.revision);
      if (!result.ok) { setFailure(result.error.message); return; }
      await reload();
      navigate();
      setNotice('수강 기록을 삭제했어요.');
    });
  }

  return <section className="course-dex">
    <DexPageHeader backHref="/dex" title="강의도감"
      summary={data ? `${entries.length}과목${average === null ? '' : ` · 평균 HP ${average}`}` : '기록을 불러오는 중…'}
      action={data ? <button type="button" className="bk-header-action" disabled={busy} onClick={() => navigate(undefined, 'create')}>＋ 강의</button> : undefined} />
    {newProfessor?.subject.kind === 'professor' && <DiscoveryReveal
      itemName={newProfessor.subject.displayName + ' 교수님'} title="새로운 교수님 카드 발견!"
      detailHref={'/dex/professor?professor=' + encodeURIComponent(newProfessor.subject.professorId)}
      onDismiss={() => showProfessor(undefined)} artwork={<CollectionArtwork kind="professor" />} />}
    {data && selectedId && !selected && !mode && <p role="status">이 강의 기록을 찾을 수 없어요.</p>}
    {loading && <p role="status">기록을 불러오는 중…</p>}
    {(error || (!mode && failure)) && <p role="alert">{error || failure}</p>}
    {data && <>
      <p role="status" className="course-notice">{notice}</p>
      {mode === 'create' || (mode === 'edit' && selected) ?
        <CourseForm catalog={[...faculty.values()]} key={selected?.id ?? 'new'} record={mode === 'edit' ? selected?.subject : undefined} busy={busy} failure={failure} onSubmit={save} onCancel={() => navigate(selectedId)} />
        : selected && <article ref={detail} tabIndex={-1} aria-labelledby="course-detail-title" className="space-y-3">
          <section className="course-detail-section course-identity">
            <header className="course-detail-header">
              <h2 id="course-detail-title">{selected.subject.title}</h2>
              <button type="button" className="course-detail-action" disabled={busy} onClick={() => navigate(selected.id, 'edit')}>수정</button>
            </header>
            <div className="course-identity-meta">
              <span>{selected.subject.year}년 {TERMS[selected.subject.term]}</span>
              {selected.subject.status === 'completed'
                ? <CourseCompletion status={selected.subject.status} />
                : <span className="course-status">{STATUSES[selected.subject.status]}</span>}
            </div>
            {(selected.subject.credits !== undefined || selected.subject.category) && <dl className="course-facts">
              {selected.subject.credits !== undefined && <div><dt>학점</dt><dd>{selected.subject.credits}</dd></div>}
              {selected.subject.category && <div><dt>강의 구분</dt><dd>{CATEGORIES[selected.subject.category]}</dd></div>}
            </dl>}
            {selected.subject.professor && <div className="course-professor-row">
              <div><strong>{selected.subject.professor}</strong>
                {selected.subject.professorLink?.faculty.department && <span>{selected.subject.professorLink.faculty.department}</span>}
              </div>
              {selected.subject.professorLink && <Link className="course-detail-action" href={'/dex/professor?professor=' + encodeURIComponent(selected.subject.professorLink.faculty.professorId)}>교수도감 ↗</Link>}
            </div>}
            <details className="course-disclosure">
              <summary>기록 관리</summary>
              {(selected.subject.code || selected.subject.memo) && <dl className="course-record-meta">
                {selected.subject.code && <div><dt>과목 코드</dt><dd>{selected.subject.code}</dd></div>}
                {selected.subject.memo && <div><dt>개인 메모</dt><dd>{selected.subject.memo}</dd></div>}
              </dl>}
              <button type="button" className="course-detail-action course-danger" disabled={busy} onClick={() => void remove(selected)}>강의 삭제</button>
            </details>
          </section>
          {/* Figma 160:1077 — 요약 · 기록 · 설정 세그먼트 */}
          <div className="course-segment" role="tablist" aria-label="과목 상세 보기">
            {COURSE_TABS.map(([key, label]) => <button key={key} type="button" role="tab"
              id={'course-seg-' + key} aria-selected={tab === key} aria-controls="course-seg-panel"
              tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}
              onKeyDown={event => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                const index = COURSE_TABS.findIndex(([id]) => id === tab);
                const next = COURSE_TABS[(index + (event.key === 'ArrowRight' ? 1 : COURSE_TABS.length - 1)) % COURSE_TABS.length][0];
                setTab(next);
                event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('#course-seg-' + next)?.focus();
              }}>{label}</button>)}
          </div>
          <div id="course-seg-panel" role="tabpanel" aria-labelledby={'course-seg-' + tab}>
            {tab === 'summary' && (plan
              ? <CourseGoalPlan key={"plan:" + selected.id} subject={selected.subject} onClose={() => setPlan(false)} />
              : <>
                <CourseSummary key={"summary:" + selected.id} subject={selected.subject} />
                <button type="button" className="course-plan-open" onClick={() => setPlan(true)}>
                  <span><b>필요 점수 전략 보기</b><em>목표까지 남은 점수를 평가별로 나눠 봐요</em></span>
                  <span aria-hidden="true">›</span>
                </button>
                <CourseReviewPanel key={selected.id} entry={selected} busy={busy} onSave={saveReview} />
              </>)}
            {tab === 'record' && <CourseGradePanel key={"grade:" + selected.id} entry={selected} busy={busy} onSave={saveGrade} />}
            {tab === 'settings' && <CourseGradePanel key={"settings:" + selected.id} entry={selected} busy={busy} onSave={saveGrade} view="settings" />}
          </div>
        </article>}
      <CourseCollection progress={progress} entries={entries} busy={busy} onSelect={id => navigate(id)} onCreate={() => navigate(undefined, 'create')} />
    </>}
  </section>;
}

function CourseForm({ catalog, record, busy, failure, onSubmit, onCancel }: {
  catalog: Faculty[];
  record?: CourseSubject;
  busy: boolean;
  failure: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}) {
  const [status, setStatus] = useState<CourseSubject['status']>(record?.status ?? 'active');
  const options = (labels: Record<string, string>) => Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>);
  const input = 'bk-input';
  const [validationError, setValidationError] = useState('');
  const [rows, setRows] = useState<WeightRow[]>(() => {
    const saved = record?.gradeRecord?.assessments;
    return saved?.length
      ? saved.map(item => ({ id: item.id, name: item.name, weight: String(item.weightPercent) }))
      : DEFAULT_WEIGHTS.map(name => ({ id: crypto.randomUUID(), name, weight: '' }));
  });
  const filled = rows.filter(row => row.name.trim() && row.weight.trim());
  const weightTotal = Math.round(filled.reduce((sum, row) => sum + (Number(row.weight) || 0), 0) * 100) / 100;
  const patchRow = (id: string, change: Partial<WeightRow>) =>
    setRows(previous => previous.map(row => row.id === id ? { ...row, ...change } : row));
  return <form id="course-registration" className="course-sheet p-4"
    onChange={() => setValidationError('')}
    onInvalidCapture={event => {
      const field = event.target;
      if (!(field instanceof HTMLElement) || field !== event.currentTarget.querySelector('input:invalid, select:invalid, textarea:invalid')) return;
      const message = field.getAttribute('name') === 'term' ? '수강 학기를 선택해 주세요.'
        : field.getAttribute('name') === 'title' ? '강의명을 입력해 주세요.'
          : field.getAttribute('name') === 'year' ? '수강 연도를 1900~2200 사이의 정수로 입력해 주세요.'
            : '입력값을 확인해 주세요.';
      setValidationError(message);
    }}
    onSubmit={event => { setValidationError(''); onSubmit(event); }}>
    <fieldset disabled={busy} className="bk-form">
      <legend className="course-form-title">{record ? '수강 기록 수정' : '새 강의 등록'}</legend>
      <p className="bk-form-note">강의명·연도·학기는 필수입니다.</p>
      <div className="bk-form-grid">
      <label>강의명<input className={input} name="title" required pattern={String.raw`.*\S.*`} maxLength={120} defaultValue={record?.title} /></label>
      <label>수강 연도<input className={input} name="year" type="number" required min={1900} max={2200} defaultValue={record?.year ?? kstYear()} /></label>
      <label>수강 학기<select className={input} name="term" required defaultValue={record?.term ?? ''}><option value="" disabled>학기 선택</option>{options(TERMS)}</select></label>
      <label>수강 상태<select className={input} name="status" value={status} onChange={event => setStatus(event.target.value as CourseSubject['status'])}>{options(STATUSES)}</select></label>
      <label>학점<input className={input} name="credits" type="number" min={0} max={30} step="any" defaultValue={record?.credits} /></label>
      <label>강의 구분<select className={input} name="category" defaultValue={record?.category ?? ''}><option value="">미선택</option>{options(CATEGORIES)}</select></label>
      <label>과목 코드<input className={input} name="code" maxLength={80} defaultValue={record?.code} /></label>
      </div>
      <CourseProfessorPicker catalog={catalog} record={record} status={status} />

      {/* 반영비율 — 등록하면서 바로 채운다. 점수는 나중에 '기록' 탭에서 넣는다. */}
      <fieldset className="bk-fieldset course-weight-setup">
        <legend>반영비율 (선택)</legend>
        <p className="bk-form-note">지금 비율만 정해 두면 등록과 동시에 평가항목이 만들어져요. 점수는 나중에 기록 탭에서 넣어요.</p>
        <input type="hidden" name="assessments" value={JSON.stringify(rows)} />
        <datalist id="course-weight-names">{ASSESSMENT_NAMES.map(name => <option key={name} value={name} />)}</datalist>
        <ul className="course-weight-rows">{rows.map(row => <li key={row.id}>
          <input className={input} aria-label="평가항목 이름" list="course-weight-names" maxLength={100}
            placeholder="항목 이름" value={row.name} onChange={event => patchRow(row.id, { name: event.target.value })} />
          <span className="course-weight-value">
            <input className={input} aria-label={`${row.name || '평가항목'} 반영비율 (%)`} type="number" min="0" max="100" step=".01"
              placeholder="0" value={row.weight} onChange={event => patchRow(row.id, { weight: event.target.value })} />
            <i aria-hidden="true">%</i>
          </span>
          <button type="button" className="course-weight-remove" aria-label={`${row.name || '평가항목'} 삭제`}
            onClick={() => setRows(previous => previous.filter(item => item.id !== row.id))}>×</button>
        </li>)}</ul>
        <div className="course-weight-foot">
          <button type="button" className="course-add-assessment" disabled={rows.length >= 100}
            onClick={() => setRows(previous => [...previous, { id: crypto.randomUUID(), name: '', weight: '' }])}>＋ 평가항목 추가</button>
          <p className="course-weight-band" data-state={weightTotal === 100 ? 'done' : weightTotal > 100 ? 'over' : 'under'} aria-live="polite">
            <b>합계 {weightTotal}%</b>
            <span>{weightTotal === 100 ? '설정 완료 · HP 계산 가능'
              : weightTotal > 100 ? '100% 초과 · 확인이 필요해요'
                : `남은 비율 ${Math.round((100 - weightTotal) * 100) / 100}%`}</span>
          </p>
        </div>
      </fieldset>
      <label>개인 메모<textarea className={input} name="memo" maxLength={500} defaultValue={record?.memo} /></label>
      {(validationError || failure) && <p role="alert" className="course-form-error">{validationError || failure}</p>}
      <div className="bk-form-actions"><button className="dex-button" type="submit">{busy ? '저장 중…' : '저장'}</button><button className="dex-button dex-button--quiet" type="button" onClick={onCancel}>취소</button></div>
    </fieldset>
  </form>;
}
