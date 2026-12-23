// Wires the exam/assignment sheet. Values go through milestone-draft.js, which
// does the conversion and validation.

import { h, newId } from './dom.js';
import { draftFromMilestone, milestoneFromDraft } from './course/milestone-draft.js';
import { kindLabel } from './detail-model.js';

const TEXT_FIELDS = ['kind', 'title', 'date', 'total', 'done', 'notes'];

const courseChip = ({ id, name, color }) => h('label', { class: 'course-chip', dataset: { color } },
  h('input', { type: 'radio', name: 'courseId', value: id }),
  h('span', {}, name));

/** onSave(courseId, milestone); onDelete(courseId, milestoneId); onNewCourse(). */
export const createMilestoneForm = ({ dialog, onSave, onDelete, onNewCourse }) => {
  const form = dialog.querySelector('form');
  const $ = (selector) => form.querySelector(selector);
  const errorsEl = $('#milestone-errors');
  const titleEl = $('#milestone-dialog-title');
  const deleteBtn = $('#milestone-delete-btn');
  const coursePicker = $('#milestone-course');
  const chipsEl = $('#milestone-course-chips');
  let courseId = null;
  let editing = null;

  const readDraft = () => ({
    ...Object.fromEntries(TEXT_FIELDS.map((name) => [name, form.elements[name].value])),
    hasPrep: form.elements.hasPrep.checked,
  });

  const fill = (draft) => {
    TEXT_FIELDS.forEach((name) => { form.elements[name].value = draft[name]; });
    form.elements.hasPrep.checked = draft.hasPrep;
  };

  const syncPrep = () => { $('#milestone-prep-fields').hidden = !form.elements.hasPrep.checked; };

  const syncTitle = () => {
    const kind = kindLabel(form.elements.kind.value);
    titleEl.textContent = editing ? `Edit ${kind.toLowerCase()}` : `New ${kind.toLowerCase()}`;
  };

  const pickedChip = () => chipsEl.querySelector('input:checked');

  /** Shows the course picker for `courses`, or hides it when the course is already known. */
  const setCourses = (courses) => {
    coursePicker.hidden = courses === null;
    chipsEl.replaceChildren(...(courses ?? []).map(courseChip));
    if (courses?.length === 1) chipsEl.querySelector('input').checked = true;
  };

  // The sheet takes the picked course's color.
  const syncPickedCourse = () => {
    const chip = pickedChip();
    courseId = chip?.value ?? null;
    if (chip) dialog.dataset.color = chip.closest('.course-chip').dataset.color;
    else delete dialog.dataset.color;
  };

  const show = (forCourseId, milestone, kind, courses) => {
    courseId = forCourseId;
    editing = milestone ?? null;
    form.reset();
    setCourses(courses);
    if (courses) syncPickedCourse();
    errorsEl.textContent = '';
    fill(draftFromMilestone(editing, kind));
    deleteBtn.hidden = !editing;
    syncPrep();
    syncTitle();
    dialog.showModal();
  };

  /** Edits `milestone`, or adds one of `kind`, in a known course. */
  const open = (forCourseId, milestone, kind = 'exam') => show(forCourseId, milestone, kind, null);

  /** Adds a deadline to one of `courses` ({ id, name, color }), picked in the form. */
  const openForAnyCourse = (courses) => show(null, null, 'assignment', courses);

  form.addEventListener('change', (e) => { if (e.target.name === 'kind') syncTitle(); });
  chipsEl.addEventListener('change', syncPickedCourse);
  $('#milestone-new-course').addEventListener('click', onNewCourse);
  form.elements.hasPrep.addEventListener('change', syncPrep);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const result = milestoneFromDraft(readDraft(), editing?.id ?? newId());
    const errors = [...(courseId ? [] : ['Pick a course.']), ...(result.ok ? [] : result.errors)];
    if (errors.length) {
      errorsEl.textContent = errors.join(' ');
      dialog.scrollTop = 0;
      return;
    }
    onSave(courseId, result.milestone);
    dialog.close();
  });

  deleteBtn.addEventListener('click', () => {
    if (!editing) return;
    dialog.close();
    onDelete(courseId, editing.id);
  });

  return { open, openForAnyCourse };
};
