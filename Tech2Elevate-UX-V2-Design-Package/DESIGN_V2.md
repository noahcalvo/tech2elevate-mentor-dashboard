# Tech2Elevate — UX V2

## Purpose

Refresh the existing application, not rebuild it. Use the supplied desktop screenshots as visual targets and the behavioral requirements below as the source of truth. Keep existing routes, backend integrations, data, authentication, permissions, and supported features unless an explicitly identified requirement needs a change. Audit the repository first. Do not assume a particular framework, data model, or component library.

## Visual direction

Desktop-first, calm, Robinhood-inspired clarity: strong typography, deliberate whitespace, large numbers, restrained green, neutral surfaces, a persistent left navigation and contextual actions. The mockups use a 1440px desktop canvas; full-page images may extend below a 1000px viewport. Adapt to actual viewport sizes; do not hardcode screenshot dimensions. Use existing branding if available; the mockup wordmark and arrow mark are placeholders. Light theme is the reference; maintain any existing dark-theme support. Presenter view intentionally uses a dark shell.

| Token | Reference value |
|---|---|
| Page background | `#F7F8F6` |
| Panel / sidebar | `#FFFFFF` |
| Primary text | `#171B18` |
| Secondary text | `#666E68` |
| Border | `#E2E7E1` |
| Primary action | `#146B3B` |
| Completion green | `#24934B` |
| Active navigation / teaching context | `#EAF5E8` |
| Remaining completion | `#E4E8E2` |
| Presenter background | `#101512` |
| Typeface | Inter or existing equivalent |
| Main heading | 39px, semibold, tight tracking |
| Section heading | 19–21px, semibold |
| Body / controls | 13–14px, labels 11–12px |
| Panel radius | 12–13px |
| Control radius | 7–9px |
| Desktop sidebar | approx. 224px |
| Main content padding | approx. 36px |
| Panel gap | 16–20px |

Use accessible color contrast, visible keyboard focus, descriptive labels, semantic tables and controls, and textual equivalents for charts. Avoid excessive shadows, colored understanding statuses, celebratory animations, ranking, and unnecessary decorations. The green palette is for actions, active context, and completion records—not ability or student worth. Pairing/lesson labels must not depend on color alone.

## Product invariants

- A teaching week represents a lesson/session, not a calendar deadline. Friday is the normal visit; no homework or between-session completion expectations.
- One cohort has an explicitly active teaching week. It remains active until an authorized person deliberately changes it. A session may span multiple Fridays, be postponed, or be skipped. Moving to another week does not mark the prior week complete.
- Selected week is a browsing context and must never change the active week. Default to the active week on entry; preserve selection when navigating within the selected weekly workspace. Keep the active week visible when viewing another week. Provide a return-to-active action.
- Deliverable completion and understanding are independent. Each completion record concerns a student and a specific deliverable. Previously taught deliverables remain editable; do not introduce overdue or failure states.
- Understanding is a current observation about a student and a topic area (normally the lesson-level topic, not every focus bullet). Mentors choose from exactly three labels: **Needs support**, **Developing**, **Confident**. **Not yet assessed** is not a choice: it is the empty state, shown only when nothing is recorded. Mentors can clear a choice, which returns it to that empty state. This is an owner decision (2026-12-22) and overrides any screen or prompt in this package that shows four options. All labels, including the empty state, use identical neutral visual treatment. No numeric conversion, score, grade, ranking, or implied student value. Not yet assessed is the absence of an observation, not an inference of ability.
- New observations can update the understanding of previously taught material while the current lesson is different. Preserve observation history and timestamps where available. Latest observation per topic is the displayed understanding. No requirement to revisit all topics each week. Do not silently overwrite history or convert old observations to new values without an explicit migration plan.
- Mentoring is the priority. Presentation goals are configurable and advisory; an elapsed timer and goal are instructor-only. No automatic termination at the goal.

## Screen map and implementation behavior

| PNG in `screens/` | Required behavior |
|---|---|
| `01-overview.png` | Default active-week overview. Donut = completed records / total assigned deliverable records for selected week, with counts and an accessible text equivalent. Understanding count = distinct students with an observation for the selected lesson area; it is not a proficiency score. |
| `01b-overview-previous.png` | Historical week selected, active CSS banner remains unchanged. All contextual links and metrics refer to selected HTML week; return-to-active is explicit. |
| `01c-overview-upcoming.png` | Upcoming selected, active week unchanged. If no practice records exist, show a not-yet-taught state rather than a 0% performance impression. Show available plan/deck information and authorized activation action. |
| `02-curriculum.png` | List weeks and teaching context; support adding/editing/reordering as allowed. Session date is informational. Previously taught vs active vs upcoming are teaching states, not completion states. |
| `02b-activate-week.png` | Confirm activation, name both affected weeks, preserve records, cancel safely. Only authorized users may activate. |
| `03-weekly-plan.png` | HTML example: lesson title, multiple short focus topics, expandable details, editable deliverables. |
| `03b-css-plan.png` | CSS plan in the active session, same plan layout. Tabs keep the same week across Plan / Progress / Deck. |
| `03c-edit-plan.png` | Edit title, add/edit/reorder/remove focus topics and deliverables; clearly save or cancel. Do not silently delete deliverables that have completion records; confirm destructive changes or archive as appropriate. |
| `04-weekly-progress.png` | Desktop-first student-by-deliverable matrix; toggles and understanding selectors inline, mentor/student filters, clear save state. Keyboard usable; sticky name/headers when wide or scrolling. Default to current lesson understanding. Link to profile for earlier topics. |
| `05-weekly-deck.png` | Selected week's current deck, preview, upload, previous versions, and presentation setup. Keep supported file types and existing storage behavior. |
| `06-students.png` | Searchable cohort roster with mentor, selected/current-week deliverable counts, current lesson understanding and profile access. Avoid sorting by understanding as a leaderboard. |
| `07-student-profile.png` | Current observations for each topic, date of latest observation, longitudinal history, earlier deliverable access, mentor relationship. Update a previous topic without changing active week. |
| `08-pairings.png` | Group by mentor, show unassigned section, assign/reassign via accessible controls. Preserve historical pairings if supported; don't accidentally discard student progress. |
| `09-teach.png` | Deck library indexed by week; active session prominently displayed. Upload/replace, review readiness, configure timing, present. |
| `09b-upload-deck.png` | Choose week, select/drop file, show validation/progress/error state and confirm. Actual accepted formats follow existing backend capabilities. |
| `10-presenter.png` | Private instructor view: current slide, next slide, notes when supported, persistent elapsed/goal timer overlay or side panel, previous/next, pause/reset, end and audience-window controls. |
| `11-audience.png` | Presentation-only view; no private notes, timer, student details or controls. |

### Understanding selector

Offer the same three labels (Needs support, Developing, Confident) in the same neutral visual style everywhere. Show Not yet assessed only when nothing is recorded, never as an option, and give mentors a keyboard-accessible way to clear a choice. In weekly progress, changing the selector records the latest observation against the selected lesson area. Student profiles expose prior topic areas and allow a new observation, with optional notes if the app supports them. An upcoming topic can show Not yet assessed with an Upcoming context label, but does not count against any metric. The label describes observation state, not missing work.

### Focus topics

HTML reference text (headings are deliberately brief; detail can expand):

1. HTML fundamentals & page structure — What HTML is and how it defines a page.
2. Creating an HTML document — Create a basic HTML file.
3. Essential HTML elements — `<!DOCTYPE html>`, `<html>`, `<head>`, `<body>`, `<div>`, `<h2>`, `<p>`, `<img>`, `<button>`.
4. Classes & IDs — How `class` and `id` help with styling and scripting.
5. Element nesting & organization — Nest elements correctly and keep markup readable.

### Presenter timing

Example settings: 60-minute session, 15-minute presentation goal, 45 minutes planned for mentoring. These are mock data, not program policy. Encourage a majority of the session for mentorship. Timer begins on presentation start, is independent of slide changes, and supports pause/resume and deliberate reset. Elapsed time continues past goal; show a gentle transition reminder, not a forced stop. Preserve the timer when entering instructor fullscreen, e.g. a small floating elapsed/goal overlay. The audience window must never display the timer or private information. Ensure presentation controls and audience synchronization work with the app's actual rendering approach; speaker notes and PowerPoint support depend on existing capabilities.

## Implementation and verification

1. Inventory existing pages, routes, UI primitives, data flows, deck rendering, and permission boundaries. Map each reference screen to an existing route or component. Prefer reusing the existing stack and design system.
2. Implement shared visual tokens, desktop shell, buttons, inputs, tables, tabs, cards, dialogs, accessible focus, and responsive layout. Avoid unrelated refactors.
3. Implement Overview and weekly workspace first; then Students, Pairings, Teach and presenter. Reuse selected-week context and data instead of duplicating state.
4. Keep API contracts and storage unchanged where possible; identify necessary backend changes separately (e.g. active week, topic arrays, append-only observation history, timing settings) before implementing. Do not create fake persisted functionality.
5. Test desktop at 1440px and narrower widths; test keyboard navigation, long names/topics, zero deliverables, no assigned mentor, no active week, upcoming week, loading, errors, failed saves, concurrent edits, missing decks, upload failure and presentation navigation. Do not assume 8 students or 4 weeks in production.
6. Run existing tests and add targeted tests covering selection vs activation, prior-week understanding updates, completion toggles, neutral understanding labels, and presenter/audience separation. Verify a Friday session end to end, including refreshing after saved edits. Use real application data and authorized test accounts only.
7. Report any functionality that cannot be supported without backend changes; do not hide gaps behind static demo controls.

## Scope of these references

All names, counts, dates, deck contents, and session durations in the package are illustrative sample data. The screenshots are the visual target; HTML files are static renderable references, not production code or a complete clickable prototype. Links are illustrative, and the historical/upcoming views do not contain complete separate route sets. Controls do not persist changes, actually upload files, or run a real timer. The source application's actual data, permissions, and behavior take precedence over mock data. Desktop light mode is the only general-app theme pictured; do not remove an existing dark mode. The presentation shell is intentionally dark. The package was created without access to the existing repository.
