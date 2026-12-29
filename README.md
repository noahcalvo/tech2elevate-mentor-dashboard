# tech2elevate mentor workspace

tech2elevate is a volunteer program that teaches high school students to build
websites. This app is the mentors' workspace: it tracks each student's weekly
lesson reviews, shows the curriculum, and presents lesson slide decks in class.
See `proposal.md` for the broader idea.

**Use synthetic data only.** Real student information must not be entered until
the program and schools approve its use, retention and consent.

## What it does

- **Overview** (`/`): the selected school's active lesson, every active student
  with their mentor, this week's work and understanding, a lesson brief and
  class counts.
- **Students** (`/students`): a filterable current-week roster (filters stay in
  the URL) and a progress-by-week matrix. Student reviews (`/students/:id`)
  show one lesson at a time with Review, Progress and Record tabs. A review
  records work, understanding and an optional Next step: one line of up to 280
  characters describing the work, not the person. The tabs include save,
  discard, conflict recovery, next student, change history, editing, moving and
  archiving. Unsaved changes are guarded during in-app navigation.
  **Archived students** lists a school's archived students, and any member of
  that school can restore one with their reviews and history intact.
- **Curriculum** (`/curriculum`): the learning map, current-week marker,
  mentor guide and lesson guides.
- **Teach** (`/present`): browse lessons, manage the shared PDF decks for each
  lesson, preview the first slide and open the full-window stage in a new tab.
  The stage shows no student or account information. **Class settings** changes
  a school's active week.
- **People** (`/schools/:id/people`): a school's admins and mentors, pending
  invite links, role changes and removal.
- **Schools** (`/schools`): program owners create schools and see admin and
  student counts, never student names.

Light and dark themes follow the operating system. Missing pages and errors
have friendly messages; error stacks appear only in development.

## Access

- **Sign-in** uses GitHub. Having a GitHub account grants nothing: people join
  only through an invite link.
- **Roles are per school.** A person can be an admin at one school and a mentor
  at another.
  - **Mentors** see and edit their schools' students, record reviews, and
    upload and present decks. They can remove only decks they uploaded.
  - **Admins** also invite people to their school, change roles, remove people
    and change the school's active week. A school that has an admin can never
    lose its last one.
- **Program owners** are listed by numeric GitHub ID in
  `PROGRAM_OWNER_GITHUB_IDS`. They create schools, manage any school's people,
  and see student data only at schools where they also hold a role.
- **Invite links** are single use, expire after 7 days and can be cancelled. The
  database stores only a hash of each token, so a link is shown once, when it
  is created. Send links privately: whoever opens one first and signs in joins.
- **Enforcement** happens on the server for every page and API route. Removing
  someone's last membership ends their access on their next request. Another
  school's student records return "not found". People and Schools show anyone
  without the role the same no-permission message, whether or not the school
  exists.
- **Audit:** changes to students, reviews, people and invites, new schools,
  active-week changes, and added or removed decks record the signed-in actor in
  an append-only audit table. The app's database login cannot update, delete or
  truncate audit events, or change the schema. The audit table records only
  that a Next step changed, never its text, so the text exists only on the
  review.

## Local setup

You need the Node version in `.nvmrc`, the pnpm version in `package.json`
(`corepack enable` provides it) and Docker, or another local PostgreSQL 18.

1. Install dependencies:

   ```bash
   pnpm install --frozen-lockfile
   ```

2. Create a development GitHub OAuth app (GitHub → **Settings** → **Developer
   settings** → **OAuth Apps** → **New OAuth App**):
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/api/auth/callback/github`

   Use a different app from production, so a leaked development secret can't
   be used against production.

3. Copy `.env.example` to `.env`. Fill in `AUTH_SECRET`
   (`openssl rand -base64 32`), the OAuth app's client ID and secret, and your
   numeric GitHub ID in `SEED_GITHUB_ID` (and in `PROGRAM_OWNER_GITHUB_IDS` if
   you want the Schools page). Find the ID at
   `https://api.github.com/users/<your-username>`. Never commit `.env`.

4. Start a database, apply the migrations and add synthetic data:

   ```bash
   docker run --rm -d --name t2e-db -p 5432:5432 \
     -e POSTGRES_PASSWORD=dev-password postgres:18.7
   for file in migrations/*.sql; do
     docker exec -i t2e-db psql -U postgres -v ON_ERROR_STOP=1 -1 < "$file"
   done
   node --env-file=.env scripts/seed-dev.mjs
   ```

   The seed creates two synthetic schools with eight students and makes
   `SEED_GITHUB_ID` an admin of both. It refuses to run if schools already
   exist. `pnpm migrate` is for hosted databases only: it requires verified TLS.

5. Start the app with `pnpm dev` and open `http://localhost:3000`.
   `DECK_STORAGE=local` keeps uploaded decks in `.local-decks/`, which is
   refused in production.

## Checks

```bash
pnpm test:all     # unit, storage (in-memory PostgreSQL) and migration tests
pnpm lint
pnpm typecheck
pnpm build
pnpm e2e          # browser tests against the build from `pnpm build`
```

- `pnpm test` runs the unit tests once; `pnpm test:watch` reruns related tests
  on save.
- `pnpm e2e` uses an in-memory database and a fake S3 server, so it needs no
  services. Run `pnpm exec playwright install chromium` once first.
  `pnpm e2e:screens` saves page screenshots to `test-results/screens/`.
- `pnpm e2e` also runs [axe](https://github.com/dequelabs/axe-core) on each of
  those screens and on the dialogs, and fails on any WCAG 2.2 A or AA violation
  it can detect. This doesn't replace keyboard, screen reader or zoom checks.
- `pnpm test:integration` and `pnpm test:migrations:integration` use
  `TEST_DATABASE_URL`. **Point it only at a dedicated, disposable test
  database**: the suites create uniquely named schemas and test roles and leave
  them for disposal with that database.

GitHub Actions (`.github/workflows/ci.yml`) runs all of these on every pull
request, with integration and browser tests against a disposable PostgreSQL
service.

## Configuration

| Variable                                             | Where           | Notes                                                                                                                       |
| ---------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `AUTH_SECRET`                                        | Vercel, `.env`  | Random secret that signs sessions (and local deck URLs). Production uses its own value.                                     |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`               | Vercel, `.env`  | GitHub OAuth app client ID and secret.                                                                                      |
| `AUTH_URL`                                           | Vercel, `.env`  | The app's origin, for example `https://mentors.example.org`. Used for sign-in redirects and invite links.                   |
| `PROGRAM_OWNER_GITHUB_IDS`                           | Vercel, `.env`  | Comma-separated numeric GitHub IDs. Changing it requires a redeploy.                                                        |
| `DATABASE_URL`                                       | Vercel, `.env`  | Production: the `app_runtime` login with `sslmode=verify-full`. Local loopback databases may omit TLS.                      |
| `DECK_STORAGE`                                       | Vercel, `.env`  | `s3`, `local` (development only) or unset, which turns decks off. Anything else fails with "Deck storage is misconfigured". |
| `DECK_S3_ENDPOINT`, `DECK_S3_BUCKET`                 | Vercel          | Required for `s3`. Any S3-compatible provider.                                                                              |
| `DECK_S3_ACCESS_KEY_ID`, `DECK_S3_SECRET_ACCESS_KEY` | Vercel          | Required for `s3`. Keys limited to the deck bucket.                                                                         |
| `DECK_S3_REGION`                                     | Vercel          | Defaults to `auto`.                                                                                                         |
| `DECK_LOCAL_DIR`                                     | `.env`          | For `local`. Defaults to `.local-decks`.                                                                                    |
| `MIGRATION_DATABASE_URL`                             | GitHub secret   | Owner login with `sslmode=verify-full`. CI deploy job only; never in Vercel.                                                |
| `MIGRATION_EXPECTED_DATABASE`                        | GitHub variable | The database name in `MIGRATION_DATABASE_URL`, a guard against migrating the wrong database.                                |
| `SEED_GITHUB_ID`                                     | `.env`          | Used only by the development seed.                                                                                          |
| `TEST_DATABASE_URL`, `E2E_DATABASE_URL`              | Shell, CI       | Disposable test databases only.                                                                                             |

## Deploying

The project is designed for Vercel, a hosted PostgreSQL database and an
S3-compatible bucket, deployed from GitHub Actions. On every push to `main`,
the workflow runs all checks, applies pending migrations, then builds and
deploys to Vercel production. If any step fails, nothing later runs. Vercel's
own Git deployments are off (`vercel.json`), so a deploy always follows its
migrations. Production deploys run one at a time.

### 1. GitHub repository

Create an empty repository and don't push to it yet. The first push to `main`
starts a deploy, so it must wait until the secrets in step 6 are in place. To
publish from the internal repository, see
[Publishing from the internal repository](#publishing-from-the-internal-repository).

### 2. GitHub OAuth app

Create a production OAuth app as in local setup, with homepage `<AUTH_URL>` and
callback `<AUTH_URL>/api/auth/callback/github` as its only redirect URI, with
wildcard matching off. Preview deployments are not supported: their URLs change
with every deploy, and a wildcard redirect would be unsafe.

### 3. Database

Use any hosted PostgreSQL 18 that supports verified TLS
(`sslmode=verify-full` with a publicly trusted certificate).

1. Keep the **owner** login that the provider creates for migrations. It owns
   the tables and is used only by the CI deploy job.
2. **Before the first deploy,** create a separate login for the app, as the
   owner or through the provider's console:

   ```sql
   CREATE ROLE app_runtime LOGIN PASSWORD '<generated password>';
   GRANT CONNECT ON DATABASE <database> TO app_runtime;
   GRANT USAGE ON SCHEMA public TO app_runtime;
   ```

   Each migration grants `app_runtime` the narrow rights it needs, but only if
   the login already exists when the migration runs. If you create it later,
   run the `GRANT` blocks at the end of each file in `migrations/` as the owner.

3. Set `DATABASE_URL` (Vercel) to the `app_runtime` login and
   `MIGRATION_DATABASE_URL` (GitHub) to the owner login, both with
   `?sslmode=verify-full`.

### 4. Deck bucket

Create a private bucket and access keys limited to it. Decks go directly
between the browser and the bucket through short-lived signed URLs, so the
bucket needs a CORS rule for the app origin. In the S3 JSON format:

```json
[
  {
    "AllowedOrigins": ["https://mentors.example.org"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["content-type", "range"],
    "ExposeHeaders": ["accept-ranges", "content-length", "content-range"],
    "MaxAgeSeconds": 3600
  }
]
```

Uploads that are never finalized leave orphaned objects. Do not clean them up
with an age-based lifecycle rule: they share the `decks/` prefix with decks in
use, so the rule would delete those too. Remove only objects that no deck in
the database refers to.

### 5. Vercel project

1. Create the project without connecting the repository. Deploys come from
   GitHub Actions, and importing from the repository can start a deploy that
   skips the migrations:

   ```sh
   pnpm dlx vercel@69.4.0 project create <name>
   pnpm dlx vercel@69.4.0 project update <name> --framework nextjs
   ```

   Note its project ID, and your team or account ID, under **Settings** →
   **General**.

2. Add the Vercel variables from [Configuration](#configuration) for the
   **Production** environment. Do not add the migration variables.
3. Add your domain and make sure `AUTH_URL` matches it.
4. Create an access token (account **Settings** → **Tokens**) for the workflow.

### 6. GitHub secrets and variables

In the repository, under **Settings** → **Environments**, create an
environment named `production` (optionally limited to the `main` branch) and
add:

| Name                          | Type     |
| ----------------------------- | -------- |
| `MIGRATION_DATABASE_URL`      | Secret   |
| `VERCEL_TOKEN`                | Secret   |
| `VERCEL_ORG_ID`               | Secret   |
| `VERCEL_PROJECT_ID`           | Secret   |
| `MIGRATION_EXPECTED_DATABASE` | Variable |

### 7. First deploy and sign-in

Push to `main` to start the first deploy. After it succeeds, a program owner
signs in, opens **Schools**, creates a school and sends its admin invite link
privately. That admin then invites mentors from the school's **People** page.

To change program owners, update `PROGRAM_OWNER_GITHUB_IDS` in Vercel and
redeploy.

## Adding a migration

Add the next numbered SQL file to `migrations/` and never edit one that has been
applied. For a new table, grant `app_runtime` only what the app needs, in a
guarded block with unqualified table names, as the existing files do. Never
grant UPDATE, DELETE or TRUNCATE on `audit_events`. Migrations run before the
new version deploys, so keep each one compatible with the version still
running.

## Publishing from the internal repository

This repository started inside a company workspace. To publish it without
history:

1. Commit everything on the branch; the export uses `HEAD`.
2. Run `scripts/export-public.sh <empty-directory>`. It copies the committed
   tree without `docs/superpowers/`, `.superpowers/` and `.agent-tmp/`, then
   scans it for internal references, exiting non-zero and listing any
   matches. Fix the source, commit and export again.
3. Review the export by eye too: the scan cannot read images, such as the
   design package screenshots.
4. Create an empty public repository, then complete
   [Deploying](#deploying) steps 2–6, including the Vercel project and the
   repository's secrets and variables.
5. In the export directory run `git init -b main`, commit and push. That push
   starts the first deploy.

## Design and backlog

Pages follow the Design V2 package in
[`Tech2Elevate-UX-V2-Design-Package/`](Tech2Elevate-UX-V2-Design-Package/)
(start with `DESIGN_V2.md`). Open design decisions and unbuilt features are in
[`docs/ux-backlog.md`](docs/ux-backlog.md). Rules for making the curriculum
editable are in [`docs/public-internal-boundary.md`](docs/public-internal-boundary.md).

## Known follow-ups

- Retention, consent and privacy rules for student records are needed before
  real data is used.
- Decks are shared per lesson across all schools, and any member of any school
  can add and present them. Only a deck's uploader or a program owner can
  remove it.
