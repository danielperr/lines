// A milestone is a dated checkpoint inside a course (exam or assignment),
// optionally with extra prep work to do before it.

import { isValidIsoDate } from '../dates.js';

export const MILESTONE_KINDS = Object.freeze(['exam', 'assignment']);
export const MAX_MILESTONE_TITLE = 80;
/** Notes hold pasted instructions; everything lives in localStorage, so keep them bounded. */
export const MAX_NOTES = 5000;

/**
 * Prep is always entered in hours. It is stored in the older unit shape
 * ({ unit, total, done, hoursPerUnit }) with a fixed unit of one hour, so the
 * planner needs no changes.
 */
export const PREP_UNIT = 'hours';

/** Prep of `total` hours with `done` hours logged. */
export const hoursPrep = (total, done = 0) => ({ unit: PREP_UNIT, total, done, hoursPerUnit: 1 });

const isHoursPrep = (prep) => prep.unit === PREP_UNIT && prep.hoursPerUnit === 1;

/** Converts prep saved in chapters, days, etc. to hours; hours prep and null come back as they are. */
export const toHoursPrep = (prep) => {
  if (prep === null || isHoursPrep(prep)) return prep;
  return hoursPrep(prep.total * prep.hoursPerUnit, prep.done * prep.hoursPerUnit);
};

const isPositiveNumber = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;
const isNonNegativeNumber = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** Only assignments can be marked done; an exam is over once its date passes. */
export const canMarkDone = (milestone) => milestone.kind === 'assignment';

/** A done assignment no longer counts as a deadline or as work left. */
export const isDone = (milestone) => canMarkDone(milestone) && milestone.done === true;

/** True when the milestone has notes worth showing. */
export const hasNotes = (milestone) => typeof milestone.notes === 'string' && milestone.notes.trim() !== '';

/** Exams set when earlier lectures are due; assignments do not. */
export const gatesLectures = (milestone) => milestone.kind === 'exam';

const prepErrors = (prep) => {
  if (prep === null) return [];
  if (typeof prep !== 'object') return ['Prep is invalid.'];
  const errors = [];
  if (typeof prep.unit !== 'string' || prep.unit.trim() === '') errors.push('Prep needs a unit name.');
  if (!isPositiveNumber(prep.total)) errors.push('Prep amount must be greater than 0.');
  if (!isNonNegativeNumber(prep.done)) errors.push('Prep done cannot be negative.');
  else if (isPositiveNumber(prep.total) && prep.done > prep.total) errors.push('Prep done cannot exceed the total.');
  if (!isPositiveNumber(prep.hoursPerUnit)) errors.push('Prep hours per unit must be greater than 0.');
  return errors;
};

const titleError = (title) => {
  if (typeof title !== 'string' || title.trim() === '') return 'Title is required.';
  return title.trim().length > MAX_MILESTONE_TITLE ? `Keep the title to ${MAX_MILESTONE_TITLE} characters.` : null;
};

const notesError = (m) => {
  if (!('notes' in m)) return null;
  if (typeof m.notes !== 'string') return 'Notes are invalid.';
  return m.notes.length > MAX_NOTES ? `Keep the notes to ${MAX_NOTES} characters.` : null;
};

/** Returns human-readable problems; empty means valid. */
export const validateMilestone = (m) => {
  const errors = [];
  if (!MILESTONE_KINDS.includes(m.kind)) errors.push('Pick exam or assignment.');
  const title = titleError(m.title);
  if (title) errors.push(title);
  if (!isValidIsoDate(m.date)) errors.push('Date is invalid.');
  const notes = notesError(m);
  if (notes) errors.push(notes);
  return [...errors, ...prepErrors(m.prep ?? null)];
};
