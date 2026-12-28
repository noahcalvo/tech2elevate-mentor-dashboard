import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  rmdir,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import { PG_MIGRATE_LOCK_ID } from 'node-pg-migrate'
import { Client } from 'pg'

import { migrateDatabase } from '../../scripts/migrations/run.mjs'

// Never use a shared database: this suite creates schemas and test roles.
if (!process.env.TEST_DATABASE_URL) {
  throw new Error(
    'TEST_DATABASE_URL must identify the disposable test database.',
  )
}
let testUrl
try {
  testUrl = new URL(process.env.TEST_DATABASE_URL)
} catch {
  throw new Error('TEST_DATABASE_URL must be a valid disposable-database URL.')
}
if (
  !['localhost', '127.0.0.1', '[::1]', 'postgres'].includes(testUrl.hostname) ||
  testUrl.pathname !== '/mentor_test' ||
  testUrl.username !== 'mentor_test'
) {
  throw new Error(
    'Migration integration tests require the disposable mentor_test fixture.',
  )
}
const directory = fileURLToPath(new URL('../../migrations/', import.meta.url))
const realMigrations = (await readdir(directory))
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .map((file) => basename(file, '.sql'))
const realHistory = realMigrations.map((name) => ({ name }))

async function connect(t) {
  const client = new Client({
    connectionString: testUrl.toString(),
    connectionTimeoutMillis: 2000,
  })
  await client.connect()
  t.after(() => client.end())
  return client
}

async function fixture(t) {
  const client = await connect(t)
  const schema = `test_migration_${randomUUID().replaceAll('-', '')}`
  await client.query(`CREATE SCHEMA "${schema}"`)
  return { client, schema, directory, expectedDatabase: 'mentor_test' }
}

// Copies the real migrations and adds a probe that runs after all of them.
async function migrationFiles(t) {
  await mkdir('.agent-tmp', { recursive: true })
  const path = await mkdtemp('.agent-tmp/migration-sql-')
  const copies = realMigrations.map((name) => join(path, `${name}.sql`))
  const probe = join(path, '999_probe.sql')
  for (const name of realMigrations) {
    await copyFile(join(directory, `${name}.sql`), join(path, `${name}.sql`))
  }
  t.after(async () => {
    for (const file of [...copies, probe]) await unlink(file)
    await rmdir(path)
  })
  return { path, probe }
}

test('development seed populates an empty schema once and refuses a second run', async (t) => {
  const target = await fixture(t)
  await migrateDatabase(target)
  const url = new URL(testUrl)
  url.searchParams.set('options', `-c search_path=${target.schema}`)
  const run = () =>
    spawnSync(process.execPath, ['scripts/seed-dev.mjs'], {
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'development',
        DATABASE_URL: url.toString(),
        SEED_GITHUB_ID: '12345',
      },
      encoding: 'utf8',
    })
  assert.equal(run().status, 0)
  assert.equal(run().status, 1)
  const counts = await target.client.query(
    `SELECT (SELECT count(*)::int FROM "${target.schema}".schools) AS schools,
      (SELECT count(*)::int FROM "${target.schema}".students) AS students,
      (SELECT count(*)::int FROM "${target.schema}".lesson_reviews) AS reviews,
      (SELECT count(*)::int FROM "${target.schema}".school_memberships WHERE role = 'admin') AS memberships`,
  )
  assert.deepEqual(counts.rows[0], {
    schools: 2,
    students: 8,
    reviews: 3,
    memberships: 2,
  })
})

test('applies the real SQL once and preserves data on rerun', async (t) => {
  const target = await fixture(t)
  assert.deepEqual(await migrateDatabase(target), realMigrations)
  await target.client.query(
    `INSERT INTO "${target.schema}".schools (id, name) VALUES ('school-maple', 'Maple Grove')`,
  )
  await target.client.query(
    `INSERT INTO "${target.schema}".students (id, name, mentor_name, school_id)
     VALUES ('migration-synthetic', 'Synthetic Student', 'Synthetic Mentor', 'school-maple')`,
  )
  assert.deepEqual(await migrateDatabase(target), [])
  const tables = await target.client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = $1
       AND table_name IN ('students', 'lesson_reviews', 'audit_events', 'schools')`,
    [target.schema],
  )
  assert.equal(tables.rowCount, 4)
  const rows = await target.client.query(
    `SELECT id FROM "${target.schema}".students`,
  )
  assert.deepEqual(rows.rows, [{ id: 'migration-synthetic' }])
  const history = await target.client.query(
    `SELECT name FROM "${target.schema}".pgmigrations ORDER BY id`,
  )
  assert.deepEqual(history.rows, realHistory)
})

test('rolls back failed SQL and history, releases the lock, and allows a retry', async (t) => {
  const target = await fixture(t)
  await migrateDatabase(target)
  const files = await migrationFiles(t)
  await writeFile(
    files.probe,
    'CREATE TABLE rollback_probe (id integer); SELECT * FROM intentional_missing_relation;',
  )
  await assert.rejects(migrateDatabase({ ...target, directory: files.path }))
  const probe = await target.client.query(
    'SELECT to_regclass($1) AS relation',
    [`${target.schema}.rollback_probe`],
  )
  assert.equal(probe.rows[0].relation, null)
  const history = await target.client.query(
    `SELECT name FROM "${target.schema}".pgmigrations ORDER BY id`,
  )
  assert.deepEqual(history.rows, realHistory)
  await writeFile(files.probe, 'CREATE TABLE rollback_probe (id integer);')
  assert.deepEqual(
    await migrateDatabase({ ...target, directory: files.path }),
    ['999_probe'],
  )
})

test('refuses the wrong connected database before creating migration metadata', async (t) => {
  const target = await fixture(t)
  await assert.rejects(
    migrateDatabase({ ...target, expectedDatabase: 'not_this_database' }),
    { code: 'MIGRATION_TARGET_MISMATCH' },
  )
  const metadata = await target.client.query(
    'SELECT to_regclass($1) AS relation',
    [`${target.schema}.pgmigrations`],
  )
  assert.equal(metadata.rows[0].relation, null)
})

test('rejects newer or missing applied migration history instead of silently publishing', async (t) => {
  const target = await fixture(t)
  await migrateDatabase(target)
  await target.client.query(
    `INSERT INTO "${target.schema}".pgmigrations (name, run_on)
     VALUES ('999_unknown_applied', NOW())`,
  )
  await assert.rejects(migrateDatabase(target), {
    code: 'MIGRATION_HISTORY_MISMATCH',
  })
  const files = await migrationFiles(t)
  await writeFile(files.probe, 'CREATE TABLE must_not_exist (id integer);')
  // Replacing a recorded name must fail, too, not silently apply pending SQL.
  await target.client.query(
    `UPDATE "${target.schema}".pgmigrations SET name = 'unknown_first' WHERE name = '001_baseline'`,
  )
  await assert.rejects(migrateDatabase({ ...target, directory: files.path }), {
    code: 'MIGRATION_HISTORY_MISMATCH',
  })
  const probe = await target.client.query(
    'SELECT to_regclass($1) AS relation',
    [`${target.schema}.must_not_exist`],
  )
  assert.equal(probe.rows[0].relation, null)
})

test(
  'concurrent migrators wait for the database lock and apply only once',
  { timeout: 20000 },
  async (t) => {
    const target = await fixture(t)
    const second = await connect(t)
    const blocker = await connect(t)
    await blocker.query('SELECT pg_advisory_lock($1)', [PG_MIGRATE_LOCK_ID])
    const attempts = [
      migrateDatabase(target),
      migrateDatabase({ ...target, client: second }),
    ]
    // Attach handlers before polling so a failed attempt is not an unhandled rejection.
    const finished = Promise.allSettled(attempts)
    let results
    try {
      let waiting = 0
      for (let attempt = 0; attempt < 50 && waiting !== 2; attempt += 1) {
        const state = await blocker.query(
          `SELECT count(*)::int AS waiting FROM pg_stat_activity
         WHERE pid = ANY($1::int[]) AND wait_event = 'advisory'`,
          [[target.client.processID, second.processID]],
        )
        waiting = state.rows[0].waiting
        if (waiting !== 2) await delay(20)
      }
      assert.equal(
        waiting,
        2,
        'both migrators must wait rather than bypass the lock',
      )
    } finally {
      await blocker.query('SELECT pg_advisory_unlock($1)', [PG_MIGRATE_LOCK_ID])
      results = await finished
    }
    assert.equal(
      results.every((result) => result.status === 'fulfilled'),
      true,
    )
    assert.deepEqual(
      results.map((result) => result.value.length).sort((a, b) => a - b),
      [0, realMigrations.length],
    )
    const history = await blocker.query(
      `SELECT count(*)::int AS count FROM "${target.schema}".pgmigrations`,
    )
    assert.equal(history.rows[0].count, realMigrations.length)
  },
)

test('the restricted runtime can append audit events but cannot rewrite or own them', async (t) => {
  const target = await fixture(t)
  const role = 'app_runtime'
  const existing = await target.client.query(
    'SELECT 1 FROM pg_roles WHERE rolname = $1',
    [role],
  )
  assert.equal(
    existing.rowCount,
    0,
    'disposable fixture must not have an app_runtime role',
  )
  await target.client.query('CREATE ROLE app_runtime NOLOGIN')
  t.after(async () => {
    const cleanup = new Client({ connectionString: testUrl.toString() })
    await cleanup.connect()
    try {
      // The role was created by this fixture and owns no objects; remove its grants.
      await cleanup.query('DROP OWNED BY app_runtime')
      await cleanup.query('DROP ROLE app_runtime')
    } finally {
      await cleanup.end()
    }
  })
  await migrateDatabase(target)
  await target.client.query(
    `GRANT USAGE ON SCHEMA "${target.schema}" TO "${role}"`,
  )
  const owners = await target.client.query(
    `SELECT pg_has_role($1, tableowner, 'MEMBER') AS can_assume_owner
     FROM pg_tables WHERE schemaname = $2 AND tablename = 'audit_events'`,
    [role, target.schema],
  )
  assert.equal(owners.rows[0].can_assume_owner, false)
  await target.client.query(
    `INSERT INTO "${target.schema}".schools (id, name) VALUES ('school-maple', 'Maple Grove')`,
  )
  await target.client.query(`SET ROLE "${role}"`)
  await target.client.query(
    `INSERT INTO "${target.schema}".students (id, name, mentor_name, school_id)
     VALUES ('runtime-synthetic', 'Synthetic Student', 'Synthetic Mentor', 'school-maple')`,
  )
  await target.client.query(
    `UPDATE "${target.schema}".students SET mentor_name = 'Updated Synthetic Mentor'
     WHERE id = 'runtime-synthetic'`,
  )
  await target.client.query(
    `INSERT INTO "${target.schema}".lesson_reviews (student_id, lesson_id, deliverables, understanding)
     VALUES ('runtime-synthetic', 'week-1', '{}', 'developing')`,
  )
  await target.client.query(
    `INSERT INTO "${target.schema}".audit_events
       (actor_id, actor_name, student_id, action, after_value)
     VALUES ('synthetic-actor', 'Synthetic Mentor', 'runtime-synthetic', 'student.created', '{}')`,
  )
  const audit = await target.client.query(
    `SELECT count(*)::int AS count FROM "${target.schema}".audit_events`,
  )
  assert.equal(audit.rows[0].count, 1)
  for (const sql of [
    `UPDATE "${target.schema}".audit_events SET action = 'tampered' WHERE false`,
    `DELETE FROM "${target.schema}".audit_events WHERE false`,
    `TRUNCATE "${target.schema}".audit_events`,
    `ALTER TABLE "${target.schema}".audit_events ADD COLUMN tampered text`,
    `DROP TABLE "${target.schema}".audit_events`,
    `CREATE TABLE "${target.schema}".unauthorized (id integer)`,
  ]) {
    await target.client.query('BEGIN')
    try {
      await assert.rejects(target.client.query(sql), { code: '42501' })
    } finally {
      await target.client.query('ROLLBACK')
    }
  }
  // The app's real statements for schools, students in a school, and decks.
  await target.client.query(
    `INSERT INTO "${target.schema}".students (id, name, mentor_name, school_id)
     VALUES ('runtime-school-student', 'Synthetic Student', 'Synthetic Mentor', 'school-maple')`,
  )
  const lockedSchool = await target.client.query(
    `SELECT id, name, current_lesson_id AS "currentLessonId"
     FROM "${target.schema}".schools WHERE id = $1 FOR UPDATE`,
    ['school-maple'],
  )
  assert.equal(lockedSchool.rows[0].currentLessonId, 'week-1')
  await target.client.query(
    `UPDATE "${target.schema}".schools
     SET current_lesson_id = $1,
         current_lesson_updated_by_id = $2,
         current_lesson_updated_by_name = $3,
         current_lesson_updated_at = now()
     WHERE id = $4`,
    ['week-2', 'synthetic-actor', 'Synthetic Mentor', 'school-maple'],
  )
  const inserted = await target.client.query(
    `INSERT INTO "${target.schema}".decks (id, lesson_id, instructor_name, name, object_key,
       size_bytes, uploaded_by_id, uploaded_by_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, lesson_id AS "lessonId"`,
    [
      'runtime-deck',
      'week-2',
      'Synthetic Instructor',
      'Synthetic deck',
      'decks/week-2/runtime-deck.pdf',
      1000,
      'synthetic-actor',
      'Synthetic Mentor',
    ],
  )
  assert.equal(inserted.rows[0].id, 'runtime-deck')
  const removed = await target.client.query(
    `UPDATE "${target.schema}".decks
     SET removed_at = now(), removed_by_id = $2, removed_by_name = $3
     WHERE id = $1 AND removed_at IS NULL
     RETURNING id`,
    ['runtime-deck', 'synthetic-actor', 'Synthetic Mentor'],
  )
  assert.equal(removed.rows.length, 1)
  await target.client.query(
    `INSERT INTO "${target.schema}".audit_events
       (actor_id, actor_name, deck_id, action, after_value)
     VALUES ('synthetic-actor', 'Synthetic Mentor', 'runtime-deck', 'deck.removed', 'null')`,
  )
  for (const sql of [
    `DELETE FROM "${target.schema}".decks WHERE false`,
    `UPDATE "${target.schema}".schools SET name = 'Renamed' WHERE false`,
  ]) {
    await target.client.query('BEGIN')
    try {
      await assert.rejects(target.client.query(sql), { code: '42501' })
    } finally {
      await target.client.query('ROLLBACK')
    }
  }
})
