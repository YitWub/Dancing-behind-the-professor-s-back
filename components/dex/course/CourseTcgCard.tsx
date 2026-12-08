'use client';

import { calculateCourseBalance } from '@/lib/dex/course/grade/balance';
import { estimateAbsoluteGrade } from '@/lib/dex/course/grade/goal';
import { forecastRelativeGoal } from '@/lib/dex/course/grade/relative-goal';
import type { CourseSubject } from '@/lib/dex/course/course';

export function CourseTcgCard({ subject, onOpen, busy }: {
  subject: CourseSubject; onOpen: () => void; busy?: boolean;
}) {
  const record = subject.gradeRecord;
  const balance = calculateCourseBalance(record);
  const grade = record?.method === 'relative' && 'secured' in balance
    ? forecastRelativeGoal(record, 'A0').band
    : record?.method === 'absolute' ? estimateAbsoluteGrade(balance) : undefined;

  return <button type="button" className="course-tile" disabled={busy} onClick={onOpen}
    aria-label={grade ? `${subject.title}, 예상 학점 ${grade}` : `${subject.title}, 예상 학점 정보 부족`}>
    <strong className="course-tile-title">{subject.title}</strong>
    <span className="course-tile-grade" data-available={grade !== undefined} aria-hidden="true">{grade ?? '—'}</span>
  </button>;
}
