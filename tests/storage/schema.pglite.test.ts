/** @jest-environment node */
import { PGlite } from '@electric-sql/pglite'

import { insertSampleSchools, readMigrations } from './migrations'

const insertDeck = `INSERT INTO decks
  (id, lesson_id, instructor_name, name, object_key, size_bytes, uploaded_by_id, uploaded_by_name)
  VALUES ('deck-one', 'week-1', 'Sam P.', 'Deck', 'decks/week-1/deck-one.pdf', 1, 'u', 'User')`

describe('schools schema', () => {
  let postgres: PGlite

  async function migrate(migrations: { sql: string }[]) {
    for (const migration of migrations) await postgres.exec(migration.sql)
  }

  beforeEach(() => {
    postgres = new PGlite()
  })

  afterEach(async () => {
    await postgres.close()
  })

  it('seeds no schools', async () => {
    await migrate(await readMigrations())
    expect((await postgres.query('SELECT id FROM schools')).rows).toHaveLength(
      0,
    )
  })

  it('generates school ids and rejects duplicate names case-insensitively', async () => {
    await migrate(await readMigrations())
    const result = await postgres.query(
      "INSERT INTO schools (name) VALUES ('Maple Grove') RETURNING id, current_lesson_id",
    )
    expect(result.rows[0].id).toBeTruthy()
    expect(result.rows[0].current_lesson_id).toBe('week-1')
    await expect(
      postgres.query("INSERT INTO schools (name) VALUES ('maple grove')"),
    ).rejects.toThrow()
  })

  it('requires a school for every student', async () => {
    await migrate(await readMigrations())
    await expect(
      postgres.query(
        "INSERT INTO students (id, name, mentor_name) VALUES ('s', 'Student', 'Mentor')",
      ),
    ).rejects.toThrow()
  })

  it('rejects a membership role other than admin or mentor', async () => {
    await migrate(await readMigrations())
    await insertSampleSchools(postgres)
    await postgres.query(
      "INSERT INTO users (id, github_id, github_login) VALUES ('u', 123, 'example')",
    )
    await expect(
      postgres.query(
        "INSERT INTO school_memberships (user_id, school_id, role, added_by_id) VALUES ('u', 'school-maple', 'owner', 'u')",
      ),
    ).rejects.toThrow()
  })

  it('rejects an audit event with no subject', async () => {
    await migrate(await readMigrations())
    await expect(
      postgres.query(
        "INSERT INTO audit_events (actor_id, actor_name, action, after_value) VALUES ('u', 'User', 'test', '{}')",
      ),
    ).rejects.toThrow()
  })

  it('allows a school-only audit event', async () => {
    await migrate(await readMigrations())
    await insertSampleSchools(postgres)
    await expect(
      postgres.query(
        "INSERT INTO audit_events (actor_id, actor_name, school_id, action, after_value) VALUES ('u', 'User', 'school-maple', 'test', '{}')",
      ),
    ).resolves.toBeDefined()
  })

  it('allows an invite-only audit event', async () => {
    await migrate(await readMigrations())
    await insertSampleSchools(postgres)
    await postgres.query(`INSERT INTO invites (id, school_id, role, token_hash, created_by_id, expires_at)
      VALUES ('invite-one', 'school-maple', 'mentor', '\\x01', 'u', now())`)
    await expect(
      postgres.query(`INSERT INTO audit_events (actor_id, actor_name, invite_id, action, after_value)
      VALUES ('u', 'User', 'invite-one', 'test', '{}')`),
    ).resolves.toBeDefined()
  })

  it('allows a deck-only audit event for a deck that exists', async () => {
    await migrate(await readMigrations())
    await postgres.exec(insertDeck)
    const record = (deckId: string) =>
      postgres.query(
        `INSERT INTO audit_events (actor_id, actor_name, deck_id, action, after_value)
         VALUES ('u', 'User', $1, 'test', '{}')`,
        [deckId],
      )
    await expect(record('deck-one')).resolves.toBeDefined()
    await expect(record('missing')).rejects.toThrow(
      'violates foreign key constraint',
    )
  })

  it('adds deck audit events without disturbing the version still running', async () => {
    await postgres.exec('CREATE ROLE app_runtime NOLOGIN')
    const migrations = await readMigrations()
    const index = migrations.findIndex(({ name }) =>
      name.endsWith('_deck_audit_events'),
    )
    expect(index).toBeGreaterThan(0)
    await migrate(migrations.slice(0, index))
    await insertSampleSchools(postgres)
    await postgres.exec(`${insertDeck};
      INSERT INTO users (id, github_id, github_login) VALUES ('u', 123, 'example');
      INSERT INTO students (id, name, mentor_name, school_id)
        VALUES ('s', 'Avery Example', 'Mentor A', 'school-maple');
      INSERT INTO invites (id, school_id, role, token_hash, created_by_id, expires_at)
        VALUES ('i', 'school-maple', 'mentor', '\\x01', 'u', now())`)
    // The column list the deployed version sends, once per kind of subject.
    const recordAsBefore = async () => {
      for (const subject of [
        ['s', null, null, null],
        [null, 'school-maple', null, null],
        [null, null, 'u', null],
        [null, null, null, 'i'],
      ]) {
        await postgres.query(
          `INSERT INTO audit_events
             (actor_id, actor_name, student_id, school_id, subject_user_id, invite_id, action, before_value, after_value)
           VALUES ('u', 'User', $1, $2, $3, $4, 'test', NULL, '{}')`,
          subject,
        )
      }
    }
    await postgres.exec('SET ROLE app_runtime')
    await recordAsBefore()
    await postgres.exec('RESET ROLE')
    const events = async () =>
      (await postgres.query('SELECT * FROM audit_events ORDER BY id')).rows
    const existing = await events()

    await migrate(migrations.slice(index))

    expect(await events()).toMatchObject(existing)
    await postgres.exec('SET ROLE app_runtime')
    await recordAsBefore()
    await postgres.exec(`${insertDeck.replaceAll('deck-one', 'deck-two')};
      INSERT INTO audit_events (actor_id, actor_name, deck_id, action, after_value)
        VALUES ('u', 'User', 'deck-two', 'test', '{}')`)
    await postgres.exec('RESET ROLE')
    expect(await events()).toHaveLength(9)
  })

  it('stores a next step of 1 to 280 characters with visible text, or none', async () => {
    await migrate(await readMigrations())
    await insertSampleSchools(postgres)
    await postgres.exec(`INSERT INTO students (id, name, mentor_name, school_id)
      VALUES ('s', 'Avery Example', 'Mentor A', 'school-maple')`)
    const save = (nextStep: string | null) =>
      postgres.query(
        `INSERT INTO lesson_reviews (student_id, lesson_id, deliverables, understanding, next_step)
         VALUES ('s', 'week-1', '{}', 'developing', $1)
         ON CONFLICT (student_id, lesson_id) DO UPDATE SET next_step = EXCLUDED.next_step`,
        [nextStep],
      )
    for (const valid of [null, 'Add a footer.', 'a'.repeat(280)]) {
      await expect(save(valid)).resolves.toBeDefined()
    }
    for (const invalid of ['', '  \n\t', 'a'.repeat(281)]) {
      await expect(save(invalid)).rejects.toThrow('violates check constraint')
    }
  })

  it('adds next steps without disturbing the version still running', async () => {
    await postgres.exec('CREATE ROLE app_runtime NOLOGIN')
    const migrations = await readMigrations()
    const index = migrations.findIndex(({ name }) =>
      name.endsWith('_lesson_review_next_step'),
    )
    expect(index).toBeGreaterThan(0)
    await migrate(migrations.slice(0, index))
    await insertSampleSchools(postgres)
    await postgres.exec(`INSERT INTO students (id, name, mentor_name, school_id)
      VALUES ('s', 'Avery Example', 'Mentor A', 'school-maple')`)
    // The statements the deployed version sends when it saves a review.
    const saveAsBefore = (understanding: string) =>
      postgres.query(
        `INSERT INTO lesson_reviews (student_id, lesson_id, deliverables, understanding)
         VALUES ('s', 'week-1', $1::jsonb, $2)
         ON CONFLICT (student_id, lesson_id) DO UPDATE SET deliverables = EXCLUDED.deliverables, understanding = EXCLUDED.understanding`,
        [JSON.stringify({ 'week-1-live-preview': 'present' }), understanding],
      )
    const readAsBefore = async () =>
      (
        await postgres.query(
          'SELECT deliverables, understanding FROM lesson_reviews WHERE student_id = $1 AND lesson_id = $2',
          ['s', 'week-1'],
        )
      ).rows
    await postgres.exec('SET ROLE app_runtime')
    await saveAsBefore('developing')
    await postgres.exec('RESET ROLE')

    await migrate(migrations.slice(index))

    expect(
      (await postgres.query('SELECT next_step FROM lesson_reviews')).rows,
    ).toEqual([{ next_step: null }])
    await postgres.exec('SET ROLE app_runtime')
    await postgres.query(
      "UPDATE lesson_reviews SET next_step = 'Add a footer.' WHERE student_id = 's'",
    )
    await saveAsBefore('confident')
    expect(await readAsBefore()).toEqual([
      {
        deliverables: { 'week-1-live-preview': 'present' },
        understanding: 'confident',
      },
    ])
    await postgres.exec('RESET ROLE')
    expect(
      (await postgres.query('SELECT next_step FROM lesson_reviews')).rows,
    ).toEqual([{ next_step: 'Add a footer.' }])
  })

  it('rejects a student with an unknown school', async () => {
    await migrate(await readMigrations())

    await expect(
      postgres.query(
        `INSERT INTO students (id, name, mentor_name, school_id)
         VALUES ('unknown', 'Avery Example', 'Mentor A', 'nowhere')`,
      ),
    ).rejects.toThrow('violates foreign key constraint')
  })

  it('grants app_runtime exactly the required table and column privileges', async () => {
    await postgres.exec('CREATE ROLE app_runtime NOLOGIN')
    await migrate(await readMigrations())

    const grants: Record<
      string,
      { table: string[]; updateColumns?: string[] }
    > = {
      students: { table: ['SELECT', 'INSERT', 'UPDATE'] },
      lesson_reviews: { table: ['SELECT', 'INSERT', 'UPDATE'] },
      schools: {
        table: ['SELECT', 'INSERT'],
        updateColumns: [
          'current_lesson_id',
          'current_lesson_updated_by_id',
          'current_lesson_updated_by_name',
          'current_lesson_updated_at',
        ],
      },
      decks: {
        table: ['SELECT', 'INSERT'],
        updateColumns: ['removed_at', 'removed_by_id', 'removed_by_name'],
      },
      users: {
        table: ['SELECT', 'INSERT'],
        updateColumns: [
          'github_login',
          'display_name',
          'last_sign_in_at',
          'updated_at',
        ],
      },
      school_memberships: {
        table: ['SELECT', 'INSERT', 'DELETE'],
        updateColumns: ['role'],
      },
      audit_events: { table: ['SELECT', 'INSERT'] },
      invites: {
        table: ['SELECT', 'INSERT'],
        updateColumns: [
          'accepted_at',
          'accepted_by_user_id',
          'cancelled_at',
          'cancelled_by_id',
        ],
      },
    }
    const tablePrivileges = [
      'SELECT',
      'INSERT',
      'UPDATE',
      'DELETE',
      'TRUNCATE',
      'REFERENCES',
      'TRIGGER',
    ]
    const columnPrivileges = ['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']
    for (const [table, expected] of Object.entries(grants)) {
      for (const privilege of tablePrivileges) {
        const result = await postgres.query<{ allowed: boolean }>(
          "SELECT has_table_privilege('app_runtime', $1, $2) AS allowed",
          [table, privilege],
        )
        expect([table, privilege, result.rows[0].allowed]).toEqual([
          table,
          privilege,
          expected.table.includes(privilege),
        ])
      }
      const columns = await postgres.query<{ column_name: string }>(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1",
        [table],
      )
      expect(columns.rows.length).toBeGreaterThan(0)
      for (const { column_name: column } of columns.rows) {
        for (const privilege of columnPrivileges) {
          const result = await postgres.query<{ allowed: boolean }>(
            "SELECT has_column_privilege('app_runtime', $1, $2, $3) AS allowed",
            [table, column, privilege],
          )
          expect([table, column, privilege, result.rows[0].allowed]).toEqual([
            table,
            column,
            privilege,
            expected.table.includes(privilege) ||
              (privilege === 'UPDATE' &&
                (expected.updateColumns?.includes(column) ?? false)),
          ])
        }
      }
    }
  })

  it('grants the runtime only the school access it needs', async () => {
    await postgres.exec('CREATE ROLE app_runtime NOLOGIN')
    await migrate(await readMigrations())

    const access = await postgres.query(
      `SELECT
         has_table_privilege(role, 'schools', 'SELECT') AS can_read,
         has_column_privilege(role, 'schools', 'current_lesson_id', 'UPDATE') AS can_move_week,
         has_column_privilege(role, 'schools', 'current_lesson_updated_by_id', 'UPDATE')
           AND has_column_privilege(role, 'schools', 'current_lesson_updated_by_name', 'UPDATE')
           AND has_column_privilege(role, 'schools', 'current_lesson_updated_at', 'UPDATE')
           AS can_record_who_moved_it,
         has_column_privilege(role, 'schools', 'name', 'UPDATE') AS can_rename,
         has_table_privilege(role, 'schools', 'DELETE') AS can_delete
       FROM (VALUES ('app_runtime')) AS runtime (role)`,
    )
    expect(access.rows).toEqual([
      {
        can_read: true,
        can_move_week: true,
        can_record_who_moved_it: true,
        can_rename: false,
        can_delete: false,
      },
    ])
  })

  it('grants the runtime only the deck access it needs', async () => {
    await postgres.exec('CREATE ROLE app_runtime NOLOGIN')
    await migrate(await readMigrations())

    const access = await postgres.query(
      `SELECT
         has_table_privilege(role, 'decks', 'SELECT')
           AND has_table_privilege(role, 'decks', 'INSERT') AS can_read_and_add,
         has_column_privilege(role, 'decks', 'removed_at', 'UPDATE') AS can_remove,
         has_column_privilege(role, 'decks', 'name', 'UPDATE') AS can_rename,
         has_table_privilege(role, 'decks', 'DELETE') AS can_delete
       FROM (VALUES ('app_runtime')) AS runtime (role)`,
    )
    expect(access.rows).toEqual([
      {
        can_read_and_add: true,
        can_remove: true,
        can_rename: false,
        can_delete: false,
      },
    ])
  })
})
