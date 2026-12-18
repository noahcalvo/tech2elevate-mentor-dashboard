# UX design backlog

Features and decisions that remain open, alongside the status of partly or
recently implemented items. The **Priority** column is blank on purpose: fill
it in when the team prioritizes.

Section numbers (§) refer to the V1 UX standard, and "V2 §" or "V2 decision" to
the earlier Design V2 spec. Both are superseded by the design package in
`Tech2Elevate-UX-V2-Design-Package/` and are no longer in the repository; the
references are kept for traceability. "Needs" lists what has to exist before
the UI can be built honestly: no placeholder data, guessed focus or false
success.

## What is implemented (public platform, Project 1)

For context, the app now has:

- A plain Next.js app with GitHub sign-in, invitation links, per-school admin
  and mentor roles, and program owners. The server authorizes every page and
  API route.
- The design package's look: green accent and neutral tokens, Inter, light and
  dark themes following the operating system, and a left sidebar with
  Workspace (Overview, Curriculum, Students) and Teaching (Teach) groups,
  **People** for admins of the selected school, **Schools** for program owners
  and a user menu with Sign out. Narrow screens use a Menu. A compact
  synthetic-data notice shows full details on demand.
- Overview (`/`): school picker, active-week banner, all active students at the
  school with mentor, this week's work and understanding and Review links,
  lesson brief (including grouped Week 4 topics), and class counts with links.
- Students (`/students`): current-week roster with URL-backed search, school
  (All schools means all of the user's schools), mentor and status filters;
  Review links; and a per-school progress-by-week matrix linking to exact
  reviews. Add student preselects the school.
- Student review (`/students/:id`): one lesson at a time, defaulting to the
  school's active week, with Review / Progress / Record tabs. Review separates
  work built and understanding, with a sticky save bar, discard, conflict load
  latest and Next student. Progress lists all eight lessons and a collapsed,
  readable change history. Record shows details, editing with move confirmation,
  and archive confirmation returning to the roster. An accessible Stay /
  Discard dialog guards unsaved reviews and student edits in app navigation.
- Curriculum (`/curriculum`, `/curriculum/:lessonId`): learning map with a
  school-specific current-week marker and collapsed Mentor guide; lesson guides
  include topics, neutral deliverable markers, understanding checks, review and
  presenter links.
- Teach (`/present`): school and lesson selection without changing the week,
  shared per-lesson PDF deck pool with direct-to-bucket upload, named
  shared-scope removal confirmation, first-slide preview and Preview & present
  in a new tab. Class settings changes the active week and is limited to the
  school's admins.
- Stage (`/present/:deckId`): dark full-window presentation outside the shell,
  with previous, slide count, next, full-screen and exit controls, without
  student or account information.
- People (`/schools/:id/people`): members by role with last sign-in, role
  changes, removal with last-admin protection, and invite links (created once,
  listed while pending, cancellable). Schools (`/schools`): program owners
  create schools and receive the first admin invite link.
- Invite pages, a no-access page, and friendly 404 and error pages; stacks
  appear only in development.

The stored values and existing understanding labels are unchanged.

## Decisions to confirm

| ID  | Item                          | Detail                                                                                                                                                                                                                                                                                                                                                                           | Priority |
| --- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| D1  | Brand accent color            | The design package's green accent (`#146B3B`) is applied through tokens; brand confirmation pending.                                                                                                                                                                                                                                                                             |          |
| D2  | Understanding labels          | The design proposes **Not reviewed / Ready for review / Practice together / Demonstrated** (§5). The app stores `not_yet_assessed / needs_support / developing / confident`. These values don't map one-to-one ("Ready for review" is a workflow state, not a level), so changing them needs a data migration and a separate workflow-state field. The current labels were kept. |          |
| D3  | Deliverable control           | The prototype uses checkboxes. The app has three states (Not yet checked / Present / Not yet complete), which the standard allows ("distinguish not assessed from explicitly not met", §5), so each deliverable and the understanding field use a group of pill-style radio buttons that shows every state. Confirm the preferred control.                                       |          |
| D4  | Approval of suggested prompts | Prompts for lessons 1–6 come from the prototype, and the standard calls them "new proposals" (§9). They need content-owner approval.                                                                                                                                                                                                                                             |          |
| D5  | Native form controls          | Roster filters use native selects, and review fields use native radio buttons styled as pills, all with the app's tokens. Confirm this is acceptable or choose replacements.                                                                                                                                                                                                     |          |
| D6  | Repository UI guidelines      | The V1 standard (§8) suggested copying its agent instruction block into the repository's UI guidelines or agent instructions (for example `AGENTS.md`). Not done without approval.                                                                                                                                                                                               |          |
| D7  | Week 4 brief topics           | Content-owner approval of the grouped brief topics.                                                                                                                                                                                                                                                                                                                              |          |

## Phase 0 — safety before real use (§7)

| ID  | Feature                                                                                                                                                                                                                            | Needs                                                                                                     | Priority |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------- |
| S1  | **Done:** server-side, per-school admin and mentor roles, program owners and invite-only sign-in                                                                                                                                   | Deck permissions remain open to every member (I12)                                                        |          |
| S2  | Decide whether student and mentor assignments are authorization boundaries                                                                                                                                                         | Program and security decision                                                                             |          |
| S3  | Data retention, consent and privacy policy for student records                                                                                                                                                                     | Legal, privacy and program owners                                                                         |          |
| S4  | **Partly done:** designed **unauthorized** state ("explains the missing permission without exposing student data", §6). People without access see a no-access page; People and Schools return not found to users without the role. | Decide whether role-restricted pages should explain the missing permission instead of returning not found |          |

## Phase 1 remainder — restyle and accessibility

| ID  | Feature                                                                                                                                                                                           | Needs                                             | Priority |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------- |
| A1  | Move focus to the page `h1` after client-side navigation (the prototype does this; `PageHeader` already makes `h1` focusable)                                                                     | Small shared route-change hook                    |          |
| A2  | **Done:** keep roster search and filters when returning from a student record (§2)                                                                                                                | URL-backed filters                                |          |
| A3  | WCAG 2.2 AA verification: manual keyboard and screen-reader pass, 200% zoom, contrast against the real theme, including dark mode (§5)                                                            | Manual QA time                                    |          |
| A4  | Automated accessibility checks in tests or CI (for example jest-axe or axe with Playwright)                                                                                                       | Add a dev dependency                              |          |
| A5  | Check responsive behavior on real devices (§3); browser tests capture 390px and 320px screenshots only                                                                                            | Browser and device QA                             |          |
| A6  | Suggested understanding prompts for lessons 7 and 8                                                                                                                                               | Curriculum content author                         |          |
| A7  | Confirm the synthetic-data notice wording with program owners. It still says mentor-specific access controls have not been added, which is no longer true now that per-school roles are enforced. | Program owner                                     |          |
| A8  | **Done:** guard in-app navigation for unsaved **student detail** edits.                                                                                                                           | Stay / Discard dialog                             |          |
| A9  | **Done:** empty roster copy follows V2: `No students yet` or `No students at <School> yet`.                                                                                                       | V2 §05 settles the wording                        |          |
| A10 | Browser Back/Forward does not protect unsaved reviews (V2 decision 21).                                                                                                                           | Navigation protection decision and implementation |          |
| A11 | V2 §12 human usability test                                                                                                                                                                       | Recruit participants and run the test             |          |

## Phase 2 — mentor workflow (§7)

| ID  | Feature                                                                                                          | Needs                                                                                                        | Priority |
| --- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------- |
| M1  | **Done:** This week and the lesson-list current indicator use the school's stored week.                          |                                                                                                              |          |
| M2  | This week **Student check-ins** list with a suggested next step per student, "not a ranking"                     | Roster-level review summary API (see M5) and next steps (M3)                                                 |          |
| M3  | **Next step** field on a review ("specific, supportive next action")                                             | Schema, API validation, audit                                                                                |          |
| M4  | Optional **review note / evidence** on a review                                                                  | Schema, API, audit; privacy review of free text about minors                                                 |          |
| M5  | **Partly done:** roster status column, filter and counts. **Still open:** Ready for review.                      | Separate workflow state; D2, M9                                                                              |          |
| M6  | **Attendance** (Not recorded / Present / Absent) scoped to a scheduled session, kept separate from understanding | Sessions data model (see I1)                                                                                 |          |
| M7  | Review history over time per student and lesson (today: one current review per lesson, plus the audit log)       | Data model decision                                                                                          |          |
| M8  | Mentor as a structured user instead of free-text name (mentor filter is name-based today)                        | Identity and assignment model; S2                                                                            |          |
| M9  | "Ready for review" as a separate workflow state                                                                  | D2                                                                                                           |          |
| M10 | **Restore an archived student** ("make recovery possible", §5). Archiving is confirmed, but there is no restore. | Restore API, audit event, permission decision                                                                |          |
| M11 | **My students**                                                                                                  | Verified mentor identity and assignment model; M8                                                            |          |
| M12 | Full-field audit view for authorized staff                                                                       | Staff role decision; change history shows a readable summary while full audit records remain in the database |          |

## Phase 3 — instructor tools and later (§2, §7)

| ID  | Feature                                                                                                                                                                                                           | Needs                                                                   | Priority |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------- |
| I1  | **Partly done:** schools, each school's current week and presentation. **Still open:** **Sessions** section, session rosters, attendance and participation.                                                       | Sessions model; add to navigation only when usable                      |          |
| I2  | Mentor absence and coverage planning                                                                                                                                                                              | I1                                                                      |          |
| I3  | **Partly done:** a shared PDF deck pool per lesson and an in-app presenter mode. **Still open:** any member of any school can add, remove and present decks today                                                 | Instructor-only permissions (I12)                                       |          |
| I4  | Optional session timer (validate the 10-minute teach / 45-minute practice idea first)                                                                                                                             | I1; validation with instructors                                         |          |
| I5  | Curriculum editor: edit goals and deliverables, review, publish (editor archetype)                                                                                                                                | Rules in `docs/public-internal-boundary.md`; stable IDs and migration   |          |
| I6  | Branch lessons: difficulty, prerequisites, achievements, "no pressure" framing                                                                                                                                    | I5                                                                      |          |
| I7  | Participation recognition (stars): private, no leaderboards; first check whether it helps equitable participation                                                                                                 | Program decision                                                        |          |
| I8  | **Publication reviews** section for student sites against privacy and content criteria                                                                                                                            | Separate authorization, moderation policy, banned-content criteria list |          |
| I9  | Structured per-lesson **learning goals** and **resources**, and future branches on lesson detail (§5 `LessonDetail`). Today the lesson detail shows the lesson description, deliverables, prompt and source link. | Curriculum data model; I5, I6                                           |          |
| I10 | **Class calendar**: editable class dates that drive each school's current week (see the design spec's "Future: class calendar")                                                                                   | Calendar data model; replaces the manually set week                     |          |
| I11 | **Done:** `students.school_id` has no default in the clean baseline schema                                                                                                                                        |                                                                         |          |
| I12 | **Deck permissions**: limit who can add, remove and present decks                                                                                                                                                 | Role decision                                                           |          |

## Project 2 — deferred from the public platform migration

Features from the design package that Project 1 deliberately left out.

| ID  | Feature                                                                                                | Related | Priority |
| --- | ------------------------------------------------------------------------------------------------------ | ------- | -------- |
| N1  | Pairings page, and linking mentors to user accounts (the mentor is still a typed name on each student) | M8, M11 |          |
| N2  | Editable weekly plans and curriculum; add and reorder weeks                                            | I5, I9  |          |
| N3  | Understanding observation history per topic, with focus topics stored as data                          | M7      |          |
| N4  | Presenter timer, speaker notes and a separate audience window                                          | I4      |          |
| N5  | Overview week-card browsing, donut chart and other new layouts that need features behind them          |         |          |
| N6  | Attendance; the earlier draft plan is on hold and its UI must be rebuilt with the current components   | M6, I1  |          |
| N7  | Multiple companies, peer approval of new schools, and renaming, archiving or deleting schools          |         |          |
| N8  | Student accounts                                                                                       | P1–P4   |          |
| N9  | Vercel preview deployments (a GitHub OAuth app allows only one callback URL)                           |         |          |

## Public (student-facing) experience — outside the internal navigation

Listed for traceability; these belong to a student-facing experience, not the
mentor workspace.

| ID  | Feature                                                                         | Priority |
| --- | ------------------------------------------------------------------------------- | -------- |
| P1  | Student onboarding (VS Code setup, GitHub account, template repo, git commands) |          |
| P2  | Skill tree and branch lesson browsing                                           |          |
| P3  | Achievement and tag display                                                     |          |
| P4  | Student project gallery (after I8 and privacy approval)                         |          |
