# Public and internal application boundary (superseded)

The earlier plan split tech2elevate into an internet-facing public service and
a privately reachable internal mentor dashboard. That split is superseded: the
mentor workspace is now one public application with GitHub sign-in,
invitation-only access and per-school roles (see `README.md`). The published
curriculum contract in `contracts/published-curriculum/` remains a draft input
for Project 2.

The data rules below still apply when the curriculum becomes editable
(Project 2). Today the curriculum is fixed in
`src/features/curriculum/lessons.ts`. A lesson review is keyed by student and
lesson ID, with deliverable IDs stored within the review, and completion is
calculated from required deliverables.

## Rules for editable curriculum

- **Stable identifiers.** Lesson and deliverable identifiers must remain stable
  so recorded progress is not silently lost or attached to the wrong item.
  Preserve an identifier for the same deliverable when its wording changes;
  assign a new identifier to a new deliverable and do not reuse retired
  identifiers for different work.
- **Completion is kept.** A student who has completed a lesson keeps that
  completion when its required deliverables change: completion is based on the
  checklist they completed, not automatically recalculated against later
  requirements. Retain enough historical checklist and review information, using
  versions or an equivalent mechanism, to preserve and explain that result. The
  current schema has no stored completion marker.
- **Baseline first.** The migration must preserve completion under the original
  fixed checklist for existing reviews. Before enabling editing, capture and
  verify the baseline checklist from a named repository revision so migration
  does not depend on later content changes.
- **Incomplete reviews follow the new checklist.** When a checklist changes, an
  incomplete review uses the newly published checklist: retain recorded states
  for matching items by stable ID and mark newly added items `not_yet_checked`.
  Retain historical review and audit information rather than silently discarding
  removed items.
- **Corrections.** A mentor can explicitly correct a completed review; how that
  correction interacts with its original and current checklists remains to be
  designed without losing history.
- **Stale saves.** Reject a stale save that conflicts with a newly published
  checklist and ask the mentor to reload; do not silently overwrite the review.
- **Published content.** Drafts stay private while a published version remains
  visible. Publication exposes only approved public fields, never slide decks or
  student-specific notes. Treat authored lesson content and links as untrusted:
  escape text, sanitize any rich content and validate links before display.

Verify migration, retained completion, corrections and concurrent
publish/review behavior with synthetic records before release.
