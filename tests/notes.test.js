import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_NOTES, hasNotes, validateMilestone } from '../src/course/milestone.js';
import { draftFromMilestone, milestoneFromDraft } from '../src/course/milestone-draft.js';
import { notesPreview } from '../src/detail-model.js';
import { parseState } from '../src/course/store.js';
import { planCourses } from '../src/course/planner.js';
import { courseCard } from '../src/home-model.js';

const hw = (overrides = {}) => ({ id: 'hw', kind: 'assignment', title: 'HW1', date: '2026-12-20', prep: null, ...overrides });

// ---- Model ----

test('a milestone may carry notes up to the limit', () => {
  assert.deepEqual(validateMilestone(hw({ notes: 'Submit as PDF.\nGroups of two.' })), []);
  assert.deepEqual(validateMilestone(hw({ notes: 'x'.repeat(MAX_NOTES) })), []);
  assert.deepEqual(validateMilestone(hw()), []);
});

test('notes that are too long or not text are rejected', () => {
  assert.deepEqual(validateMilestone(hw({ notes: 'x'.repeat(MAX_NOTES + 1) })), [`Keep the notes to ${MAX_NOTES} characters.`]);
  assert.deepEqual(validateMilestone(hw({ notes: 5 })), ['Notes are invalid.']);
});

test('exams can have notes too', () => {
  assert.deepEqual(validateMilestone(hw({ kind: 'exam', notes: 'Open book.' })), []);
});

test('hasNotes is true only for non-blank notes', () => {
  assert.equal(hasNotes(hw({ notes: 'Read ch. 3' })), true);
  assert.equal(hasNotes(hw({ notes: '   ' })), false);
  assert.equal(hasNotes(hw()), false);
});

// ---- Sheet drafts ----

test('a blank draft has empty notes', () => {
  assert.equal(draftFromMilestone(null, 'assignment').notes, '');
});

test('notes round-trip through the sheet, line breaks kept', () => {
  const m = hw({ notes: 'Part A: proofs.\n\nPart B: code, in Python.' });
  assert.deepEqual(milestoneFromDraft(draftFromMilestone(m), m.id), { ok: true, milestone: m });
});

test('notes are trimmed and blank notes are left off', () => {
  const draft = { ...draftFromMilestone(hw()), notes: '  \n Use the template.\n ' };
  assert.equal(milestoneFromDraft(draft, 'hw').milestone.notes, 'Use the template.');
  const blank = { ...draftFromMilestone(hw()), notes: '  \n ' };
  assert.equal('notes' in milestoneFromDraft(blank, 'hw').milestone, false);
});

test('a draft with notes over the limit reports it', () => {
  const draft = { ...draftFromMilestone(hw()), notes: 'x'.repeat(MAX_NOTES + 1) };
  assert.deepEqual(milestoneFromDraft(draft, 'hw').errors, [`Keep the notes to ${MAX_NOTES} characters.`]);
});

// ---- Row marker ----

test('notesPreview is the first non-blank line, or null', () => {
  assert.equal(notesPreview('\n  \nSubmit by Moodle.\nTwo pages max.'), 'Submit by Moodle.');
  assert.equal(notesPreview('  '), null);
  assert.equal(notesPreview(undefined), null);
});

// ---- Storage ----

const stateWith = (milestone) => JSON.stringify({
  version: 5,
  weeklyHours: 20,
  courses: [{ id: 'c', name: 'Algebra', schedule: null, watched: 0, milestones: [milestone] }],
});

test('saved notes load back', () => {
  const { state } = parseState(stateWith(hw({ notes: 'Groups of two.' })));
  assert.equal(state.courses[0].milestones[0].notes, 'Groups of two.');
});

test('blank or non-text notes are dropped on load', () => {
  assert.equal('notes' in parseState(stateWith(hw({ notes: ' ' }))).state.courses[0].milestones[0], false);
  assert.equal('notes' in parseState(stateWith(hw({ notes: 7 }))).state.courses[0].milestones[0], false);
});

// ---- Home ----

test('deadlines on the home screen say which ones have notes', () => {
  const course = { id: 'c', name: 'Algebra', schedule: null, watched: 0, milestones: [hw({ notes: 'Groups of two.' }), hw({ id: 'q', title: 'Quiz', kind: 'exam' })] };
  const [planned] = planCourses({ weeklyHours: 20, courses: [course] }, '2026-12-01').courses;
  const rows = courseCard(planned, 'teal', []).deadlines;
  assert.deepEqual(rows.map((r) => [r.title, r.hasNotes]), [['HW1', true], ['Quiz', false]]);
});
