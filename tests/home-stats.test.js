import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catchUp, upcomingDeadlines } from '../src/home-stats.js';

const course = (id, overrides = {}) => ({ id, name: id.toUpperCase(), lectures: null, nextMilestone: null, ...overrides });
const milestone = (title, date, daysTo) => ({ id: title, kind: 'exam', title, date, daysTo });
const lectures = (behind, hoursPerLecture = 1.5) => ({ total: 10, released: 4, watched: 4 - behind, behind, hoursBehind: behind * hoursPerLecture });

test('catchUp totals released, unwatched lectures and their hours', () => {
  const result = catchUp([
    course('a', { lectures: lectures(2, 1.5) }),
    course('b', { lectures: lectures(1, 2) }),
    course('c'),
  ]);
  assert.deepEqual(result, { lectures: 3, hours: 5, courses: 2 });
});

test('catchUp reports zero when every course is caught up', () => {
  assert.deepEqual(catchUp([course('a', { lectures: lectures(0) })]), { lectures: 0, hours: 0, courses: 0 });
});

test('catchUp is null when no course has lectures', () => {
  assert.equal(catchUp([course('a'), course('b')]), null);
});

test('upcomingDeadlines lists every milestone across courses, soonest first', () => {
  const result = upcomingDeadlines([
    course('a', { upcomingMilestones: [milestone('Quiz', '2026-12-03', 7), milestone('Final', '2026-12-20', 24)] }),
    course('b', { upcomingMilestones: [milestone('HW', '2026-12-10', 14)] }),
    course('c'),
  ]);
  assert.deepEqual(result.map((d) => [d.courseId, d.title]), [['a', 'Quiz'], ['b', 'HW'], ['a', 'Final']]);
  assert.deepEqual(result[1], {
    courseId: 'b', courseName: 'B', milestoneId: 'HW', title: 'HW', date: '2026-12-10', daysTo: 14, canMarkDone: false, hasNotes: false,
  });
});

test('upcomingDeadlines breaks a same-day tie by course name, then title', () => {
  const result = upcomingDeadlines([
    course('z', { upcomingMilestones: [milestone('HW', '2026-12-03', 7)] }),
    course('m', { upcomingMilestones: [milestone('Lab', '2026-12-03', 7), milestone('Essay', '2026-12-03', 7)] }),
  ]);
  assert.deepEqual(result.map((d) => d.title), ['Essay', 'Lab', 'HW']);
});

test('upcomingDeadlines is empty when nothing is ahead', () => {
  assert.deepEqual(upcomingDeadlines([course('a')]), []);
});

test('upcoming assignments can be marked done; exams cannot', () => {
  const result = upcomingDeadlines([
    course('a', { upcomingMilestones: [milestone('Quiz', '2026-12-03', 7), { ...milestone('HW', '2026-12-04', 8), kind: 'assignment' }] }),
  ]);
  assert.deepEqual(result.map((d) => [d.milestoneId, d.canMarkDone]), [['Quiz', false], ['HW', true]]);
});
