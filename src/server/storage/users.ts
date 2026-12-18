import type { SchoolRole } from '../auth'
import type { GithubUser } from '../github/users'
import type { Database, Queryable } from './database'

export type User = {
  id: string
  githubId: number
  githubLogin: string
  displayName: string | null
}

export type SchoolMembership = { schoolId: string; role: SchoolRole }

type UserRow = {
  id: string
  github_id: string | number
  github_login: string
  display_name: string | null
}

type AccessRow = UserRow &
  ({ school_id: string; role: SchoolRole } | { school_id: null; role: null })

function fromUserRow(row: UserRow): User {
  return {
    id: row.id,
    githubId: Number(row.github_id),
    githubLogin: row.github_login,
    displayName: row.display_name,
  }
}

export async function upsertGithubUser(
  q: Queryable,
  github: GithubUser,
): Promise<string> {
  const { rows } = await q.query<{ id: string }>(
    `INSERT INTO users (github_id, github_login, display_name)
     VALUES ($1, $2, $3)
     ON CONFLICT (github_id) DO UPDATE
     SET github_login = EXCLUDED.github_login,
         display_name = EXCLUDED.display_name,
         updated_at = now()
     RETURNING id`,
    [github.githubId, github.login, github.name?.trim() || null],
  )
  return rows[0].id
}

export function createUserStore(db: Database) {
  return {
    async findAccess(
      githubId: number,
    ): Promise<{ user: User; memberships: SchoolMembership[] } | null> {
      const { rows } = await db.query<AccessRow>(
        `SELECT u.id, u.github_id, u.github_login, u.display_name, m.school_id, m.role
         FROM users u
         LEFT JOIN school_memberships m ON m.user_id = u.id
         WHERE u.github_id = $1`,
        [githubId],
      )
      if (!rows.length) return null

      const memberships: SchoolMembership[] = []
      for (const row of rows) {
        if (row.school_id !== null) {
          memberships.push({ schoolId: row.school_id, role: row.role })
        }
      }
      return { user: fromUserRow(rows[0]), memberships }
    },

    async recordSignIn(
      github: GithubUser,
      { createIfMissing }: { createIfMissing: boolean },
    ): Promise<User | null> {
      const sql = createIfMissing
        ? `INSERT INTO users (github_id, github_login, display_name, last_sign_in_at)
           VALUES ($1, $2, $3, now())
           ON CONFLICT (github_id) DO UPDATE
           SET github_login = EXCLUDED.github_login,
               display_name = EXCLUDED.display_name,
               last_sign_in_at = now(), updated_at = now()
           RETURNING id, github_id, github_login, display_name`
        : `UPDATE users
           SET github_login = $2, display_name = $3,
               last_sign_in_at = now(), updated_at = now()
           WHERE github_id = $1
           RETURNING id, github_id, github_login, display_name`

      const { rows } = await db.query<UserRow>(sql, [
        github.githubId,
        github.login,
        github.name?.trim() || null,
      ])
      return rows[0] ? fromUserRow(rows[0]) : null
    },
  }
}
