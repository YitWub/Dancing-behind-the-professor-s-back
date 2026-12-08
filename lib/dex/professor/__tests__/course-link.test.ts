import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { IndexedDbDexRepository } from '../../storage/indexeddb.ts';
import { packContainer, unpackBackup } from '../../storage/photo-package.ts';
import type { CollectCommand, Result } from '../../core/types.ts';
import type { CourseSubject } from '../../course/course.ts';
import { courseEntries } from '../../course/course.ts';
import { professorSubject } from '../catalog.ts';

function value<T>(result: Result<T>): T {
  if (!result.ok) throw Error(result.error.message);
  return result.value;
}
const date = '2026-11-22';
const faculty = professorSubject({ id: 'hyu-first', name: '김교수', college: '공과대학', department: '학과 A' });
const other = professorSubject({ id: 'manual-second', name: '김교수', college: '다른 대학', department: '학과 B' });
const basic: CourseSubject = { kind: 'course', title: '시스템', year: 2026, term: 'fall', status: 'active',
  memo: '강의 메모', review: { difficulty: 3 }, gradeRecord: { method: 'absolute', assessments: [] } };

async function setup() {
  let fail = false;
  const repo = new IndexedDbDexRepository({ factory: new IDBFactory(), beforeCommit: () => { if (fail) throw Error('abort'); } });
  const { ownerId } = value(await repo.open());
  const dex = value(await repo.createDex(ownerId, { kind: 'course', name: '강의도감', icon: 'book' }));
  const collect = (requestId: string, subject: CourseSubject, collectProfessor?: true): CollectCommand => ({
    ownerId, dexId: dex.id, requestId, subject, experience: { kind: 'course', experiencedOn: date },
    ...(collectProfessor && { collectProfessor }),
  });
  return { repo, ownerId, collect, snapshot: async () => value(await repo.snapshot()), fail: (next: boolean) => { fail = next; } };
}

test('optional selection, planned enrollment, retries and same-name professor IDs', async () => {
  const { repo, ownerId, collect, snapshot, fail } = await setup();
  try {
    const plain = value(await repo.collect(collect('plain', basic))).entry;
    assert.deepEqual(plain.subject, basic);
    const nameOnly = value(await repo.collect(collect('name-only', { ...basic, professor: faculty.displayName }))).entry;
    assert.equal((nameOnly.subject as CourseSubject).professorLink, undefined);
    const chosen = { ...basic, professor: faculty.displayName, professorLink: { faculty } };
    const planned = { ...chosen, status: 'planned' } as const;
    assert.equal((await repo.collect(collect('invalid-planned', planned, true))).ok, false);
    const plannedRow = value(await repo.collect(collect('planned', planned))).entry;
    assert.equal((await snapshot()).entries.filter(e => e.subject.kind === 'professor').length, 0);
    const beforeFirstCard = await snapshot();
    fail(true);
    assert.equal((await repo.updateCourseEnrollment(ownerId, plannedRow.id, plannedRow.revision, chosen, true)).ok, false);
    assert.deepEqual(await snapshot(), beforeFirstCard);
    fail(false);
    const linked = value(await repo.updateCourseEnrollment(ownerId, plannedRow.id, plannedRow.revision, chosen, true));
    const card = linked.newProfessor!;
    assert.equal((linked.entry.subject as CourseSubject).professorLink?.cardId, card.id);
    assert.equal((await repo.updateCourseEnrollment(ownerId, plannedRow.id, plannedRow.revision, chosen, true)).ok, false);
    const enrolled = collect('retake', { ...chosen, year: 2025 }, true);
    const before = await snapshot();
    fail(true);
    assert.equal((await repo.collect(enrolled)).ok, false);
    assert.deepEqual(await snapshot(), before);
    fail(false);
    const added = value(await repo.collect(enrolled));
    assert.equal(added.newProfessor, undefined);
    assert.equal((added.entry.subject as CourseSubject).professorLink?.cardId, card.id);
    assert.equal(value(await repo.collect(enrolled)).replayed, true);
    assert.equal((await repo.collect({ ...enrolled, collectProfessor: undefined })).ok, false);
    const second = value(await repo.collect(collect('same-name', { ...chosen, professorLink: { faculty: other } }, true)));
    assert.notEqual(second.newProfessor?.id, card.id);
    const after = await snapshot();
    assert.equal(after.entries.filter(e => e.subject.kind === 'professor').length, 2);
    assert.equal(after.experiences.filter(e => e.kind === 'professor').length, 0);
    assert.equal(after.experiences.filter(e => e.entryId === added.entry.id).length, 1);
  } finally { repo.close(); }
});

test('reverse link, edits, deletion and v17 restore preserve independent notes and grade data', async () => {
  const { repo, ownerId, collect, snapshot } = await setup();
  const target = new IndexedDbDexRepository({ factory: new IDBFactory() });
  try {
    const professorDex = value(await repo.createDex(ownerId, { kind: 'professor', name: '교수도감', icon: 'book' }));
    const manual = value(await repo.collect({
      ownerId, dexId: professorDex.id, requestId: 'manual-memory', subject: faculty,
      experience: { kind: 'professor', courseName: '별도 기록', academicYear: 2025, semester: '1', experiencedOn: date, note: '교수도감 메모' },
    }));
    const legacy = value(await repo.exportRecords(ownerId));
    assert.equal(await legacy.slice(0, 9).text(), 'BOKAKP16\n');
    assert.equal((await unpackBackup(legacy)).document.entries.length, 1);
    const course = value(await repo.collect(collect('course', basic))).entry;
    const linkedSubject = { ...basic, professor: faculty.displayName, professorLink: { faculty, cardId: manual.entry.id } };
    assert.equal((await repo.updateCourseEnrollment(ownerId, course.id, course.revision, {
      ...linkedSubject, professorLink: { faculty: other, cardId: manual.entry.id },
    }, false)).ok, false);
    const linked = value(await repo.updateCourseEnrollment(ownerId, course.id, course.revision, linkedSubject, false)).entry;
    const edited = value(await repo.updateCourseEnrollment(ownerId, course.id, linked.revision, {
      ...linkedSubject, title: '수정한 강의', term: 'winter', review: undefined, gradeRecord: undefined,
    }, false)).entry;
    assert.deepEqual((edited.subject as CourseSubject).gradeRecord, basic.gradeRecord);
    assert.deepEqual((edited.subject as CourseSubject).review, basic.review);
    const doc = await snapshot();
    assert.deepEqual(doc.experiences.find(e => e.id === manual.experience.id), manual.experience);
    const backup = value(await repo.exportRecords(ownerId));
    assert.equal(await backup.slice(0, 9).text(), 'BOKAKP17\n');
    value(await target.open());
    const wrongVersion = packContainer({ format: 'bokak-dex', schemaVersion: 16, exportedAt: '2026-11-22T00:00:00.000Z',
      containsSensitiveData: true, data: doc, assets: [] }, [], 16);
    assert.equal((await target.previewImport(wrongVersion)).ok, false);
    const preview = value(await target.previewImport(backup));
    value(await target.commitImport({ token: preview.token, strategy: 'replace', confirmed: true }));
    const restored = value(await target.snapshot());
    assert.deepEqual(restored.entries, doc.entries);
    assert.deepEqual(restored.experiences, doc.experiences);
    const changed = value(await repo.updateCourseEnrollment(ownerId, course.id, edited.revision, {
      ...edited.subject as CourseSubject, professorLink: { faculty: other },
    }, true));
    assert.notEqual(changed.newProfessor?.id, manual.entry.id);
    value(await repo.deleteEntry(ownerId, course.id, changed.entry.revision));
    assert.deepEqual((await snapshot()).experiences, [manual.experience]);
    assert.equal((await snapshot()).entries.filter(e => e.subject.kind === 'professor').length, 2);
    value(await target.deleteEntry(ownerId, manual.entry.id, manual.entry.revision));
    const remaining = courseEntries(value(await target.snapshot()))[0];
    assert.equal(remaining.subject.professorLink, undefined);
    assert.equal(remaining.subject.professor, faculty.displayName);
    assert.deepEqual(remaining.subject.gradeRecord, basic.gradeRecord);
    assert.deepEqual(remaining.subject.review, basic.review);
  } finally { repo.close(); target.close(); }
});
