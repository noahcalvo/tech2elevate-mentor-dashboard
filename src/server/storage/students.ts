import { randomUUID } from 'node:crypto'

import { lessons } from '@/features/curriculum/lessons'
import {
  nextStepLimit,
  normalizeNextStep,
} from '@/features/students/review/types'
import { recordAudit } from './audit'

import type { DeliverableState } from '@/features/curriculum/progress'
import type { Actor } from './actor'
import type { Database, Queryable } from './database'
import type { SchoolScope } from './scope'
import { SchoolNotFoundError } from './schools'

type Student = {
  id: string
  name: string
  mentorName: string
  schoolId: string
  archived: boolean
}
type StudentDetails = Pick<Student, 'name' | 'mentorName' | 'schoolId'>
const studentColumns =
  'id, name, mentor_name AS "mentorName", school_id AS "schoolId", archived'
export type LessonReview = {
  deliverables: Record<string, DeliverableState>
  understanding:
    'not_yet_assessed' | 'needs_support' | 'developing' | 'confident'
  // Missing means "leave it as it is": pages loaded before Next step existed
  // don't send it, and must not clear it.
  nextStep?: string | null
}
type SavedLessonReview = Omit<LessonReview, 'nextStep'> & {
  nextStep: string | null
}
// Audit values never hold the Next step text, only that it changed, so a
// future retention rule can delete the text from the review row alone.
type AuditedLessonReview = Omit<LessonReview, 'nextStep'> & {
  lessonId: string
  nextStepChanged?: true
}
type AuditEvent = {
  actorId: string
  actorName: string
  action: string
  before: Student | AuditedLessonReview | null
  after: Student | AuditedLessonReview
  createdAt: Date
}

export class StudentNotFoundError extends Error {}
export class InvalidReviewError extends Error {}
export class ReviewConflictError extends Error {}
export class StudentConflictError extends Error {}

function sameReview(
  current: SavedLessonReview | null,
  expected: LessonReview | null,
  compareNextStep: boolean,
) {
  if (!current || !expected) return current === expected
  if (!expected.deliverables || typeof expected.deliverables !== 'object') {
    return false
  }
  const keys = Object.keys(current.deliverables)
  return (
    (!compareNextStep || current.nextStep === (expected.nextStep || null)) &&
    current.understanding === expected.understanding &&
    keys.length === Object.keys(expected.deliverables).length &&
    keys.every(
      (key) => current.deliverables[key] === expected.deliverables[key],
    )
  )
}

async function lockAnyStudent(
  transaction: Queryable,
  scope: SchoolScope,
  id: string,
) {
  const result = await transaction.query<Student>(
    `SELECT ${studentColumns} FROM students WHERE id = $1 FOR UPDATE`,
    [id],
  )
  const student = result.rows[0]
  if (!student || !scope.has(student.schoolId)) {
    throw new StudentNotFoundError('Student not found')
  }
  return student
}

async function lockStudent(
  transaction: Queryable,
  scope: SchoolScope,
  id: string,
) {
  const student = await lockAnyStudent(transaction, scope, id)
  if (student.archived) throw new StudentNotFoundError('Student not found')
  return student
}

async function requireSchool(
  transaction: Queryable,
  scope: SchoolScope,
  id: string,
) {
  if (!scope.has(id)) throw new SchoolNotFoundError('School not found')
  const result = await transaction.query(
    'SELECT 1 FROM schools WHERE id = $1',
    [id],
  )
  if (!result.rows.length) throw new SchoolNotFoundError('School not found')
}

export function createStudentStore(database: Database) {
  return {
    async createStudent(
      actor: Actor,
      scope: SchoolScope,
      input: StudentDetails,
    ) {
      const student: Student = { id: randomUUID(), ...input, archived: false }
      return database.transaction(async (transaction) => {
        await requireSchool(transaction, scope, student.schoolId)
        await transaction.query(
          'INSERT INTO students (id, name, mentor_name, school_id) VALUES ($1, $2, $3, $4)',
          [student.id, student.name, student.mentorName, student.schoolId],
        )
        await recordAudit(
          transaction,
          actor,
          { studentId: student.id },
          'student.created',
          null,
          student,
        )
        return student
      })
    },

    async updateStudent(
      actor: Actor,
      scope: SchoolScope,
      id: string,
      input: StudentDetails,
      expected: StudentDetails,
    ) {
      return database.transaction(async (transaction) => {
        const before = await lockStudent(transaction, scope, id)
        await requireSchool(transaction, scope, input.schoolId)
        if (
          !expected ||
          before.name !== expected.name ||
          before.mentorName !== expected.mentorName ||
          before.schoolId !== expected.schoolId
        ) {
          throw new StudentConflictError('Student changed since it was loaded')
        }
        const after = { ...before, ...input }
        await transaction.query(
          'UPDATE students SET name = $1, mentor_name = $2, school_id = $3 WHERE id = $4',
          [after.name, after.mentorName, after.schoolId, id],
        )
        await recordAudit(
          transaction,
          actor,
          { studentId: id },
          'student.updated',
          before,
          after,
        )
        return after
      })
    },

    async archiveStudent(actor: Actor, scope: SchoolScope, id: string) {
      return database.transaction(async (transaction) => {
        const before = await lockStudent(transaction, scope, id)
        const after = { ...before, archived: true }
        await transaction.query(
          'UPDATE students SET archived = true WHERE id = $1',
          [id],
        )
        await recordAudit(
          transaction,
          actor,
          { studentId: id },
          'student.archived',
          before,
          after,
        )
        return after
      })
    },

    async restoreStudent(actor: Actor, scope: SchoolScope, id: string) {
      return database.transaction(async (transaction) => {
        const before = await lockAnyStudent(transaction, scope, id)
        if (!before.archived) {
          throw new StudentConflictError('Student is already active')
        }
        const after = { ...before, archived: false }
        await transaction.query(
          'UPDATE students SET archived = false WHERE id = $1',
          [id],
        )
        await recordAudit(
          transaction,
          actor,
          { studentId: id },
          'student.restored',
          before,
          after,
        )
        return after
      })
    },

    async saveLessonReview(
      actor: Actor,
      scope: SchoolScope,
      studentId: string,
      lessonId: string,
      review: LessonReview,
      expected: LessonReview | null,
    ) {
      const lesson = lessons.find((item) => item.id === lessonId)
      const validStates = ['not_yet_checked', 'present', 'not_yet_complete']
      const validUnderstanding = [
        'not_yet_assessed',
        'needs_support',
        'developing',
        'confident',
      ]
      if (
        !lesson ||
        !review ||
        expected === undefined ||
        !review.deliverables ||
        !validUnderstanding.includes(review.understanding) ||
        Object.keys(review.deliverables).length !==
          lesson.deliverables.length ||
        lesson.deliverables.some(
          (item) => !validStates.includes(review.deliverables[item.id]),
        )
      ) {
        throw new InvalidReviewError('Invalid lesson review')
      }
      const sendsNextStep = review.nextStep !== undefined
      const isNextStep = (value: unknown) =>
        value === null || typeof value === 'string'
      const nextStep =
        typeof review.nextStep === 'string'
          ? normalizeNextStep(review.nextStep)
          : null
      if (
        sendsNextStep &&
        (!isNextStep(review.nextStep) ||
          (nextStep?.length ?? 0) > nextStepLimit ||
          (expected !== null &&
            (typeof expected !== 'object' || !isNextStep(expected.nextStep))))
      ) {
        throw new InvalidReviewError('Invalid lesson review')
      }

      return database.transaction(async (transaction) => {
        await lockStudent(transaction, scope, studentId)
        const existing = await transaction.query<SavedLessonReview>(
          'SELECT deliverables, understanding, next_step AS "nextStep" FROM lesson_reviews WHERE student_id = $1 AND lesson_id = $2',
          [studentId, lessonId],
        )
        const current = existing.rows[0] ?? null
        if (!sameReview(current, expected, sendsNextStep)) {
          throw new ReviewConflictError('Review changed since it was loaded')
        }
        await transaction.query(
          `INSERT INTO lesson_reviews (student_id, lesson_id, deliverables, understanding, next_step)
           VALUES ($1, $2, $3::jsonb, $4, $5)
           ON CONFLICT (student_id, lesson_id) DO UPDATE SET deliverables = EXCLUDED.deliverables, understanding = EXCLUDED.understanding,
             next_step = CASE WHEN $6::boolean THEN EXCLUDED.next_step ELSE lesson_reviews.next_step END`,
          [
            studentId,
            lessonId,
            JSON.stringify(review.deliverables),
            review.understanding,
            nextStep,
            sendsNextStep,
          ],
        )
        const saved: SavedLessonReview = {
          deliverables: review.deliverables,
          understanding: review.understanding,
          nextStep: sendsNextStep ? nextStep : (current?.nextStep ?? null),
        }
        const before: AuditedLessonReview | null = current
          ? {
              deliverables: current.deliverables,
              understanding: current.understanding,
              lessonId,
            }
          : null
        const after: AuditedLessonReview = {
          deliverables: saved.deliverables,
          understanding: saved.understanding,
          lessonId,
        }
        if (saved.nextStep !== (current?.nextStep ?? null)) {
          after.nextStepChanged = true
        }
        await recordAudit(
          transaction,
          actor,
          { studentId },
          'lesson.reviewed',
          before,
          after,
        )
        return saved
      })
    },

    async getLessonReview(
      scope: SchoolScope,
      studentId: string,
      lessonId: string,
    ) {
      const result = await database.query<SavedLessonReview>(
        `SELECT r.deliverables, r.understanding, r.next_step AS "nextStep"
         FROM lesson_reviews r JOIN students s ON s.id = r.student_id
         WHERE r.student_id = $1 AND r.lesson_id = $2 AND s.school_id = ANY($3::text[])`,
        [studentId, lessonId, [...scope]],
      )
      return result.rows[0] ?? null
    },

    async listStudents(scope: SchoolScope) {
      const result = await database.query<Student>(
        `SELECT ${studentColumns} FROM students
         WHERE NOT archived AND school_id = ANY($1::text[]) ORDER BY created_at, id`,
        [[...scope]],
      )
      return result.rows
    },

    async listArchivedStudents(scope: SchoolScope, schoolId?: string) {
      if (schoolId !== undefined && !scope.has(schoolId)) {
        throw new SchoolNotFoundError('School not found')
      }
      const result = await database.query<Student>(
        `SELECT ${studentColumns} FROM students
         WHERE archived AND school_id = ANY($1::text[]) ORDER BY name, id`,
        [schoolId === undefined ? [...scope] : [schoolId]],
      )
      return result.rows
    },

    async getStudent(scope: SchoolScope, id: string) {
      const result = await database.query<Student>(
        `SELECT ${studentColumns} FROM students
         WHERE id = $1 AND NOT archived AND school_id = ANY($2::text[])`,
        [id, [...scope]],
      )
      return result.rows[0] ?? null
    },

    async listReviews(scope: SchoolScope, studentId: string) {
      const result = await database.query<
        SavedLessonReview & { lessonId: string; hasReview: boolean }
      >(
        `SELECT r.lesson_id AS "lessonId", r.deliverables, r.understanding, r.next_step AS "nextStep",
                r.student_id IS NOT NULL AS "hasReview"
         FROM students s LEFT JOIN lesson_reviews r ON r.student_id = s.id
         WHERE s.id = $1 AND s.school_id = ANY($2::text[])
         ORDER BY r.lesson_id`,
        [studentId, [...scope]],
      )
      if (result.rows.length === 0) return null
      return result.rows.flatMap(({ hasReview, ...review }) =>
        hasReview ? [review] : [],
      )
    },

    async listAudit(scope: SchoolScope, studentId: string) {
      const result = await database.query<AuditEvent & { hasEvent: boolean }>(
        `SELECT a.actor_id AS "actorId", a.actor_name AS "actorName", a.action,
                a.before_value AS "before", a.after_value AS "after", a.created_at AS "createdAt",
                a.id IS NOT NULL AS "hasEvent"
         FROM students s LEFT JOIN audit_events a ON a.student_id = s.id
         WHERE s.id = $1 AND s.school_id = ANY($2::text[])
         ORDER BY a.id`,
        [studentId, [...scope]],
      )
      if (result.rows.length === 0) return null
      return result.rows.flatMap(({ hasEvent, ...event }) =>
        hasEvent ? [event] : [],
      )
    },
  }
}
