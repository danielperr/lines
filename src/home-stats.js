// Figures for the stat tiles at the top of the home screen, built from the
// planner's courses. Pure — dates stay ISO and are formatted by the view.

import { canMarkDone } from './course/milestone.js';

const byDeadline = (a, b) => a.date.localeCompare(b.date)
  || a.courseName.localeCompare(b.courseName)
  || a.title.localeCompare(b.title);

/** Every upcoming milestone across all courses, soonest first. Empty when none is ahead. */
export const upcomingDeadlines = (courses) => courses
  .flatMap((c) => (c.upcomingMilestones ?? []).map((m) => ({
    courseId: c.id,
    courseName: c.name,
    milestoneId: m.id,
    title: m.title,
    date: m.date,
    daysTo: m.daysTo,
    canMarkDone: canMarkDone(m),
    hasNotes: m.hasNotes === true,
  })))
  .sort(byDeadline);

/**
 * Lectures already out but not yet watched, summed over every course with a
 * schedule: how much catching up it takes to be on track. Null when no course
 * has lectures.
 */
export const catchUp = (courses) => {
  const withLectures = courses.filter((c) => c.lectures);
  if (withLectures.length === 0) return null;
  const behind = withLectures.filter((c) => c.lectures.behind > 0);
  return {
    lectures: behind.reduce((sum, c) => sum + c.lectures.behind, 0),
    hours: behind.reduce((sum, c) => sum + c.lectures.hoursBehind, 0),
    courses: behind.length,
  };
};
