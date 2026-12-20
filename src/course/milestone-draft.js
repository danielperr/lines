// Converts between a milestone and the string values of the milestone sheet.
// Prep is entered in hours only: `total` is hours of prep, `done` hours logged.

import { hoursPrep, toHoursPrep, validateMilestone } from './milestone.js';

/** Form values for a milestone, or for a new one of `kind`. */
export const draftFromMilestone = (milestone, kind = 'exam') => {
  if (!milestone) return { kind, title: '', date: '', hasPrep: false, total: '', done: '0', notes: '' };
  const prep = toHoursPrep(milestone.prep ?? null);
  return {
    kind: milestone.kind,
    title: milestone.title,
    date: milestone.date,
    hasPrep: Boolean(prep),
    total: prep ? String(prep.total) : '',
    done: prep ? String(prep.done) : '0',
    notes: milestone.notes ?? '',
  };
};

const toNumber = (text) => (String(text).trim() === '' ? Number.NaN : Number(text));

/** Returns { ok: true, milestone } or { ok: false, errors }. */
export const milestoneFromDraft = (draft, id) => {
  const prep = draft.hasPrep ? hoursPrep(toNumber(draft.total), toNumber(draft.done || '0')) : null;
  const notes = (draft.notes ?? '').trim();
  const milestone = { id, kind: draft.kind, title: draft.title.trim(), date: draft.date, prep, ...(notes ? { notes } : {}) };
  const errors = validateMilestone(milestone);
  return errors.length ? { ok: false, errors } : { ok: true, milestone };
};
