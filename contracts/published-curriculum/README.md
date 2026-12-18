# Published curriculum contract (draft v1)

This contract describes one read-only response containing only curriculum approved for public display. It is a draft for the public and internal application teams to review; it does not implement an endpoint, publication, service authentication, or a frontend.

> **Status:** the separate public and internal applications described here are superseded: the mentor workspace itself is now a public app (see [`docs/public-internal-boundary.md`](../../docs/public-internal-boundary.md)). This draft is kept as input for published curriculum in Project 2.

`published-curriculum.schema.json` uses JSON Schema draft 2020-12. `examples/empty.json` and `examples/catalog.json` are synthetic examples, not curriculum approved for publication. The two applications can use the schema and examples independently; no student or mentor-only data belongs in this response.

## Content boundaries and data flow

Milestone 1 publishes curriculum to anyone. Milestone 2 adds GitHub sign-in so an invited student can see their own progress. Student data moves only through a separate student interface; this contract covers only the published catalog, which never contains student data.

```mermaid
flowchart TB
  accTitle: Curriculum and student progress content boundaries and data flow
  accDescr: In milestone 1, mentors edit lessons in the privately reachable internal application, and a read-only provider sends only the public fields of published versions to the internet-facing public service, which serves visitors. In milestone 2, a mentor creates a student record and invitation and sends the invite link through an appropriate channel. The student signs in with GitHub and redeems the invite, which links the GitHub account to the student record. The student then sees only their own progress through a separate student interface.

  Mentor(["Authorized mentor"])

  subgraph Internal["Internal application (privately reachable)"]
    Dashboard["Mentor dashboard"]
    subgraph Store["Internal data store"]
      Drafts[("Drafts")]
      PrivateRecords[("Private records<br/>internal notes,<br/>audit history")]
      Published[("Published versions")]
      StudentRecords[("Student records<br/>invites, reviews,<br/>progress, goals")]
    end
    Provider["Curriculum provider"]
    StudentInterface["Student interface"]
  end

  subgraph Internet["Internet-facing"]
    PublicService["Public service"]
    Visitor(["Visitor's browser"])
    Student(["Student's browser"])
  end

  GitHub["GitHub"]

  Mentor -->|"manage lessons<br/>and student progress"| Dashboard
  Dashboard --> Drafts
  Dashboard --> PrivateRecords
  Dashboard -.->|"1. create student<br/>record and invite"| StudentRecords
  Drafts -->|"publish after<br/>content-owner approval"| Published
  Published -->|"read-only access"| Provider
  Provider ==>|"published catalog v1<br/>public fields only"| PublicService
  PublicService -->|"sanitized curriculum"| Visitor

  Mentor -.->|"1. invite link via<br/>appropriate channel"| Student
  StudentRecords <-.-> StudentInterface
  StudentInterface <-.->|"3. link GitHub account<br/>to student record<br/>4. own progress only"| PublicService
  PublicService <-.->|"2. sign in with GitHub<br/>3. redeem invite<br/>4. view own progress"| Student
  PublicService <-.->|"2. verify identity"| GitHub

  classDef milestone2 stroke-dasharray: 6 4
  class StudentInterface,Student,GitHub milestone2
```

Arrows show the direction content flows. Dotted lines and dashed outlines show milestone 2; numbers give the order of its steps.

### Milestone 1: published curriculum

- **Stays internal:** drafts, internal lesson notes, mentor-only material, audit history, and all student records. The curriculum provider can read only published versions.
- **Crosses the boundary:** only the published catalog defined by this contract, containing allowlisted public fields and sent through an authenticated, read-only interface. The public service has no database or mentor API access.
- **Reaches visitors:** published curriculum from the public service, with Markdown sanitized and links validated before display. Browsers never contact the internal application, and no credentials are sent to them.
- **Publishing:** content owners approve content outside the app. Mentors can remove content from public display, and the last published version stays visible while a newer edit is a draft.

### Milestone 2: student sign-in and progress

1. A mentor creates a student record and an unpredictable, single-use, expiring, revocable invitation, then sends the invite link through an appropriate channel.
2. The student signs in with GitHub, and the public service verifies the account through the server-side flow.
3. Redeeming the invite links the stable GitHub account ID to the student's opaque internal ID. Signing in without a valid invite grants no access to student records.
4. For each request, the public service identifies the student from its verified session, never from a browser-supplied ID or username. The student interface returns only that student's lesson completion statuses, earned achievements, and own goal. It cannot list students and never returns names, attendance, mentor notes, or assessments.

Students can also save an optional goal that only they and authorized mentors can see. Milestone 2 must not use real student data until security, legal, privacy, and program owners approve; see [`docs/public-internal-boundary.md`](../../docs/public-internal-boundary.md). Hosting, network paths, service authentication, and endpoint paths remain to be confirmed, so the diagram shows required boundaries rather than a deployment design.

## Catalog shape

- `schemaVersion` is the integer `1`. A consumer must not silently treat an unsupported version as v1. The schema rejects fields not explicitly listed for v1; even an added field is incompatible. When introducing an incompatible version, continue serving v1 while existing consumers migrate; agree on version routing and retirement before integration.
- `mainLessons` is an ordered array. Its zero-based array order is the mentor-controlled order of the main lessons; it may be empty.
- Every main lesson and side-lesson contains an ordered `sideLessons` array. The array may be empty; its order is the mentor-controlled sibling order. A nested side-lesson belongs to exactly one parent, the lesson containing it, and can itself contain side-lessons. There is no separate root-level side-lesson collection, parent ID, or order field.
- A lesson has a stable `id`, `kind` (`main` or `side`), `title`, `summary`, `learningGoals`, `bodyMarkdown`, `deliverables`, and `sideLessons`. `publicNotesMarkdown`, `sourceUrl`, and the display text `difficulty` are optional; no difficulty categories are prescribed. Goals may be empty. Every main and side-lesson must have at least one required deliverable for a mentor to check; additional optional deliverables are allowed. A deliverable has a stable `id`, a public `description`, and a boolean `required` flag.

IDs are opaque, stable identifiers, not array positions or names. A changed description of the same deliverable retains its ID; a new deliverable gets a new ID and a retired ID must not be reused for different work. The public deliverables are the complete checklist for the published lesson version, including optional items, with the same IDs, descriptions, and required flags used for mentor review. Do not silently hide checklist items; the checklist and its descriptions must be suitable and approved for public release before publishing. Private lesson notes, student-specific review notes, and other mentor-only material are not public. `publicNotesMarkdown` contains only notes intended and approved for public display, separate from the written lesson body.

## Rules beyond JSON Schema

JSON Schema checks the response's nested shape, required fields, known fields, lesson kinds, and the types and ranges of individual values. It **does not** enforce these cross-record and underlying-data rules. The internal provider must validate them before publishing a catalog, and integration tests must exercise the real provider:

1. Lesson IDs and deliverable IDs are each unique across the entire tree. A side-lesson must not appear under multiple parents, even if its ID is duplicated in separate branches.
2. Before constructing the response, validate that the underlying published relationships have valid parents, exactly one parent per side-lesson, no cycles, and a path to a main lesson. Do not silently drop orphaned or cyclic records while assembling the tree.
3. Emit one consistent, correctly ordered tree; array position is authoritative for ordering at every level.

Removing a published lesson must leave a valid catalog: affected relationships need to be removed or changed, and a side-lesson with no remaining path to a main lesson cannot stay published. The provider needs to expose a consistent catalog rather than a partially updated graph. Stable IDs across successive publications require historical checks too; uniqueness in a single catalog alone does not establish stability.

### Provider and consumer acceptance cases

When the provider and consumer exist, exercise their actual implementations with synthetic content, not just this structural schema:

- Reject duplicate lesson or deliverable IDs and invalid underlying relationships, including missing parents, multiple parents, self-links, cycles, and orphaned lessons; do not silently omit invalid records from the catalog. Accept valid nested side-lessons.
- Verify main lessons and side-lessons render in their respective array order. Verify removing or reparenting a lesson produces a consistent tree without silently dropping published lessons.
- Publish an edit, keep the previous version visible while a newer edit is a draft, and verify no unpublished or private fields or records are returned. Verify unchanged lesson and deliverable IDs remain stable across versions and retired IDs are not reused.
- Verify every published checklist matches the checklist for that lesson's published version, including IDs, descriptions, and required flags, and contains at least one required item. Verify public notes appear only when published and internal lesson and student review notes never appear.
- Verify empty catalogs, unsupported schema versions, malformed responses, and provider failures are handled without silently substituting fixture data. Exercise safe Markdown and link rendering separately.

These are acceptance cases for future implementations, not claims that a provider or consumer is already tested.

The structural schema cannot identify personal or confidential information embedded in allowed text fields, confirm that content was approved, enforce authentication, or prevent a compromised service from returning data outside the contract. The provider must construct a public-field allowlist and enforce the publication and access boundary; content owners must review the material before publishing.

`bodyMarkdown` and `publicNotesMarkdown` are untrusted content. Consumers must sanitize rendered HTML and validate links. `sourceUrl` is structurally limited to an `http` or `https` prefix; consumers must still parse and validate URLs and apply their link policy. Validating against this schema is not HTML sanitization.

The initial catalog read is intended to be uncached. Hosting, service identity, network configuration, and the endpoint path remain to be confirmed; do not put credentials in the browser or connect the public app directly to the internal database.

## Verify the contract

From the repository root, using the Node version in `.nvmrc`:

```bash
pnpm --dir contracts/published-curriculum install --frozen-lockfile
pnpm --dir contracts/published-curriculum test
```

The tests use Ajv against the actual JSON Schema. They validate the nested public shape, supported version, required deliverable, public notes, nested-field allowlisting, and the examples. They do not claim to verify checklist parity, the cross-record rules above, or a running provider.

This standalone suite is not yet part of the repository's GitHub Actions workflow.
