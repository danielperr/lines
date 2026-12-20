import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hoursPrep, toHoursPrep, validateMilestone } from '../src/course/milestone.js';
import { draftFromMilestone, milestoneFromDraft } from '../src/course/milestone-draft.js';
import { parseState } from '../src/course/store.js';
import { blankDraft, buildCourse, courseSummary } from '../src/course-wizard.js';
import { todayRows } from '../src/home-model.js';

const exam = (overrides = {}) => ({ id: 'mid', kind: 'exam', title: 'Midterm', date: '2026-12-20', prep: null, ...overrides });

// ---- Model ----

test('hoursPrep stores prep as plain hours', () => {
  assert.deepEqual(hoursPrep(6, 1.5), { unit: 'hours', total: 6, done: 1.5, hoursPerUnit: 1 });
  assert.deepEqual(validateMilestone(exam({ prep: hoursPrep(2.5, 0) })), []);
});

test('toHoursPrep turns unit-based prep into hours, done included', () => {
  assert.deepEqual(toHoursPrep({ unit: 'chapters', total: 5, done: 2, hoursPerUnit: 2 }), hoursPrep(10, 4));
  assert.deepEqual(toHoursPrep({ unit: 'days', total: 3, done: 0, hoursPerUnit: 4 }), hoursPrep(12, 0));
});

test('toHoursPrep keeps hours prep and null as they are', () => {
  const prep = hoursPrep(6, 2);
  assert.equal(toHoursPrep(prep), prep);
  assert.equal(toHoursPrep(null), null);
});

// ---- Sheet drafts ----

test('a blank draft asks only for hours', () => {
  assert.deepEqual(draftFromMilestone(null, 'assignment'), {
    kind: 'assignment', title: '', date: '', hasPrep: false, total: '', done: '0', notes: '',
  });
});

test('a draft round-trips hours prep', () => {
  const m = exam({ prep: hoursPrep(8, 2.5) });
  assert.deepEqual(draftFromMilestone(m).total, '8');
  assert.deepEqual(milestoneFromDraft(draftFromMilestone(m), m.id), { ok: true, milestone: m });
});

test('a draft turns the hours fields into hours prep', () => {
  const draft = { ...draftFromMilestone(null, 'exam'), title: 'Final', date: '2026-12-30', hasPrep: true, total: '6', done: '' };
  assert.deepEqual(milestoneFromDraft(draft, 'f').milestone.prep, hoursPrep(6, 0));
});

test('a draft with missing hours reports it', () => {
  const draft = { ...draftFromMilestone(null, 'exam'), title: 'Final', date: '2026-12-30', hasPrep: true, total: '' };
  assert.deepEqual(milestoneFromDraft(draft, 'f').errors, ['Prep amount must be greater than 0.']);
});

// ---- Storage ----

const stateWith = (prep) => JSON.stringify({
  version: 5,
  weeklyHours: 20,
  courses: [{ id: 'c', name: 'Algebra', schedule: null, watched: 0, milestones: [exam({ prep })] }],
});

test('saved unit-based prep loads as hours, keeping progress', () => {
  const { state } = parseState(stateWith({ unit: 'chapters', total: 5, done: 2, hoursPerUnit: 2 }));
  assert.deepEqual(state.courses[0].milestones[0].prep, hoursPrep(10, 4));
});

test('broken prep still fails the load instead of being converted', () => {
  assert.equal(parseState(stateWith({ unit: 'chapters', total: 5, done: 2, hoursPerUnit: 0 })).ok, false);
});

// ---- Wizard ----

test('the wizard amount is hours of prep', () => {
  const draft = {
    ...blankDraft('2026-12-01'),
    name: 'Algebra',
    hasLectures: false,
    deadlines: [{ kind: 'assignment', title: 'HW1', due: '2026-12-30', amount: '6' }],
  };
  const course = buildCourse(draft, () => 'id');
  assert.deepEqual(course.milestones[0].prep, hoursPrep(6, 0));
  assert.equal(courseSummary(draft, '2026-12-01').deadlines[0].detail, '6 hours of prep');
});

// ---- Today ----

test('a prep task on Today names the milestone without repeating the hours', () => {
  const [row] = todayRows([{
    kind: 'prep', courseId: 'c', courseName: 'Algebra', milestoneId: 'mid', title: 'Midterm', units: 2, unit: 'hours', hours: 2, due: '2026-12-20',
  }]);
  assert.equal(row.title, 'Midterm prep');
  assert.equal(row.detail, 'Algebra · 2h');
  assert.equal(row.plusLabel, 'Mark one hour of Midterm prep done');
});
