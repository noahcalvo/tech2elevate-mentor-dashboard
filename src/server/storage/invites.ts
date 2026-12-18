import { createInviteToken, hashInviteToken } from '../invites/tokens'
import { recordAudit } from './audit'
import { upsertGithubUser } from './users'

import type { SchoolRole } from '../auth'
import type { GithubUser } from '../github/users'
import type { Actor } from './actor'
import type { Database, Queryable } from './database'

export const INVITE_LIFETIME_DAYS = 7

export type PendingInvite = {
  id: string
  schoolId: string
  role: SchoolRole
  createdById: string
  createdByName: string
  createdAt: Date
  expiresAt: Date
}

type ValidInvite = Pick<PendingInvite, 'id' | 'schoolId' | 'role'> & {
  schoolName: string
}
type InviteRow = Omit<PendingInvite, 'createdByName'>

export class InviteNotFoundError extends Error {}
export class InviteNotValidError extends Error {}

const pending =
  'accepted_at IS NULL AND cancelled_at IS NULL AND expires_at > now()'
const inviteColumns = `i.id, i.school_id AS "schoolId", i.role, i.created_by_id AS "createdById",
  i.created_at AS "createdAt", i.expires_at AS "expiresAt"`

/** Use the caller's transaction so a new school and its admin invite commit together. */
export async function insertInvite(
  q: Queryable,
  actor: Actor,
  schoolId: string,
  role: SchoolRole,
): Promise<{ invite: PendingInvite; token: string }> {
  const { token, hash } = createInviteToken()
  const {
    rows: [row],
  } = await q.query<InviteRow>(
    `INSERT INTO invites AS i (school_id, role, token_hash, created_by_id, expires_at)
     VALUES ($1, $2, $3, $4, now() + $5 * interval '24 hours')
     RETURNING ${inviteColumns}`,
    [schoolId, role, hash, actor.id, INVITE_LIFETIME_DAYS],
  )
  const invite: PendingInvite = { ...row, createdByName: actor.name }
  await recordAudit(
    q,
    actor,
    { schoolId, inviteId: invite.id },
    'invite.created',
    null,
    invite,
  )
  return { invite, token }
}

export function createInviteStore(db: Database) {
  return {
    createInvite(actor: Actor, schoolId: string, role: SchoolRole) {
      return db.transaction((q) => insertInvite(q, actor, schoolId, role))
    },

    async listPendingInvites(schoolId: string): Promise<PendingInvite[]> {
      const { rows } = await db.query<PendingInvite>(
        `SELECT ${inviteColumns}, COALESCE(NULLIF(trim(u.display_name), ''), u.github_login, i.created_by_id) AS "createdByName"
         FROM invites i LEFT JOIN users u ON u.id = i.created_by_id
         WHERE i.school_id = $1 AND ${pending} ORDER BY i.created_at DESC, i.id`,
        [schoolId],
      )
      return rows
    },

    async cancelInvite(
      actor: Actor,
      schoolId: string,
      inviteId: string,
    ): Promise<void> {
      await db.transaction(async (q) => {
        const {
          rows: [row],
        } = await q.query<{ cancelledAt: Date }>(
          `UPDATE invites SET cancelled_at = now(), cancelled_by_id = $3
           WHERE id = $1 AND school_id = $2 AND ${pending}
           RETURNING cancelled_at AS "cancelledAt"`,
          [inviteId, schoolId, actor.id],
        )
        if (!row) throw new InviteNotFoundError()
        await recordAudit(
          q,
          actor,
          { schoolId, inviteId },
          'invite.cancelled',
          null,
          row,
        )
      })
    },

    async findValidInvite(token: string): Promise<ValidInvite | null> {
      const hash = hashInviteToken(token)
      if (!hash) return null
      const { rows } = await db.query<ValidInvite>(
        `SELECT i.id, i.school_id AS "schoolId", s.name AS "schoolName", i.role
         FROM invites i JOIN schools s ON s.id = i.school_id
         WHERE i.token_hash = $1 AND ${pending}`,
        [hash],
      )
      return rows[0] ?? null
    },

    async acceptInvite(
      token: string,
      github: GithubUser,
    ): Promise<{ schoolId: string; alreadyMember: boolean }> {
      const hash = hashInviteToken(token)
      if (!hash) throw new InviteNotValidError()

      return db.transaction(async (q) => {
        const {
          rows: [invite],
        } = await q.query<InviteRow>(
          `SELECT ${inviteColumns} FROM invites i WHERE i.token_hash = $1 AND ${pending} FOR UPDATE`,
          [hash],
        )
        if (!invite) throw new InviteNotValidError()

        const { id: inviteId, schoolId, role, createdById } = invite
        const userId = await upsertGithubUser(q, github)
        const { rows: memberships } = await q.query(
          `INSERT INTO school_memberships (user_id, school_id, role, added_by_id)
           VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, school_id) DO NOTHING RETURNING user_id`,
          [userId, schoolId, role, createdById],
        )
        if (!memberships.length) return { schoolId, alreadyMember: true }

        const {
          rows: [accepted],
        } = await q.query<{ acceptedAt: Date }>(
          `UPDATE invites SET accepted_at = clock_timestamp(), accepted_by_user_id = $2
           WHERE id = $1 AND expires_at > clock_timestamp() RETURNING accepted_at AS "acceptedAt"`,
          [inviteId, userId],
        )
        if (!accepted) throw new InviteNotValidError()

        const actor = { id: userId, name: github.name?.trim() || github.login }
        const subject = { schoolId, subjectUserId: userId }
        await recordAudit(
          q,
          actor,
          { ...subject, inviteId },
          'invite.accepted',
          null,
          accepted,
        )
        await recordAudit(q, actor, subject, 'membership.added', null, { role })
        return { schoolId, alreadyMember: false }
      })
    },
  }
}
