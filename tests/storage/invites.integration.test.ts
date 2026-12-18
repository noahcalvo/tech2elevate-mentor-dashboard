/** @jest-environment node */
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import {
  createInviteStore,
  InviteNotValidError,
} from '@/server/storage/invites'
import { createPostgresDatabase } from '@/server/storage/postgres'
import { insertSampleSchools, readMigrations } from './migrations'

it('two concurrent acceptances of one invite yield exactly one membership', async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!)
  const schema = `test_${randomUUID().replaceAll('-', '')}`
  const admin = new Pool({
    connectionString: url.toString(),
    connectionTimeoutMillis: 5000,
  })
  url.searchParams.set(
    'options',
    `-c search_path=${schema} -c statement_timeout=5000`,
  )
  const database = createPostgresDatabase(url.toString())
  const schoolId = 'school-maple'
  try {
    await admin.query(`CREATE SCHEMA "${schema}"`)
    for (const migration of await readMigrations())
      await database.query(migration.sql)
    await insertSampleSchools(database)
    const { token } = await createInviteStore(database).createInvite(
      { id: 'manager', name: 'Sample Manager' },
      schoolId,
      'mentor',
    )

    // Both clients must enter their own transaction before either can lock the invite.
    let active = 0
    const { promise: bothBegun, resolve } = Promise.withResolvers<void>()
    const racingStore = createInviteStore({
      query: database.query,
      transaction: (operation) =>
        database.transaction(async (tx) => {
          if (++active === 2) resolve()
          await bothBegun
          return operation(tx)
        }),
    })
    const outcomes = await Promise.allSettled([
      racingStore.acceptInvite(token, {
        githubId: 101,
        login: 'sample-one',
        name: null,
      }),
      racingStore.acceptInvite(token, {
        githubId: 102,
        login: 'sample-two',
        name: null,
      }),
    ])
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toEqual([
      { status: 'fulfilled', value: { schoolId, alreadyMember: false } },
    ])
    expect(
      outcomes.find((result) => result.status === 'rejected'),
    ).toMatchObject({ reason: expect.any(InviteNotValidError) })
    const { rows } = await database.query(
      `SELECT m.role, (i.accepted_by_user_id = m.user_id) AS accepted
      FROM school_memberships m JOIN invites i ON i.school_id = m.school_id WHERE m.school_id = $1`,
      [schoolId],
    )
    expect(rows).toEqual([{ role: 'mentor', accepted: true }])
  } finally {
    try {
      await database.close()
      await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
    } finally {
      await admin.end()
    }
  }
}, 30000)
