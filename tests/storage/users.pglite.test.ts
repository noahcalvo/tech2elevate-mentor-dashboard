/** @jest-environment node */
import { PGlite } from '@electric-sql/pglite'

import {
  createUserStore,
  upsertGithubUser,
} from '../../src/server/storage/users'
import { insertSampleSchools, readMigrations } from './migrations'

import type { Database } from '../../src/server/storage/database'

let postgres: PGlite
let database: Database
const github = { githubId: 22, login: 'mentor-example', name: 'Mentor Example' }

beforeEach(async () => {
  postgres = new PGlite()
  for (const migration of await readMigrations()) {
    await postgres.exec(migration.sql)
  }
  await insertSampleSchools(postgres)
  database = {
    query: (sql, params) => postgres.query(sql, params),
    transaction: (operation) =>
      postgres.transaction((tx) =>
        operation({ query: (sql, params) => tx.query(sql, params) }),
      ),
  }
})

afterEach(async () => {
  await postgres.close()
})

it('recordSignIn updates login, name and last sign-in for an existing user', async () => {
  const id = await upsertGithubUser(database, github)
  const user = await createUserStore(database).recordSignIn(
    { ...github, login: 'renamed-mentor', name: '  New Name  ' },
    { createIfMissing: false },
  )

  expect(user).toEqual({
    id,
    githubId: 22,
    githubLogin: 'renamed-mentor',
    displayName: 'New Name',
  })
  const { rows } = await postgres.query(
    'SELECT last_sign_in_at FROM users WHERE id = $1',
    [id],
  )
  expect(rows).toEqual([{ last_sign_in_at: expect.any(Date) }])
})

it('recordSignIn creates a missing user only when asked', async () => {
  const store = createUserStore(database)
  await expect(
    store.recordSignIn(github, { createIfMissing: false }),
  ).resolves.toBeNull()
  await expect(store.findAccess(22)).resolves.toBeNull()
  await expect(
    store.recordSignIn(github, { createIfMissing: true }),
  ).resolves.toEqual({
    id: expect.any(String),
    githubId: 22,
    githubLogin: 'mentor-example',
    displayName: 'Mentor Example',
  })
})

it('findAccess returns memberships by school', async () => {
  const id = await upsertGithubUser(database, github)
  await postgres.query(
    `INSERT INTO school_memberships (user_id, school_id, role, added_by_id)
    VALUES ($1, 'school-maple', 'mentor', $1), ($1, 'school-lake', 'admin', $1)`,
    [id],
  )

  const access = await createUserStore(database).findAccess(22)
  expect(access?.user).toEqual({
    id,
    githubId: 22,
    githubLogin: 'mentor-example',
    displayName: 'Mentor Example',
  })
  expect(access?.memberships).toHaveLength(2)
  expect(access?.memberships).toEqual(
    expect.arrayContaining([
      { schoolId: 'school-maple', role: 'mentor' },
      { schoolId: 'school-lake', role: 'admin' },
    ]),
  )
})

it('upsertGithubUser matches on github id even when the login changed', async () => {
  const id = await upsertGithubUser(database, github)
  await expect(
    upsertGithubUser(database, {
      ...github,
      login: 'renamed-mentor',
      name: null,
    }),
  ).resolves.toBe(id)
  await expect(createUserStore(database).findAccess(22)).resolves.toEqual({
    user: {
      id,
      githubId: 22,
      githubLogin: 'renamed-mentor',
      displayName: null,
    },
    memberships: [],
  })
})

it('upsertGithubUser trims names and stores whitespace-only names as null', async () => {
  const store = createUserStore(database)
  await upsertGithubUser(database, { ...github, name: '  Mentor Example  ' })
  await expect(store.findAccess(22)).resolves.toMatchObject({
    user: { displayName: 'Mentor Example' },
  })

  await upsertGithubUser(database, { ...github, name: ' \t ' })
  await expect(store.findAccess(22)).resolves.toMatchObject({
    user: { displayName: null },
  })
})

it('recordSignIn stores blank names as null on insert and update', async () => {
  const store = createUserStore(database)
  await expect(
    store.recordSignIn({ ...github, name: '' }, { createIfMissing: true }),
  ).resolves.toMatchObject({ displayName: null })
  await upsertGithubUser(database, github)
  await expect(
    store.recordSignIn({ ...github, name: ' \t ' }, { createIfMissing: false }),
  ).resolves.toMatchObject({ displayName: null })
  await expect(store.findAccess(22)).resolves.toMatchObject({
    user: { displayName: null },
  })
})
