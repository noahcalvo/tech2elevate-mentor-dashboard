import { weekNumber } from '@/features/curriculum/lessons'
import { recordAudit } from './audit'
import { insertInvite } from './invites'

import type { DeliverableState } from '@/features/curriculum/progress'
import type { UnderstandingState } from '@/features/curriculum/understanding'
import type { Actor } from './actor'
import type { Database, Queryable } from './database'
import type { SchoolScope } from './scope'

export type School = { id: string; name: string; currentLessonId: string }
export type SchoolSummary = {
  id: string
  name: string
  adminCount: number
  studentCount: number
}
export type RosterRows = {
  schools: School[]
  students: {
    id: string
    name: string
    mentorName: string
    schoolId: string
  }[]
  reviews: {
    studentId: string
    lessonId: string
    deliverables: Record<string, DeliverableState>
    understanding: UnderstandingState
  }[]
}
export type ProgressRows = {
  students: { id: string; name: string }[]
  reviews: {
    studentId: string
    lessonId: string
    deliverables: Record<string, DeliverableState>
  }[]
}

export class SchoolNotFoundError extends Error {}
export class SchoolConflictError extends Error {}
export class SchoolNameConflictError extends Error {}
export class InvalidLessonError extends Error {}

const schoolColumns = 'id, name, current_lesson_id AS "currentLessonId"'

async function lockSchool(
  transaction: Queryable,
  scope: SchoolScope,
  id: string,
) {
  const result = await transaction.query<School>(
    `SELECT ${schoolColumns} FROM schools WHERE id = $1 AND id = ANY($2::text[]) FOR UPDATE`,
    [id, [...scope]],
  )
  if (!result.rows[0]) throw new SchoolNotFoundError('School not found')
  return result.rows[0]
}

export function createSchoolStore(database: Database) {
  return {
    async schoolExists(id: string): Promise<boolean> {
      const { rows } = await database.query(
        'SELECT 1 FROM schools WHERE id = $1',
        [id],
      )
      return rows.length > 0
    },

    async createSchool(actor: Actor, name: string) {
      try {
        return await database.transaction(async (q) => {
          const {
            rows: [school],
          } = await q.query<School>(
            `INSERT INTO schools (name) VALUES ($1) RETURNING ${schoolColumns}`,
            [name],
          )
          await recordAudit(
            q,
            actor,
            { schoolId: school.id },
            'school.created',
            null,
            school,
          )
          const adminInvite = await insertInvite(q, actor, school.id, 'admin')
          return { school, adminInvite }
        })
      } catch (error) {
        if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          error.code === '23505' &&
          'constraint' in error &&
          error.constraint === 'schools_name_lower_idx'
        ) {
          throw new SchoolNameConflictError()
        }
        throw error
      }
    },

    async listSchoolSummaries(): Promise<SchoolSummary[]> {
      const { rows } = await database.query<SchoolSummary>(
        `SELECT c.id, c.name,
           (SELECT count(*)::int FROM school_memberships m WHERE m.school_id = c.id AND m.role = 'admin') AS "adminCount",
           (SELECT count(*)::int FROM students s WHERE s.school_id = c.id AND NOT s.archived) AS "studentCount"
         FROM schools c ORDER BY c.name, c.id`,
      )
      return rows
    },

    async listSchools(scope: SchoolScope) {
      const result = await database.query<School>(
        `SELECT ${schoolColumns} FROM schools WHERE id = ANY($1::text[]) ORDER BY name, id`,
        [[...scope]],
      )
      return result.rows
    },

    async getSchool(scope: SchoolScope, id: string) {
      const result = await database.query<School>(
        `SELECT ${schoolColumns} FROM schools WHERE id = $1 AND id = ANY($2::text[])`,
        [id, [...scope]],
      )
      return result.rows[0] ?? null
    },

    async setCurrentLesson(
      actor: Actor,
      scope: SchoolScope,
      id: string,
      lessonId: string,
      expectedLessonId: string,
    ) {
      return database.transaction(async (transaction) => {
        const before = await lockSchool(transaction, scope, id)
        if (weekNumber(lessonId) === undefined) {
          throw new InvalidLessonError('Invalid lesson')
        }
        if (before.currentLessonId !== expectedLessonId) {
          throw new SchoolConflictError('School changed since it was loaded')
        }
        if (before.currentLessonId === lessonId) return before
        await transaction.query(
          `UPDATE schools
           SET current_lesson_id = $1,
               current_lesson_updated_by_id = $2,
               current_lesson_updated_by_name = $3,
               current_lesson_updated_at = now()
           WHERE id = $4`,
          [lessonId, actor.id, actor.name, id],
        )
        await recordAudit(
          transaction,
          actor,
          { schoolId: id },
          'school.week_changed',
          { currentLessonId: before.currentLessonId },
          { currentLessonId: lessonId },
        )
        return { ...before, currentLessonId: lessonId }
      })
    },

    async listProgressRows(
      scope: SchoolScope,
      schoolId: string,
    ): Promise<ProgressRows> {
      if (!scope.has(schoolId))
        throw new SchoolNotFoundError('School not found')
      const students = await database.query<{ id: string; name: string }>(
        'SELECT id, name FROM students WHERE school_id = $1 AND NOT archived ORDER BY name, id',
        [schoolId],
      )
      const reviews = await database.query<ProgressRows['reviews'][number]>(
        `SELECT r.student_id AS "studentId", r.lesson_id AS "lessonId", r.deliverables
         FROM lesson_reviews r
         JOIN students s ON s.id = r.student_id
         WHERE s.school_id = $1 AND NOT s.archived
         ORDER BY r.student_id, r.lesson_id`,
        [schoolId],
      )
      return { students: students.rows, reviews: reviews.rows }
    },

    async listRosterRows(
      scope: SchoolScope,
      options: { schoolId?: string; lessonId?: string },
    ): Promise<RosterRows> {
      if (options.schoolId !== undefined && !scope.has(options.schoolId)) {
        throw new SchoolNotFoundError('School not found')
      }
      const schoolIds = [...scope]
      const result = await database.query<{
        schoolId: string
        schoolName: string
        currentLessonId: string
        studentId: string | null
        studentName: string | null
        mentorName: string | null
      }>(
        `SELECT c.id AS "schoolId", c.name AS "schoolName", c.current_lesson_id AS "currentLessonId",
                s.id AS "studentId", s.name AS "studentName", s.mentor_name AS "mentorName"
         FROM schools c LEFT JOIN students s ON s.school_id = c.id AND NOT s.archived
           AND ($1::text IS NULL OR c.id = $1)
         WHERE c.id = ANY($2::text[])
         ORDER BY c.name, c.id, s.name, s.id`,
        [options.schoolId ?? null, schoolIds],
      )
      if (
        options.schoolId !== undefined &&
        !result.rows.some((row) => row.schoolId === options.schoolId)
      ) {
        throw new SchoolNotFoundError('School not found')
      }
      const reviews = await database.query<RosterRows['reviews'][number]>(
        `SELECT r.student_id AS "studentId", r.lesson_id AS "lessonId", r.deliverables, r.understanding
         FROM lesson_reviews r JOIN students s ON s.id = r.student_id
         JOIN schools c ON c.id = s.school_id
         WHERE NOT s.archived AND ($1::text IS NULL OR s.school_id = $1)
           AND r.lesson_id = COALESCE($2::text, c.current_lesson_id)
           AND s.school_id = ANY($3::text[])
         ORDER BY r.student_id, r.lesson_id`,
        [options.schoolId ?? null, options.lessonId ?? null, schoolIds],
      )
      const schools = new Map<string, School>()
      const students: RosterRows['students'] = []
      for (const row of result.rows) {
        schools.set(row.schoolId, {
          id: row.schoolId,
          name: row.schoolName,
          currentLessonId: row.currentLessonId,
        })
        if (
          row.studentId !== null &&
          row.studentName !== null &&
          row.mentorName !== null
        ) {
          students.push({
            id: row.studentId,
            name: row.studentName,
            mentorName: row.mentorName,
            schoolId: row.schoolId,
          })
        }
      }
      return { schools: [...schools.values()], students, reviews: reviews.rows }
    },
  }
}
