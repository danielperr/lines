// Text and data for the home screen (one card per course), built from the
// planner's output. Pure — dates stay ISO here and are formatted by the view.

import { canMarkDone } from './course/milestone.js';
import { formatHours } from './dom.js';
import { lectureProgress } from './progress-model.js';

export const PILL_TEXT = Object.freeze({ ok: 'On track', tight: 'Tight', behind: 'Behind', overdue: 'Overdue', done: 'Done' });

/** A course with this many deadlines or more folds the later ones into a drawer. */
export const DRAWER_FROM = 3;

const LATE = new Set(['behind', 'overdue']);

/** "Today", "Tomorrow", "9 days", "3 days ago". */
export const daysText = (days) => {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `${days} days` : `${-days} days ago`;
};

// ---- Lectures ----

const lectureStatusText = ({ behind, watched, total }) => {
  if (behind > 0) return `${behind} to watch`;
  return watched >= total ? 'All watched' : 'Caught up';
};

const lecturesOf = (course, tasks) => {
  const progress = lectureProgress(course.lectures);
  if (!progress) return null;
  const { behind, status } = course.lectures;
  const today = tasks.filter((t) => t.kind === 'lectures').reduce((sum, t) => sum + t.units, 0);
  return {
    progress,
    text: [lectureStatusText(course.lectures), today ? `${today} today` : null].filter(Boolean).join(' · '),
    status: behind > 0 ? status : 'ok',
    canPlus: behind > 0,
    plusLabel: `Mark the next lecture of ${course.name} watched`,
  };
};

// ---- Deadlines ----

const prepText = (prep) => {
  if (!prep) return 'No prep';
  return prep.done >= prep.total ? 'Prep done' : `${prep.done} of ${prep.total}h prep`;
};

/** The one thing worth flagging on a deadline: late, else work for today, else tight. */
const tagOf = (prep, hoursToday) => {
  const status = prep?.inWindow ? prep.status : 'ok';
  if (status === 'overdue') return { text: 'Overdue', status };
  if (status === 'behind') return { text: `${formatHours(prep.hoursShort)} behind`, status };
  if (hoursToday > 0) return { text: `${formatHours(hoursToday)} today`, status: 'tight' };
  return status === 'tight' ? { text: 'Tight', status } : null;
};

const deadlinesOf = (course, tasks) => {
  const milestones = [...course.overdueMilestones, ...course.upcomingMilestones];
  const hasDrawer = milestones.length >= DRAWER_FROM;
  return milestones.map((m, index) => {
    const prep = course.prep.find((p) => p.milestoneId === m.id);
    const hoursToday = tasks.filter((t) => t.milestoneId === m.id).reduce((sum, t) => sum + t.hours, 0);
    const tag = tagOf(prep, hoursToday);
    // Folding must never hide a problem or today's work.
    const mustShow = index === 0 || hoursToday > 0 || LATE.has(tag?.status);
    return {
      id: m.id,
      kind: m.kind,
      title: m.title,
      date: m.date,
      when: daysText(m.daysTo),
      prepText: prepText(m.prep),
      canMarkDone: canMarkDone(m),
      hasNotes: m.hasNotes,
      tag,
      folded: hasDrawer && !mustShow,
    };
  });
};

const drawerText = (deadlines) => {
  const count = deadlines.filter((d) => d.folded).length;
  return count ? `${count} more deadline${count === 1 ? '' : 's'}` : null;
};

// ---- Cards ----

/** One home card from a planned course, its color key and all of today's tasks. */
export const courseCard = (course, color, todayTasks) => {
  const tasks = todayTasks.filter((t) => t.courseId === course.id);
  const lectures = lecturesOf(course, tasks);
  const deadlines = deadlinesOf(course, tasks);
  return {
    id: course.id,
    name: course.name,
    color,
    lectures,
    deadlines,
    drawerText: drawerText(deadlines),
    hasWorkToday: tasks.length > 0,
    snoozedUntil: course.snoozedUntil ?? null,
    label: [`${course.name}: ${course.statusText}.`, lectures ? `${lectures.progress.label}.` : null].filter(Boolean).join(' '),
  };
};

const NO_DEADLINE = '9999';
const nearestDate = (course) => (course.overdueMilestones[0] ?? course.upcomingMilestones[0])?.date ?? NO_DEADLINE;

/** Courses by nearest deadline, so what is due next is at the top. */
export const coursesByDeadline = (courses) => [...courses]
  .sort((a, b) => nearestDate(a).localeCompare(nearestDate(b)) || a.name.localeCompare(b.name));
