// Plans every course at once: lectures and prep from all courses compete for
// the same weekly hours. Returns each course's status (most urgent first) and
// today's suggested tasks. Pure — no DOM, no storage.

import { daysBetween } from '../dates.js';
import { courseLectures, lectureJobs, summarizeLectures } from './lectures.js';
import { prepJobs, summarizePrep } from './prep.js';
import { dailyHours, slackCalculator } from './slack.js';
import { SEVERITY, courseSignals, courseStatus } from './status.js';
import { hasNotes, isDone } from './milestone.js';
import { activeSnooze } from './snooze.js';
import { todayTasks } from './today.js';

const summarizeMilestones = (milestones, todayIso) => [...milestones]
  .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
  .map((m) => ({
    id: m.id,
    kind: m.kind,
    title: m.title,
    date: m.date,
    daysTo: daysBetween(todayIso, m.date),
    hasNotes: hasNotes(m),
    prep: m.prep ? { done: m.prep.done, total: m.prep.total } : null,
  }));

const upcomingMilestonesOf = (course, todayIso) =>
  summarizeMilestones(course.milestones.filter((m) => m.date >= todayIso && !isDone(m)), todayIso);

// Passed with prep left: still counts against the course, so it must stay visible.
const overdueMilestonesOf = (course, prep, todayIso) =>
  summarizeMilestones(course.milestones.filter((m) => m.date < todayIso && prep.some((p) => p.milestoneId === m.id)), todayIso);

const nextPrepOf = (prep) => {
  const waiting = prep.find((p) => !p.inWindow);
  return waiting
    ? { milestoneId: waiting.milestoneId, title: waiting.title, startBy: waiting.startBy, opensOn: waiting.opensOn }
    : null;
};

const summarizeCourse = ({ course, lectures, prep }, slackAt, perDay, todayIso) => {
  const lectureSummary = summarizeLectures(course, lectures, slackAt, perDay, todayIso);
  const signals = courseSignals(lectureSummary, prep);
  const upcomingMilestones = upcomingMilestonesOf(course, todayIso);
  const nextMilestone = upcomingMilestones[0] ?? null;
  return {
    id: course.id,
    name: course.name,
    ...courseStatus(lectureSummary, prep, signals, nextMilestone !== null),
    signals,
    lectures: lectureSummary,
    prep,
    nextMilestone,
    upcomingMilestones,
    overdueMilestones: overdueMilestonesOf(course, prep, todayIso),
    nextPrep: nextPrepOf(prep),
    snoozedUntil: activeSnooze(course, todayIso),
  };
};

const byUrgency = (a, b) => SEVERITY[b.status] - SEVERITY[a.status]
  || (a.nextMilestone?.date ?? '9999').localeCompare(b.nextMilestone?.date ?? '9999')
  || a.name.localeCompare(b.name);

/** Plans `{ weeklyHours, courses }` as of `todayIso`. Returns `{ courses, today }`. */
export const planCourses = ({ weeklyHours, courses }, todayIso) => {
  const perDay = dailyHours(weeklyHours);
  const withLectures = courses.map((course) => ({ course, lectures: courseLectures(course) }));
  const jobs = withLectures.flatMap(({ course, lectures }) => [...lectureJobs(lectures, todayIso), ...prepJobs(course, todayIso)]);
  const slackAt = slackCalculator(jobs, todayIso, perDay);
  const entries = withLectures.map((e) => ({ ...e, prep: summarizePrep(e.course, slackAt, perDay, todayIso) }));
  return {
    courses: entries.map((e) => summarizeCourse(e, slackAt, perDay, todayIso)).sort(byUrgency),
    today: todayTasks(entries, perDay, todayIso),
  };
};
