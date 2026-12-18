/** @jest-environment node */
import { PGlite } from '@electric-sql/pglite'

import {
  createMembershipStore,
  LastAdminError,
  MemberNotFoundError,
} from '@/server/storage/memberships'
import { insertSampleSchools, readMigrations } from './migrations'

import type { SchoolRole } from '@/server/auth'
import type { GithubUser } from '@/server/github/users'

let pg: PGlite
let store: ReturnType<typeof createMembershipStore>
const actor = { id: 'manager', name: 'Sample Manager' }
const schoolId = 'school-maple'
const admin = { githubId: 10, login: 'example-admin', name: 'Zane Example' }
const mentor = { githubId: 20, login: 'ada-example', name: '  ' }

beforeEach(async () => {
  pg = new PGlite()
  for (const migration of await readMigrations()) await pg.exec(migration.sql)
  await insertSampleSchools(pg)
  store = createMembershipStore({
    query: (sql, params) => pg.query(sql, params),
    transaction: (operation) =>
      pg.transaction((tx) =>
        operation({ query: (sql, params) => tx.query(sql, params) }),
      ),
  })
})

afterEach(async () => {
  await pg.close()
})

async function seedMember(
  school: string,
  github: GithubUser,
  role: SchoolRole,
) {
  const userId = github.login
  const displayName = github.name?.trim() || null
  await pg.query(
    'INSERT INTO users (id, github_id, github_login, display_name) VALUES ($1, $2, $1, $3) ON CONFLICT DO NOTHING',
    [userId, github.githubId, displayName],
  )
  const {
    rows: [{ addedAt }],
  } = await pg.query<{ addedAt: Date }>(
    'INSERT INTO school_memberships (user_id, school_id, role, added_by_id) VALUES ($1, $2, $3, $4) RETURNING added_at AS "addedAt"',
    [userId, school, role, actor.id],
  )
  return {
    userId,
    githubLogin: github.login,
    displayName,
    role,
    lastSignInAt: null,
    addedAt,
  }
}

it('lists, re-roles and removes members with audit rows', async () => {
  const first = await seedMember(schoolId, admin, 'admin')
  await seedMember('school-lake', admin, 'mentor')
  const bob = await seedMember(
    schoolId,
    {
      githubId: 30,
      login: 'aaa-example',
      name: 'bob Example',
    },
    'mentor',
  )
  const added = await seedMember(schoolId, mentor, 'mentor')
  expect(await store.listMembers(schoolId)).toEqual([first, added, bob])
  expect(
    await store.changeRole(actor, schoolId, added.userId, 'admin'),
  ).toEqual({ ...added, role: 'admin' })
  await store.removeMember(actor, schoolId, added.userId)
  expect(await store.listMembers(schoolId)).toEqual([first, bob])

  const { rows } = await pg.query(
    `SELECT school_id, actor_id, actor_name, student_id, action, before_value, after_value
     FROM audit_events WHERE subject_user_id = $1 ORDER BY id`,
    [added.userId],
  )
  expect(rows).toEqual([
    {
      school_id: schoolId,
      actor_id: actor.id,
      actor_name: actor.name,
      student_id: null,
      action: 'membership.role_changed',
      before_value: { role: 'mentor' },
      after_value: { role: 'admin' },
    },
    {
      school_id: schoolId,
      actor_id: actor.id,
      actor_name: actor.name,
      student_id: null,
      action: 'membership.removed',
      before_value: { role: 'admin' },
      after_value: null,
    },
  ])
})

it('refuses to demote or remove the last admin, including self', async () => {
  const first = await seedMember(schoolId, admin, 'admin')
  const second = await seedMember(schoolId, mentor, 'admin')
  const self = { id: first.userId, name: 'Zane Example' }
  await store.changeRole(self, schoolId, second.userId, 'mentor')
  await expect(
    store.changeRole(self, schoolId, self.id, 'mentor'),
  ).rejects.toThrow(LastAdminError)
  await expect(store.removeMember(self, schoolId, self.id)).rejects.toThrow(
    LastAdminError,
  )
  expect(
    (await store.listMembers(schoolId)).filter(({ role }) => role === 'admin'),
  ).toEqual([first])
  expect(
    (await pg.query('SELECT action FROM audit_events ORDER BY id')).rows,
  ).toEqual([{ action: 'membership.role_changed' }])
})

it('does not change or remove a user who is only a member of another school', async () => {
  const member = await seedMember('school-lake', admin, 'admin')
  await expect(
    store.changeRole(actor, schoolId, member.userId, 'mentor'),
  ).rejects.toThrow(MemberNotFoundError)
  await expect(
    store.removeMember(actor, schoolId, member.userId),
  ).rejects.toThrow(MemberNotFoundError)
  expect(await store.listMembers('school-lake')).toEqual([member])
})
