/** @jest-environment node */
import { createHash } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import {
  createInviteStore,
  InviteNotFoundError,
  InviteNotValidError,
} from '@/server/storage/invites'
import { insertSampleSchools, readMigrations } from './migrations'

let pg: PGlite
let store: ReturnType<typeof createInviteStore>
const schoolId = 'school-maple'
const otherSchool = 'school-lake'
const actor = { id: 'manager', name: 'Sample Manager' }
const github = { githubId: 51, login: 'sample-mentor', name: 'Sample Mentor' }
const create = () => store.createInvite(actor, schoolId, 'mentor')

beforeEach(async () => {
  pg = new PGlite()
  await pg.exec('CREATE ROLE app_runtime NOLOGIN')
  for (const migration of await readMigrations()) await pg.exec(migration.sql)
  await insertSampleSchools(pg)
  await pg.query(
    'INSERT INTO users (id, github_id, github_login, display_name) VALUES ($1, 101, $2, $3)',
    [actor.id, 'sample-manager', actor.name],
  )
  await pg.exec('SET ROLE app_runtime')
  store = createInviteStore({
    query: (sql, params) => pg.query(sql, params),
    transaction: (operation) =>
      pg.transaction((tx) =>
        operation({ query: (sql, params) => tx.query(sql, params) }),
      ),
  })
})

afterEach(async () => pg.close())

async function expire(id: string) {
  await pg.exec('RESET ROLE')
  await pg.query(
    "UPDATE invites SET expires_at = now() - interval '1 second' WHERE id = $1",
    [id],
  )
  await pg.exec('SET ROLE app_runtime')
}

it('stores only the token hash', async () => {
  const { invite, token } = await create()
  const row = (
    await pg.query(
      "SELECT invites.*, encode(token_hash, 'hex') AS fingerprint FROM invites",
    )
  ).rows[0]
  expect(row.fingerprint).toBe(createHash('sha256').update(token).digest('hex'))
  const { rows } = await pg.query('SELECT * FROM audit_events')
  expect(rows).toEqual([
    expect.objectContaining({
      action: 'invite.created',
      school_id: schoolId,
      invite_id: invite.id,
    }),
  ])
  expect(JSON.stringify({ row, rows })).not.toContain(token)
  expect(invite.expiresAt.getTime() - invite.createdAt.getTime()).toBe(
    7 * 86400000,
  )
})

it('lists only pending unexpired invites', async () => {
  const { invite } = await create()
  const expired = await create()
  const cancelled = await create()
  const used = await create()
  await store.createInvite(actor, otherSchool, 'admin')
  await expire(expired.invite.id)
  await store.cancelInvite(actor, schoolId, cancelled.invite.id)
  await store.acceptInvite(used.token, github)
  await expect(store.listPendingInvites(schoolId)).resolves.toEqual([
    { ...invite, createdByName: 'Sample Manager' },
  ])
})

it("cancels a pending invite and refuses another school's or a used one", async () => {
  const { invite, token } = await create()
  const used = await create()
  await store.acceptInvite(used.token, github)
  await expect(
    store.cancelInvite(actor, otherSchool, invite.id),
  ).rejects.toThrow(InviteNotFoundError)
  await expect(
    store.cancelInvite(actor, schoolId, used.invite.id),
  ).rejects.toThrow(InviteNotFoundError)
  await store.cancelInvite(actor, schoolId, invite.id)
  await expect(store.cancelInvite(actor, schoolId, invite.id)).rejects.toThrow(
    InviteNotFoundError,
  )
  await expect(store.findValidInvite(token)).resolves.toBeNull()
  expect(
    (
      await pg.query(
        "SELECT invite_id, school_id, actor_id FROM audit_events WHERE action = 'invite.cancelled'",
      )
    ).rows,
  ).toEqual([{ invite_id: invite.id, school_id: schoolId, actor_id: actor.id }])
})

it('accepts once: adds the membership, marks it used, audits it', async () => {
  const { invite, token } = await create()
  await expect(store.findValidInvite(token)).resolves.toEqual({
    id: invite.id,
    schoolId,
    schoolName: 'Maple Grove',
    role: 'mentor',
  })
  await expect(store.acceptInvite(token, github)).resolves.toEqual({
    schoolId,
    alreadyMember: false,
  })
  await expect(store.findValidInvite(token)).resolves.toBeNull()
  const membership = (
    await pg.query(
      'SELECT user_id, school_id, role, added_by_id FROM school_memberships',
    )
  ).rows[0]
  expect(membership).toEqual({
    user_id: expect.any(String),
    school_id: schoolId,
    role: 'mentor',
    added_by_id: actor.id,
  })
  expect(
    (
      await pg.query(
        'SELECT accepted_at, accepted_by_user_id FROM invites WHERE id = $1',
        [invite.id],
      )
    ).rows,
  ).toEqual([
    { accepted_at: expect.any(Date), accepted_by_user_id: membership.user_id },
  ])
  const { rows } = await pg.query(
    "SELECT action, actor_id, actor_name, school_id, invite_id, subject_user_id FROM audit_events WHERE action <> 'invite.created' ORDER BY id",
  )
  expect(rows).toEqual([
    {
      action: 'invite.accepted',
      actor_id: membership.user_id,
      actor_name: github.name,
      school_id: schoolId,
      invite_id: invite.id,
      subject_user_id: membership.user_id,
    },
    {
      action: 'membership.added',
      actor_id: membership.user_id,
      actor_name: github.name,
      school_id: schoolId,
      invite_id: null,
      subject_user_id: membership.user_id,
    },
  ])
})

it('refuses an expired, cancelled or used invite', async () => {
  const expired = await create()
  const cancelled = await create()
  const used = await create()
  await expire(expired.invite.id)
  await store.cancelInvite(actor, schoolId, cancelled.invite.id)
  await store.acceptInvite(used.token, github)
  for (const token of [
    'malformed',
    'a'.repeat(43),
    expired.token,
    cancelled.token,
    used.token,
  ]) {
    await expect(store.findValidInvite(token)).resolves.toBeNull()
    await expect(
      store.acceptInvite(token, { ...github, githubId: 52 }),
    ).rejects.toThrow(InviteNotValidError)
  }
  expect(
    (await pg.query('SELECT id FROM users WHERE github_id = 52')).rows,
  ).toEqual([])
})

it('keeps the invite when the user is already a member', async () => {
  const enrollment = await create()
  await store.acceptInvite(enrollment.token, github)
  const { invite, token } = await store.createInvite(actor, schoolId, 'admin')
  await expect(store.acceptInvite(token, github)).resolves.toEqual({
    schoolId,
    alreadyMember: true,
  })
  expect((await pg.query('SELECT role FROM school_memberships')).rows).toEqual([
    { role: 'mentor' },
  ])
  expect(
    (
      await pg.query('SELECT action FROM audit_events WHERE invite_id = $1', [
        invite.id,
      ])
    ).rows,
  ).toEqual([{ action: 'invite.created' }])
  await expect(
    store.acceptInvite(token, { ...github, githubId: 52 }),
  ).resolves.toEqual({ schoolId, alreadyMember: false })
})
