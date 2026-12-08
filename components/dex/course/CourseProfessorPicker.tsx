'use client';

import { useState } from 'react';
import { matchesFaculty, professorSubject } from '@/lib/dex/professor/catalog';
import type { Faculty } from '@/lib/dex/professor/catalog';
import type { CourseProfessorLink, CourseSubject } from '@/lib/dex/course/course';

const input = 'bk-input';

export function CourseProfessorPicker({ catalog, record, status }: {
  catalog: Faculty[];
  record?: CourseSubject;
  status: CourseSubject['status'];
}) {
  const [name, setName] = useState(record?.professor ?? '');
  const [link, setLink] = useState<CourseProfessorLink | undefined>(record?.professorLink);
  const [collect, setCollect] = useState(false);
  const [searching, setSearching] = useState(false);
  const matches = searching && name.trim() ? catalog.filter(faculty => matchesFaculty(faculty, name, '')).slice(0, 12) : [];

  function choose(faculty: Faculty) {
    setName(faculty.name);
    setLink(link?.faculty.professorId === faculty.id ? link : { faculty: professorSubject(faculty) });
    setCollect(false);
    setSearching(false);
  }

  return <fieldset className="bk-fieldset">
    <legend>교수님 (선택)</legend>
    <label>교수명<input className={input} name="professor" maxLength={80} value={name} onChange={event => {
      setName(event.target.value);
      setLink(undefined);
      setCollect(false);
      setSearching(true);
    }} /></label>
    <input type="hidden" name="professorLink" value={link ? JSON.stringify(link) : ''} />
    {link ? <div className="bk-form">
      <p>선택한 교수님 · {link.faculty.college} · {link.faculty.department}</p>
      <button className="dex-back" type="button" onClick={() => { setLink(undefined); setCollect(false); }}>교수 연결 해제</button>
      {status === 'planned' ? <p className="bk-form-note">수강 예정에는 교수님 정보만 저장해요.</p>
        : link.cardId ? <p className="bk-form-note">교수도감에 연결되어 있어요.</p>
          : <label><input type="checkbox" name="collectProfessor" checked={collect} onChange={event => setCollect(event.target.checked)} /> 교수도감에도 수집하기</label>}
    </div> : <>
      <button className="dex-back" type="button" aria-expanded={searching} onClick={() => setSearching(!searching)}>교수진 검색</button>
      {searching && name.trim() && <>
        {matches.length ? <ul className="course-picker-matches">{matches.map(faculty => <li key={faculty.id}>
          <button type="button" className="dex-back text-left" onClick={() => choose(faculty)}>{faculty.name} · {faculty.college} · {faculty.department}</button>
        </li>)}</ul> : <p>일치하는 교수님이 없어요.</p>}
        <button type="button" className="dex-back" onClick={() => choose({
          id: 'manual-' + crypto.randomUUID(), name: name.trim(), college: '소속 미입력', department: '소속 미입력',
        })}>‘{name.trim()}’ 직접 입력으로 선택</button>
      </>}
      <p className="bk-form-note">교수님을 선택하지 않으면 이름만 기록돼요.</p>
    </>}
  </fieldset>;
}
