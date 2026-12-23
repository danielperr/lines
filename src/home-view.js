// Home screen: one card per course, nearest deadline first. Each card holds the
// course's lecture progress and its deadlines; with three or more, the later
// ones fold into a drawer. Colors come in as a course id → key map.
import { h, formatDate } from './dom.js';
import { courseCard, coursesByDeadline } from './home-model.js';
import { progressBar } from './view-parts.js';
import { COLOR_KEYS } from './course/color.js';
import { celebrate, celebrationSpot } from './celebrate.js';

// Which drawers are open survives redraws and reloads (a list of course ids).
const DRAWERS_KEY = 'home.openDrawers';
const readOpenDrawers = () => {
  try {
    const ids = JSON.parse(localStorage.getItem(DRAWERS_KEY));
    return Array.isArray(ids) ? ids : [];
  } catch { return []; }
};
const saveDrawer = (courseId, open) => {
  const others = readOpenDrawers().filter((id) => id !== courseId);
  try { localStorage.setItem(DRAWERS_KEY, JSON.stringify(open ? [...others, courseId] : others)); } catch { /* private mode */ }
};

// Positions are read before the change redraws the screen; the effect plays after.
const celebrateTap = (button, run, text) => {
  const spot = celebrationSpot(button);
  run();
  celebrate(spot, text);
};

// ---- Course header: opens the course, +1 marks a lecture watched ----

const lecturePlus = (card, onWatch) => (card.lectures.canPlus
  ? h('button', { class: 'card-plus', type: 'button', 'aria-label': card.lectures.plusLabel, onClick: (e) => celebrateTap(e.currentTarget, () => onWatch(card.id)) }, '+1')
  : h('span', { class: 'card-plus-done', 'aria-hidden': 'true' }, '✓'));

const cardHead = (card, actions) => h('div', { class: 'card-head' },
  h('button', { class: 'card-open', type: 'button', 'aria-label': `${card.label} Open course.`, onClick: () => actions.openCourse(card.id) },
    h('span', { class: 'card-title' },
      h('span', { class: 'course-name' }, card.name),
      card.lectures ? h('span', { class: `card-lectures status-${card.lectures.status}` }, card.lectures.text) : null),
    card.lectures ? progressBar(card.lectures.progress) : null,
    card.snoozedUntil ? h('span', { class: 'card-note' }, `Snoozed until ${formatDate(card.snoozedUntil)}`) : null),
  card.lectures ? lecturePlus(card, actions.watch) : null);

// ---- Deadlines ----

const doneButton = (card, deadline, onDone) => h('button', {
  class: 'done-check',
  type: 'button',
  'aria-label': `Mark ${deadline.title} as done`,
  title: 'Mark as done',
  onClick: (e) => celebrateTap(e.currentTarget, () => onDone(card.id, deadline.id), 'Done'),
});

const deadlineRow = (card, deadline, open, actions) => h('li', { class: 'deadline', dataset: { folded: deadline.folded ? '1' : '' }, hidden: deadline.folded && !open },
  h('span', { class: 'deadline-lead' }, deadline.canMarkDone ? doneButton(card, deadline, actions.markDone) : 'Exam'),
  h('button', { class: 'deadline-open', type: 'button', title: 'Edit', onClick: () => actions.editDeadline(card.id, deadline.id) },
    h('span', { class: 'deadline-text' },
      h('span', { class: 'deadline-top' },
        h('span', { class: 'deadline-title' }, deadline.title),
        deadline.hasNotes ? h('span', { class: 'notes-icon', role: 'img', 'aria-label': 'Has notes', title: 'Has notes' }) : null,
        deadline.tag ? h('span', { class: `tag status-${deadline.tag.status}` }, deadline.tag.text) : null),
      h('span', { class: 'deadline-sub' }, deadline.prepText)),
    h('span', { class: 'deadline-when' },
      h('span', { class: 'deadline-days' }, deadline.when),
      h('span', { class: 'deadline-sub' }, formatDate(deadline.date))),
    h('span', { class: 'chevron', 'aria-hidden': 'true' })));

/** Shows or hides the folded rows in place, so the list keeps its date order. */
const drawerButton = (card, list, startsOpen) => {
  const button = h('button', { class: 'drawer', type: 'button' });
  const show = (open) => {
    list.querySelectorAll('[data-folded="1"]').forEach((row) => { row.hidden = !open; });
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Show less' : card.drawerText;
  };
  show(startsOpen);
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    show(open);
    saveDrawer(card.id, open);
  });
  return button;
};

const deadlineList = (card, open, actions) => {
  if (!card.deadlines.length) return [];
  const list = h('ul', { class: 'deadline-list' }, card.deadlines.map((d) => deadlineRow(card, d, open, actions)));
  return [list, card.drawerText ? drawerButton(card, list, open) : null];
};

const courseItem = (card, open, actions) => h('li', {
  class: 'course-card',
  dataset: { courseId: card.id, color: card.color, today: card.hasWorkToday ? '1' : '' },
}, cardHead(card, actions), deadlineList(card, open, actions));

// ---- First run ----

// Decorative: a row of the course colors hints at what the app will look like.
const paletteRow = () => h('div', { class: 'welcome-palette', 'aria-hidden': 'true' },
  COLOR_KEYS.map((key) => h('span', { dataset: { color: key } })));

const welcome = (onAddCourse, onImport) => h('div', { class: 'empty welcome' },
  paletteRow(),
  h('h2', {}, 'Let\'s set up your semester'),
  h('p', { class: 'muted' }, 'Add one course at a time: its lecture days, exams and assignments. The app then works out what to do each day.'),
  h('button', { class: 'btn btn-filled', type: 'button', onClick: onAddCourse }, 'Add your first course'),
  h('div', { class: 'welcome-import' },
    h('p', { class: 'muted' }, 'Moving from another device?'),
    h('button', { class: 'btn-plain', type: 'button', onClick: onImport }, 'Import a backup')));

/**
 * `colors`: Map of course id → color key (see colorsById).
 * `actions`: { watch(courseId), markDone(courseId, id), editDeadline(courseId, id),
 *   openCourse(id), addCourse(), importBackup() }.
 */
export const renderHome = (root, { plan, colors, actions }) => {
  if (plan.courses.length === 0) {
    root.replaceChildren(welcome(actions.addCourse, actions.importBackup));
    return;
  }
  const open = readOpenDrawers();
  const cards = coursesByDeadline(plan.courses).map((c) => courseCard(c, colors.get(c.id), plan.today));
  root.replaceChildren(
    h('ul', { class: 'course-list', 'aria-label': 'Courses' }, cards.map((card) => courseItem(card, open.includes(card.id), actions))),
    h('button', { class: 'add-course', type: 'button', onClick: actions.addCourse }, '+ Add course'),
  );
};
