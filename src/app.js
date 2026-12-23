import { assignColor, colorsById, nextColor } from './course/color.js';
import { addLecture, cancelLecture, removeMilestone, saveMilestone, setMilestoneDone, setWatched, stepPrep } from './course/edit.js';
import { planCourses } from './course/planner.js';
import { snoozeCourse, snoozeError, unsnoozeCourse } from './course/snooze.js';
import { releasedBy } from './course/schedule.js';
import {
  DEFAULT_STATE, LEGACY_STORAGE_KEY, STORAGE_KEY, loadState, parseState, saveState, serializeState,
} from './course/store.js';
import { h, formatDate, localTodayIso } from './dom.js';
import { guardDialog } from './change-guard.js';
import { renderCourseDetail } from './course-detail-view.js';
import { createCourseEditForm } from './course-edit-form.js';
import { createCourseWizard } from './course-wizard-form.js';
import { renderHome } from './home-view.js';
import { createMilestoneForm } from './milestone-form.js';
import { registerOffline } from './offline.js';
import { isClosing } from './sheet-motion.js';
import { enableSwipeToClose, requestClose } from './sheet-swipe.js';
import { enableBackdropClose } from './sheet-backdrop.js';
import { createToast } from './toast.js';
import { createUndo } from './undo.js';
import { replacePrompt } from './backup.js';

const $ = (selector) => document.querySelector(selector);
const root = $('#app');
const settingsDialog = $('#settings-dialog');
const settingsForm = $('#settings-form');
const addDeadlineButton = $('#add-btn');

let state = null;
const UNDO_MS = 6000;

const { show: showToast, hide: hideToast } = createToast($('#toast'));

const undo = createUndo({ show: showToast, hide: hideToast, timeoutMs: UNDO_MS });

/** A plain message; it replaces (and cancels) any pending Undo. */
const toast = (message) => {
  undo.dismiss();
  showToast(message);
};

const render = () => {
  const plan = planCourses(state, localTodayIso());
  renderHome(root, { plan, colors: colorsById(state.courses), actions });
  addDeadlineButton.hidden = state.courses.length === 0;
  renderDetail(plan);
};

const commit = (nextState) => {
  state = nextState;
  const saved = saveState(state);
  if (!saved.ok) toast(saved.error);
  render();
};

/** Applies a change and offers to put the previous state back. */
const commitUndoable = (nextState, message) => {
  const previous = state;
  commit(nextState);
  undo.offer(message, () => {
    commit(previous);
    showToast('Undone.');
  });
};

const findCourse = (id) => state.courses.find((c) => c.id === id);

const withCourse = (course) => ({ ...state, courses: state.courses.map((c) => (c.id === course.id ? course : c)) });

// ---- Add-course wizard ----

const addCourse = (course) => {
  const colored = assignColor(course, state.courses);
  commitUndoable({ ...state, courses: [...state.courses, colored] }, `Added "${colored.name}"`);
};

const courseWizard = createCourseWizard({
  dialog: $('#course-dialog'),
  onSave: addCourse,
  getCourseNames: () => state.courses.map((c) => c.name),
  getNextColor: () => nextColor(state.courses),
});

// ---- Course changes (all undoable) ----

/** Applies fn to one course; does nothing when fn returns the same course. */
const changeCourse = (courseId, fn, message) => {
  const course = findCourse(courseId);
  if (!course) return;
  const next = fn(course);
  if (next === course) return;
  commitUndoable(withCourse(next), message(next, course));
};

const watch = (courseId, delta) => changeCourse(courseId, (c) => setWatched(c, c.watched + delta, localTodayIso()),
  (c) => `${c.name}: ${c.watched}/${releasedBy(c.schedule, localTodayIso())} watched`);

const prepStep = (courseId, milestoneId, delta) => changeCourse(courseId, (c) => stepPrep(c, milestoneId, delta), (c) => {
  const m = c.milestones.find((x) => x.id === milestoneId);
  return `${m.title}: ${m.prep.done}/${m.prep.total} ${m.prep.unit}`;
});

const markDone = (courseId, milestoneId, done) => changeCourse(courseId, (c) => setMilestoneDone(c, milestoneId, done), (c) => {
  const { title } = c.milestones.find((m) => m.id === milestoneId);
  return done ? `Done: "${title}"` : `"${title}" not done`;
});

const lectureChange = (courseId, iso, op) => changeCourse(courseId, (c) => (op === 'cancel' ? cancelLecture(c, iso) : addLecture(c, iso)),
  () => `${op === 'cancel' ? 'Cancelled' : 'Added'} lecture on ${formatDate(iso)}`);

const snooze = (courseId, untilIso) => {
  const error = snoozeError(untilIso, localTodayIso());
  if (error) {
    toast(error);
    return;
  }
  changeCourse(courseId, (c) => snoozeCourse(c, untilIso, localTodayIso()),
    (c) => `${c.name}: snoozed until ${formatDate(untilIso)}`);
};

const unsnooze = (courseId) => changeCourse(courseId, unsnoozeCourse, (c) => `${c.name}: no longer snoozed`);

const saveMilestoneTo = (courseId, milestone) => changeCourse(courseId, (c) => saveMilestone(c, milestone),
  () => `Saved "${milestone.title}"`);

const deleteMilestone = (courseId, milestoneId) => changeCourse(courseId, (c) => removeMilestone(c, milestoneId),
  (c, before) => `Deleted "${before.milestones.find((m) => m.id === milestoneId)?.title ?? 'milestone'}"`);

const saveCourse = (course) => changeCourse(course.id, () => course, () => `Saved "${course.name}"`);

const deleteCourse = (courseId) => {
  const course = findCourse(courseId);
  if (!course) return;
  detailDialog.close();
  commitUndoable({ ...state, courses: state.courses.filter((c) => c.id !== courseId) }, `Deleted "${course.name}"`);
};

// ---- Course detail, milestone and edit sheets ----

const detailDialog = $('#course-detail');
let detailCourseId = null;

const milestoneForm = createMilestoneForm({ dialog: $('#milestone-dialog'), onSave: saveMilestoneTo, onDelete: deleteMilestone, onNewCourse: () => leaveForNewCourse() });
const markMilestoneClean = guardDialog($('#milestone-dialog'));

const courseEditForm = createCourseEditForm({
  dialog: $('#course-edit-dialog'),
  onSave: saveCourse,
  onDelete: deleteCourse,
  getOtherNames: (id) => state.courses.filter((c) => c.id !== id).map((c) => c.name),
});
const markCourseEditClean = guardDialog($('#course-edit-dialog'));

const colorOf = (courseId) => colorsById(state.courses).get(courseId);

// The milestone sheet takes the color of the course it belongs to.
const openMilestone = (courseId, milestone, kind) => {
  $('#milestone-dialog').dataset.color = colorOf(courseId);
  milestoneForm.open(courseId, milestone, kind);
  markMilestoneClean();
};

// From the home screen: the form asks which course the deadline is for.
const addDeadline = () => {
  const colors = colorsById(state.courses);
  milestoneForm.openForAnyCourse(state.courses.map(({ id, name }) => ({ id, name, color: colors.get(id) })));
  markMilestoneClean();
};

/** "+ New course" in the deadline form: the course wizard also takes deadlines. */
const leaveForNewCourse = () => {
  const dialog = $('#milestone-dialog');
  requestClose(dialog);
  if (!dialog.open || isClosing(dialog)) actions.addCourse();
};

const editMilestone = (courseId, id) => openMilestone(courseId, findCourse(courseId)?.milestones.find((m) => m.id === id));

const detailActions = (courseId) => ({
  watch: (delta) => watch(courseId, delta),
  stepPrep: (milestoneId, delta) => prepStep(courseId, milestoneId, delta),
  setDone: (milestoneId, done) => markDone(courseId, milestoneId, done),
  editMilestone: (id) => editMilestone(courseId, id),
  addMilestone: (kind) => openMilestone(courseId, null, kind),
  cancelLecture: (iso) => lectureChange(courseId, iso, 'cancel'),
  addLecture: (iso) => lectureChange(courseId, iso, 'add'),
  snooze: (iso) => snooze(courseId, iso),
  unsnooze: () => unsnooze(courseId),
});

/** Redraws the open course sheet from the latest plan; closes it if the course is gone. */
const renderDetail = (plan) => {
  if (!detailCourseId) return;
  const course = findCourse(detailCourseId);
  if (!course) {
    detailDialog.close();
    return;
  }
  $('#course-detail-title').textContent = course.name;
  detailDialog.dataset.color = colorOf(course.id);
  renderCourseDetail($('#course-detail-body'), {
    course,
    planned: plan.courses.find((c) => c.id === course.id),
    todayIso: localTodayIso(),
    actions: detailActions(course.id),
  });
};

const openCourse = (courseId) => {
  detailCourseId = courseId;
  renderDetail(planCourses(state, localTodayIso()));
  detailDialog.scrollTop = 0;
  detailDialog.showModal();
};

detailDialog.addEventListener('close', () => { detailCourseId = null; });
document.querySelectorAll('dialog.sheet').forEach((sheet) => {
  enableSwipeToClose(sheet);
  enableBackdropClose(sheet);
});
detailDialog.querySelector('[data-detail-close]').addEventListener('click', () => detailDialog.close());
$('#course-detail-edit').addEventListener('click', () => {
  const course = findCourse(detailCourseId);
  if (!course) return;
  courseEditForm.open(course, colorOf(course.id));
  markCourseEditClean();
});

// ---- Settings dialog ----

const openSettings = () => {
  settingsForm.reset();
  $('#settings-errors').textContent = '';
  settingsForm.elements.weeklyHours.value = state.weeklyHours;
  settingsDialog.showModal();
};

settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const weeklyHours = Number(settingsForm.elements.weeklyHours.value);
  if (!Number.isFinite(weeklyHours) || weeklyHours <= 0 || weeklyHours > 168) {
    $('#settings-errors').textContent = 'Enter between 1 and 168 hours.';
    return;
  }
  commit({ ...state, weeklyHours });
  settingsDialog.close();
  toast(`Saved · ${weeklyHours}h per week`);
});

$('#export-btn').addEventListener('click', () => {
  const blob = new Blob([serializeState(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: `courses-${localTodayIso()}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

/** Reads a backup file and replaces the data, asking first if courses would be lost. */
const importBackup = async (file, { onError, onDone }) => {
  try {
    const result = parseState(await file.text());
    if (!result.ok) {
      onError(`Import failed: ${result.error}`);
      return;
    }
    const question = replacePrompt(state.courses.length, result.state.courses.length);
    if (question && !window.confirm(question)) return;
    commit(result.state);
    onDone();
    const count = result.state.courses.length;
    toast(`Imported ${count} course${count === 1 ? '' : 's'}.`);
  } catch (error) {
    onError(`Could not read the file: ${error.message}`);
  }
};

/** Runs `onFile` with the file picked in `input`, then clears it so the same file can be picked again. */
const onFilePicked = (input, onFile) => input.addEventListener('change', () => {
  const [file] = input.files;
  input.value = '';
  if (file) onFile(file);
});

onFilePicked($('#import-input'), (file) => importBackup(file, {
  onError: (message) => { $('#settings-errors').textContent = message; },
  onDone: () => settingsDialog.close(),
}));

// The welcome screen's "Import a backup" uses its own picker; errors go to a toast.
const welcomeImportInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'aria-hidden': 'true' });
document.body.append(welcomeImportInput);
onFilePicked(welcomeImportInput, (file) => importBackup(file, { onError: toast, onDone: () => {} }));

// ---- Wiring ----

const markSettingsClean = guardDialog(settingsDialog);
const markCourseClean = guardDialog($('#course-dialog'));

const actions = {
  watch: (courseId) => watch(courseId, 1),
  markDone: (courseId, milestoneId) => markDone(courseId, milestoneId, true),
  editDeadline: editMilestone,
  openCourse,
  importBackup: () => welcomeImportInput.click(),
  addCourse: () => { courseWizard.open(); markCourseClean(); },
};

addDeadlineButton.addEventListener('click', addDeadline);
$('#settings-btn').addEventListener('click', () => { openSettings(); markSettingsClean(); });

// iOS Safari only applies :active (pressed styles) when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

// Re-render when the app comes back into view, so "today" stays current.
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

const init = () => {
  const loaded = loadState();
  if (loaded.ok) {
    state = loaded.state;
  } else {
    const backupKey = `${STORAGE_KEY}:unreadable-${Date.now()}`;
    localStorage.setItem(backupKey, localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY));
    state = { ...DEFAULT_STATE, courses: [] };
    toast(`Saved data could not be loaded (${loaded.error}). A copy was kept as "${backupKey}".`);
  }
  render();
};

init();
registerOffline();
