# Course-first model

The app is organised around **courses** and whether the user is on track in
each one. Exams and assignments are milestones inside a course, not top-level
items.

## Entities (storage v5, key `study-courses:v5`)

```
Course
├── name                      unique, case-insensitive; required for everything
├── schedule | null           weekly lectures (null = course with no lectures)
│   ├── weekdays, startDate, endDate, hoursPerLecture
│   ├── breaks[{from,to}]     ranges with no lectures
│   ├── addedDates[]          one-off extra lectures
│   └── removedDates[]        one-off cancelled lectures (must be a regular lecture day)
├── watched                   lectures watched, oldest first
└── milestones[]
    ├── kind                  exam | assignment
    ├── title, date
    ├── prep | null           optional extra work in hours: {unit: 'hours', total, done, hoursPerUnit: 1}
    │                         (older prep in chapters/days is converted to hours on load)
    ├── done?                 true on an assignment marked done (exams never carry it)
    └── notes?                plain text, ≤ 5000 chars (e.g. lecturer's instructions); left off when blank
```

A done assignment is no longer a deadline or work left: it leaves the home screen,
the next milestone and today's tasks, its leftover prep stops counting toward
status, and the course view shows it crossed out. Editing it in the sheet
keeps the mark; turning it into an exam drops it.

Lecture dates = regular weekdays − breaks − `removedDates` + `addedDates`.
"Cancel this lecture" / "Add lecture on…" go through `withLectureRemoved` /
`withLectureAdded`, which undo each other instead of piling up exceptions.

No semester grouping and no archiving for now.

## On track

- **Lectures (always):** behind = released − watched. Each unwatched lecture is
  due by the next **exam** after it (assignments do not gate lectures), or by
  semester end.
- **Prep (only when relevant):** a milestone with prep gets a computed
  "start by" date (today + spare days, from weekly hours and all competing
  work across courses). Its window opens `PREP_LEAD_DAYS` (3) days before
  that, or as soon as the user logs any prep, or once the milestone has
  passed. Before the window, prep is shown as info only (`nextPrep`:
  "Midterm prep starts Dec 10"); inside it, prep counts toward status.
- **Course status shows both signals once both are relevant** — not just the
  worse one. Lectures must be watched before exam prep, so when the user is
  behind on lectures inside a prep window the status says both are needed,
  e.g. "3 lectures behind · Midterm prep behind 2h".

## Today

`planCourses(state, today).today` fills about one day of study hours
(weekly hours ÷ 7) from released, unwatched lectures and in-window prep,
earliest due first; on a tie lectures come before prep. Consecutive
lectures with the same due date form one task. The home screen shows tasks on
the course cards: "3h today" on a deadline, "3 to watch · 2 today" for lectures.

## Screens

1. **Home = Courses**: one card per course, nearest deadline first, with lecture
   progress and +1 on top and its deadlines below (tap to edit, tick to finish).
   With 3 or more deadlines the later ones fold into a drawer, but one that is
   behind or has work today always shows. The "+ Deadline" button at the bottom
   asks for the course; "+ Add course" follows the last card.
2. **Course detail**: status, semester timeline (lectures + milestones + now),
   watched stepper, cancel/add lecture, milestones, edit schedule.
3. **Milestone sheet**: kind, title, date, optional "Extra prep before this", notes.
   A milestone with notes shows a page icon and the notes' first line in the course
   view, and the icon next to its title on the home screen.

## Migration from v1–v4

`src/course/migrate-v4.js` groups old tracks and deadlines by course name:
tracks → course schedules, deadlines → milestones (linked to a track or
has exam prep → exam; anything else → assignment), unit parts → prep (mixed units merge into
hours), deadlines with no course → "Unsorted". The old key
`study-deadlines:v1` is never overwritten.

## Build phases

1. ✅ Model, schedule exceptions, storage v5, migration (`src/course/`)
2. ✅ Planner: per-course status (both signals), prep window, Today tasks (`planner.js`)
3. ✅ Today + course list screens; wire store into app, add modules to `APP_SHELL`; wizard outputs a course (unique names, optional prep)
4. ✅ Course detail timeline, milestone sheet, cancel/add lecture, course edit sheet (rename, schedule, delete); Undo toast moves into the open sheet so it stays tappable
5. ✅ Removed old deadline/track modules, item dialog, dead styles and their tests (break/extra-lecture tests ported to the course API); toast moved to `src/toast.js`. The offline cache name is content-hashed by the build, so no manual bump is needed.
