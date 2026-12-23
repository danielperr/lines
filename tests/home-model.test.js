import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PILL_TEXT, courseCard, coursesByDeadline, daysText } from '../src/home-model.js';

const milestone = (id, daysTo, overrides = {}) => ({
  id, kind: 'assignment', title: id.toUpperCase(), date: `2026-12-${String(daysTo + 1).padStart(2, '0')}`, daysTo, hasNotes: false, prep: null, ...overrides,
});

const planned = (overrides = {}) => ({
  id: 'algo',
  name: 'Algorithms',
  status: 'tight',
  statusText: '3 lectures behind',
  lectures: { total: 10, released: 7, watched: 4, behind: 3, status: 'tight' },
  prep: [],
  upcomingMilestones: [],
  overdueMilestones: [],
  snoozedUntil: null,
  ...overrides,
});

const card = (overrides, tasks = []) => courseCard(planned(overrides), 'teal', tasks);
const lectureTask = (overrides = {}) => ({ courseId: 'algo', kind: 'lectures', units: 2, hours: 3, ...overrides });
const prepTask = (milestoneId, hours, courseId = 'algo') => ({ courseId, kind: 'prep', milestoneId, units: hours, hours });
const prepInfo = (milestoneId, status, hoursShort = 0) => ({ milestoneId, status, hoursShort, inWindow: true });

// ---- Lecture progress ----

test('a card shows how many lectures are waiting and offers +1', () => {
  const { lectures, color } = card();
  assert.equal(color, 'teal');
  assert.equal(lectures.text, '3 to watch');
  assert.equal(lectures.status, 'tight');
  assert.equal(lectures.canPlus, true);
  assert.equal(lectures.progress.out, 0.7);
  assert.equal(lectures.progress.watched, 0.4);
  assert.equal(lectures.plusLabel, 'Mark the next lecture of Algorithms watched');
});

test('lectures suggested for today are counted, for this course only', () => {
  const tasks = [lectureTask(), lectureTask({ units: 1 }), lectureTask({ courseId: 'os', units: 5 })];
  assert.equal(card({}, tasks).lectures.text, '3 to watch · 3 today');
});

test('a caught-up course has nothing to add; a finished one says so', () => {
  const caughtUp = card({ lectures: { total: 10, released: 7, watched: 7, behind: 0, status: 'ok' } }).lectures;
  assert.deepEqual([caughtUp.text, caughtUp.status, caughtUp.canPlus], ['Caught up', 'ok', false]);
  const finished = card({ lectures: { total: 10, released: 10, watched: 10, behind: 0, status: 'done' } }).lectures;
  assert.deepEqual([finished.text, finished.status, finished.canPlus], ['All watched', 'ok', false]);
});

test('a course without lectures has no lecture progress', () => {
  assert.equal(card({ lectures: null }).lectures, null);
});

test('a card describes itself for screen readers in words', () => {
  assert.equal(card().label, 'Algorithms: 3 lectures behind. 4 of 10 lectures watched, 7 out.');
});

test('a card knows whether the course has work today', () => {
  assert.equal(card().hasWorkToday, false);
  assert.equal(card({}, [lectureTask()]).hasWorkToday, true);
  assert.equal(card({}, [lectureTask({ courseId: 'os' })]).hasWorkToday, false);
});

// ---- Deadlines ----

test('a deadline row carries what the list needs', () => {
  const [row] = card({ upcomingMilestones: [milestone('hw', 2, { hasNotes: true, prep: { done: 2, total: 6 } })] }).deadlines;
  assert.deepEqual(row, {
    id: 'hw', kind: 'assignment', title: 'HW', date: '2026-12-03', when: '2 days', prepText: '2 of 6h prep', canMarkDone: true, hasNotes: true, tag: null, folded: false,
  });
});

test('prep text covers no prep and finished prep; exams cannot be marked done', () => {
  const rows = card({ upcomingMilestones: [
    milestone('hw', 2), milestone('mid', 5, { kind: 'exam', prep: { done: 4, total: 4 } }),
  ] }).deadlines;
  assert.deepEqual(rows.map((r) => [r.prepText, r.canMarkDone]), [['No prep', true], ['Prep done', false]]);
});

test('daysText reads naturally', () => {
  assert.deepEqual([0, 1, 2, -1, -3].map(daysText), ['Today', 'Tomorrow', '2 days', 'Yesterday', '3 days ago']);
});

test('a tag shows the most pressing thing: behind, then hours for today, then tight', () => {
  const upcomingMilestones = [milestone('a', 2)];
  const tag = (prep, tasks) => card({ upcomingMilestones, prep }, tasks).deadlines[0].tag;
  assert.deepEqual(tag([prepInfo('a', 'behind', 17.3)], [prepTask('a', 3)]), { text: '17.3h behind', status: 'behind' });
  assert.deepEqual(tag([prepInfo('a', 'tight')], [prepTask('a', 3)]), { text: '3h today', status: 'tight' });
  assert.deepEqual(tag([prepInfo('a', 'tight')], []), { text: 'Tight', status: 'tight' });
  assert.equal(tag([prepInfo('a', 'ok')], []), null);
});

test('prep whose window has not opened gets no tag', () => {
  const prep = [{ ...prepInfo('a', 'tight'), inWindow: false }];
  assert.equal(card({ upcomingMilestones: [milestone('a', 20)], prep }).deadlines[0].tag, null);
});

test('a passed deadline with prep left comes first, tagged overdue', () => {
  const result = card({
    overdueMilestones: [milestone('old', 0, { daysTo: -2 })],
    upcomingMilestones: [milestone('next', 4)],
    prep: [prepInfo('old', 'overdue')],
  }).deadlines;
  assert.deepEqual(result.map((d) => d.id), ['old', 'next']);
  assert.deepEqual(result[0].tag, { text: 'Overdue', status: 'overdue' });
});

// ---- Drawer ----

const folded = (c) => c.deadlines.filter((d) => d.folded).map((d) => d.id);

test('one or two deadlines are all shown, with no drawer', () => {
  const c = card({ upcomingMilestones: [milestone('a', 1), milestone('b', 2)] });
  assert.deepEqual(folded(c), []);
  assert.equal(c.drawerText, null);
});

test('from three deadlines on, only the nearest shows and the rest fold', () => {
  const c = card({ upcomingMilestones: ['a', 'b', 'c', 'd'].map((id, i) => milestone(id, i + 1)) });
  assert.deepEqual(folded(c), ['b', 'c', 'd']);
  assert.equal(c.drawerText, '3 more deadlines');
});

test('the drawer never hides a deadline that is behind or has work today', () => {
  const upcomingMilestones = ['a', 'b', 'c', 'd'].map((id, i) => milestone(id, i + 1));
  const c = card({ upcomingMilestones, prep: [prepInfo('d', 'behind', 2)] }, [prepTask('c', 1)]);
  assert.deepEqual(folded(c), ['b']);
  assert.equal(c.drawerText, '1 more deadline');
});

test('there is no drawer when nothing would be folded', () => {
  const upcomingMilestones = ['a', 'b', 'c'].map((id, i) => milestone(id, i + 1));
  const c = card({ upcomingMilestones, prep: [prepInfo('b', 'behind', 2), prepInfo('c', 'behind', 2)] });
  assert.equal(c.drawerText, null);
});

// ---- Order ----

test('courses are ordered by their nearest deadline; ones without come last, by name', () => {
  const c = (name, dates, overdue = []) => ({
    name, upcomingMilestones: dates.map((date) => ({ date })), overdueMilestones: overdue.map((date) => ({ date })),
  });
  const courses = [c('Zen', []), c('Late', ['2027-01-10']), c('Art', []), c('Soon', ['2026-12-24']), c('Past', ['2027-02-01'], ['2026-12-01'])];
  assert.deepEqual(coursesByDeadline(courses).map((x) => x.name), ['Past', 'Soon', 'Late', 'Art', 'Zen']);
  assert.equal(courses[0].name, 'Zen', 'the input is left alone');
});

test('status labels cover every status', () => {
  assert.deepEqual(['ok', 'tight', 'behind', 'overdue', 'done'].map((s) => PILL_TEXT[s]), ['On track', 'Tight', 'Behind', 'Overdue', 'Done']);
});
