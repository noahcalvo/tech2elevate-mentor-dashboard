import { recordAudit } from './audit'

import type { SchoolRole } from '../auth'
import type { Actor } from './actor'
import type { Database, Queryable } from './database'

export type Member = {
  userId: string
  githubLogin: string
  displayName: string | null
  role: SchoolRole
  lastSignInAt: Date | null
  addedAt: Date
}

export class MemberNotFoundError extends Error {}
export class LastAdminError extends Error {}

const selectMembers = `SELECT m.user_id AS "userId", u.github_login AS "githubLogin",
       u.display_name AS "displayName", m.role, u.last_sign_in_at AS "lastSignInAt",
       m.added_at AS "addedAt"
     FROM school_memberships m JOIN users u ON u.id = m.user_id
     WHERE m.school_id = $1`

async function getMember(q: Queryable, schoolId: string, userId: string) {
  const { rows } = await q.query<Member>(
    `${selectMembers} AND m.user_id = $2`,
    [schoolId, userId],
  )
  if (!rows[0]) throw new MemberNotFoundError()
  return rows[0]
}

async function lockMembershipForChange(
  q: Queryable,
  schoolId: string,
  userId: string,
  nextRole: SchoolRole | null,
) {
  // Lock all memberships in a consistent order, not just the current admins.
  // After waiting, PostgreSQL returns the current versions of changed rows.
  const { rows } = await q.query<{ userId: string; role: SchoolRole }>(
    `SELECT user_id AS "userId", role FROM school_memberships
     WHERE school_id = $1 ORDER BY user_id FOR UPDATE`,
    [schoolId],
  )
  const member = rows.find((row) => row.userId === userId)
  if (!member) throw new MemberNotFoundError()
  const hasOtherAdmin = rows.some(
    (row) => row.userId !== userId && row.role === 'admin',
  )
  if (nextRole !== 'admin' && !hasOtherAdmin) throw new LastAdminError()
  return { role: member.role }
}

export function createMembershipStore(db: Database) {
  return {
    async listMembers(schoolId: string): Promise<Member[]> {
      const { rows } = await db.query<Member>(
        `${selectMembers} ORDER BY m.role, lower(COALESCE(u.display_name, u.github_login)), m.user_id`,
        [schoolId],
      )
      return rows
    },

    async changeRole(
      actor: Actor,
      schoolId: string,
      userId: string,
      role: SchoolRole,
    ): Promise<Member> {
      return db.transaction(async (q) => {
        const before = await lockMembershipForChange(q, schoolId, userId, role)
        await q.query(
          'UPDATE school_memberships SET role = $3 WHERE school_id = $1 AND user_id = $2',
          [schoolId, userId, role],
        )
        await recordAudit(
          q,
          actor,
          { schoolId, subjectUserId: userId },
          'membership.role_changed',
          before,
          { role },
        )
        return getMember(q, schoolId, userId)
      })
    },

    async removeMember(
      actor: Actor,
      schoolId: string,
      userId: string,
    ): Promise<void> {
      await db.transaction(async (q) => {
        const before = await lockMembershipForChange(q, schoolId, userId, null)
        await q.query(
          'DELETE FROM school_memberships WHERE school_id = $1 AND user_id = $2',
          [schoolId, userId],
        )
        await recordAudit(
          q,
          actor,
          { schoolId, subjectUserId: userId },
          'membership.removed',
          before,
          null,
        )
      })
    },
  }
}
