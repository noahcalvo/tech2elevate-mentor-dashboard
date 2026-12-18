/** @jest-environment node */
import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'

import {
  createMembershipStore,
  LastAdminError,
} from '@/server/storage/memberships'
import { createPostgresDatabase } from '@/server/storage/postgres'
import { insertSampleSchools, readMigrations } from './migrations'

it('two concurrent demotions of the last two admins leave exactly one admin', async () => {
  const url = new URL(process.env.TEST_DATABASE_URL!)
  const schema = `test_${randomUUID().replaceAll('-', '')}`
  const admin = new Pool({
    connectionString: url.toString(),
    connectionTimeoutMillis: 5000,
  })
  const scopedUrl = new URL(url)
  scopedUrl.searchParams.set(
    'options',
    `-c search_path=${schema} -c statement_timeout=5000`,
  )
  const database = createPostgresDatabase(scopedUrl.toString())
  const schoolId = 'school-maple'
  const actor = { id: 'program-manager', name: 'Sample Manager' }

  try {
    await admin.query(`CREATE SCHEMA "${schema}"`)
    for (const migration of await readMigrations())
      await database.query(migration.sql)
    await insertSampleSchools(database)
    const store = createMembershipStore(database)
    await database.query(`INSERT INTO users (id, github_id, github_login)
      VALUES ('sample-one', 101, 'sample-one'), ('sample-two', 102, 'sample-two')`)
    await database.query(
      `INSERT INTO school_memberships (user_id, school_id, role, added_by_id)
      VALUES ('sample-one', $1, 'admin', $2), ('sample-two', $1, 'admin', $2)`,
      [schoolId, actor.id],
    )

    // Both pool clients must have begun their own transaction before either
    // operation can lock the memberships. A single connection cannot do this.
    let active = 0
    const { promise: bothBegun, resolve } = Promise.withResolvers<void>()
    const racingStore = createMembershipStore({
      query: database.query,
      transaction: (operation) =>
        database.transaction(async (tx) => {
          if (++active === 2) resolve()
          await bothBegun
          return operation(tx)
        }),
    })
    const outcomes = await Promise.allSettled([
      racingStore.changeRole(actor, schoolId, 'sample-one', 'mentor'),
      racingStore.changeRole(actor, schoolId, 'sample-two', 'mentor'),
    ])

    expect(
      outcomes.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1)
    expect(
      outcomes.find((result) => result.status === 'rejected'),
    ).toMatchObject({ reason: expect.any(LastAdminError) })
    expect((await store.listMembers(schoolId)).map(({ role }) => role)).toEqual(
      ['admin', 'mentor'],
    )
  } finally {
    try {
      await database.close()
      await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
    } finally {
      await admin.end()
    }
  }
}, 30000)
