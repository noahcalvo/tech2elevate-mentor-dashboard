/** @jest-environment node */
import { PGlite } from '@electric-sql/pglite'

import {
  createStudentStore,
  StudentConflictError,
  StudentNotFoundError,
} from '../../src/server/storage/students'
import { insertSampleSchools, readMigrations } from './migrations'
import { SchoolNotFoundError } from '../../src/server/storage/schools'

import type { Database } from '../../src/server/storage/database'

describe('PostgreSQL student storage', () => {
  let postgres: PGlite
  let database: Database
  const bothSchools = new Set(['school-maple', 'school-lake'])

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

  it('scoped student reads and writes ignore students outside the scope', async () => {
    const store = createStudentStore(database)
    const actor = { id: 'mentor-a', name: 'Mentor A' }
    const scope = new Set(['school-maple'])
    const local = {
      schoolId: 'school-maple',
      name: 'Local Example',
      mentorName: 'Mentor',
    }
    const other = {
      schoolId: 'school-lake',
      name: 'Other Example',
      mentorName: 'Mentor',
    }
    const review = {
      understanding: 'confident' as const,
      deliverables: { 'week-1-live-preview': 'present' as const },
    }
    const localStudent = await store.createStudent(actor, bothSchools, local)
    const otherStudent = await store.createStudent(actor, bothSchools, other)
    await store.saveLessonReview(
      actor,
      bothSchools,
      otherStudent.id,
      'week-1',
      review,
      null,
    )

    expect(await store.listStudents(scope)).toEqual([localStudent])
    expect(await store.listStudents(new Set())).toEqual([])
    expect(await store.getStudent(scope, otherStudent.id)).toBeNull()
    expect(
      await store.getLessonReview(scope, otherStudent.id, 'week-1'),
    ).toBeNull()
    expect(await store.listReviews(scope, otherStudent.id)).toBeNull()
    expect(await store.listAudit(scope, otherStudent.id)).toBeNull()
    await expect(store.createStudent(actor, scope, other)).rejects.toThrow(
      SchoolNotFoundError,
    )
    await expect(
      store.updateStudent(actor, scope, otherStudent.id, local, local),
    ).rejects.toThrow(StudentNotFoundError)
    await expect(
      store.updateStudent(actor, scope, localStudent.id, other, local),
    ).rejects.toThrow(SchoolNotFoundError)
    await expect(
      store.archiveStudent(actor, scope, otherStudent.id),
    ).rejects.toThrow(StudentNotFoundError)
    await expect(
      store.saveLessonReview(
        actor,
        scope,
        otherStudent.id,
        'week-1',
        review,
        null,
      ),
    ).rejects.toThrow(StudentNotFoundError)
    expect(await store.getStudent(bothSchools, otherStudent.id)).toEqual(
      otherStudent,
    )
    expect(await store.listAudit(bothSchools, otherStudent.id)).toHaveLength(2)
  })

  it('refuses to create or move a student to an unknown school', async () => {
    const store = createStudentStore(database)
    const actor = { id: 'mentor-a', name: 'Mentor A' }
    const baseline = {
      name: 'Student',
      mentorName: 'Mentor',
      schoolId: 'school-maple',
    }
    const unknown = { ...baseline, schoolId: 'unknown-school' }
    const scope = new Set([...bothSchools, unknown.schoolId])
    await expect(store.createStudent(actor, scope, unknown)).rejects.toThrow(
      SchoolNotFoundError,
    )
    const auditCount = await postgres.query(
      'SELECT count(*)::int AS count FROM audit_events',
    )
    expect(auditCount.rows).toEqual([{ count: 0 }])
    const student = await store.createStudent(actor, scope, baseline)
    await expect(
      store.updateStudent(actor, scope, student.id, unknown, baseline),
    ).rejects.toThrow(SchoolNotFoundError)
    expect(await store.getStudent(scope, student.id)).toEqual(student)
    expect(await store.listAudit(scope, student.id)).toHaveLength(1)
  })

  it('creates a student at their school with an attributed audit event', async () => {
    const store = createStudentStore(database)
    const student = await store.createStudent(
      { id: 'mentor-a', name: 'Mentor A' },
      bothSchools,
      {
        name: 'Test Student',
        mentorName: 'Test Mentor',
        schoolId: 'school-maple',
      },
    )

    const stored = {
      id: student.id,
      name: 'Test Student',
      mentorName: 'Test Mentor',
      schoolId: 'school-maple',
      archived: false,
    }
    expect(student).toEqual(stored)
    expect(await store.listStudents(bothSchools)).toEqual([stored])
    expect(await store.getStudent(bothSchools, student.id)).toEqual(stored)
    expect(await store.listAudit(bothSchools, student.id)).toMatchObject([
      {
        actorId: 'mentor-a',
        actorName: 'Mentor A',
        action: 'student.created',
        after: { schoolId: 'school-maple' },
      },
    ])
  })

  it('rolls back a student when its audit insert fails', async () => {
    const store = createStudentStore(database)

    await expect(
      store.createStudent({ id: '', name: 'Mentor A' }, bothSchools, {
        name: 'Test Student',
        mentorName: 'Test Mentor',
        schoolId: 'school-maple',
      }),
    ).rejects.toThrow()
    expect(await store.listStudents(bothSchools)).toEqual([])
  })

  it('updates and archives a student with the actual editor and before/after history', async () => {
    const store = createStudentStore(database)
    const student = await store.createStudent(
      { id: 'mentor-a', name: 'Mentor A' },
      bothSchools,
      {
        name: 'Test Student',
        mentorName: 'Mentor A',
        schoolId: 'school-maple',
      },
    )

    await store.updateStudent(
      { id: 'mentor-b', name: 'Mentor B' },
      bothSchools,
      student.id,
      {
        name: 'Updated Student',
        mentorName: 'Mentor B',
        schoolId: 'school-lake',
      },
      {
        name: 'Test Student',
        mentorName: 'Mentor A',
        schoolId: 'school-maple',
      },
    )
    expect(await store.listStudents(bothSchools)).toEqual([
      {
        id: student.id,
        name: 'Updated Student',
        mentorName: 'Mentor B',
        schoolId: 'school-lake',
        archived: false,
      },
    ])
    await store.archiveStudent(
      { id: 'mentor-b', name: 'Mentor B' },
      bothSchools,
      student.id,
    )
    expect(await store.listStudents(bothSchools)).toEqual([])
    expect(await store.listAudit(bothSchools, student.id)).toMatchObject([
      { actorId: 'mentor-a', action: 'student.created' },
      {
        actorId: 'mentor-b',
        action: 'student.updated',
        before: { name: 'Test Student', schoolId: 'school-maple' },
        after: {
          name: 'Updated Student',
          mentorName: 'Mentor B',
          schoolId: 'school-lake',
        },
      },
      {
        actorId: 'mentor-b',
        action: 'student.archived',
        before: { archived: false },
        after: { archived: true },
      },
    ])
  })

  it('rejects stale student details without overwriting the newer edit or auditing a failed write', async () => {
    const store = createStudentStore(database)
    const actor = { id: 'mentor-a', name: 'Mentor A' }
    const baseline = {
      name: 'Test Student',
      mentorName: 'Mentor A',
      schoolId: 'school-maple' as const,
    }
    const student = await store.createStudent(actor, bothSchools, baseline)
    const newer = { ...baseline, name: 'Updated Student' }
    await store.updateStudent(actor, bothSchools, student.id, newer, baseline)

    await expect(
      store.updateStudent(
        { id: 'mentor-b', name: 'Mentor B' },
        bothSchools,
        student.id,
        { ...baseline, mentorName: 'Mentor B' },
        baseline,
      ),
    ).rejects.toThrow('Student changed')
    expect(await store.getStudent(bothSchools, student.id)).toMatchObject(newer)
    expect(await store.listAudit(bothSchools, student.id)).toHaveLength(2)
  })

  it('rejects an edit loaded before the student moved to another school', async () => {
    const store = createStudentStore(database)
    const actor = { id: 'mentor-a', name: 'Mentor A' }
    const baseline = {
      name: 'Test Student',
      mentorName: 'Mentor A',
      schoolId: 'school-maple' as const,
    }
    const student = await store.createStudent(actor, bothSchools, baseline)
    const moved = { ...baseline, schoolId: 'school-lake' as const }
    await store.updateStudent(actor, bothSchools, student.id, moved, baseline)

    await expect(
      store.updateStudent(
        { id: 'mentor-b', name: 'Mentor B' },
        bothSchools,
        student.id,
        { ...baseline, name: 'Renamed Student' },
        baseline,
      ),
    ).rejects.toThrow(StudentConflictError)
    expect(await store.getStudent(bothSchools, student.id)).toMatchObject(moved)
    expect(await store.listAudit(bothSchools, student.id)).toHaveLength(2)
  })

  it('saves a lesson review with the substitute mentor attributed', async () => {
    const store = createStudentStore(database)
    const student = await store.createStudent(
      { id: 'mentor-a', name: 'Mentor A' },
      bothSchools,
      {
        name: 'Test Student',
        mentorName: 'Mentor A',
        schoolId: 'school-maple',
      },
    )
    const review = {
      deliverables: { 'week-1-live-preview': 'present' as const },
      understanding: 'developing' as const,
    }

    await store.saveLessonReview(
      { id: 'mentor-b', name: 'Mentor B' },
      bothSchools,
      student.id,
      'week-1',
      review,
      null,
    )
    expect(
      await store.getLessonReview(bothSchools, student.id, 'week-1'),
    ).toEqual(review)
    expect(await store.listAudit(bothSchools, student.id)).toMatchObject([
      { action: 'student.created' },
      {
        actorId: 'mentor-b',
        action: 'lesson.reviewed',
        after: { ...review, lessonId: 'week-1' },
      },
    ])

    const changed = { ...review, understanding: 'confident' as const }
    await store.saveLessonReview(
      { id: 'mentor-a', name: 'Mentor A' },
      bothSchools,
      student.id,
      'week-1',
      changed,
      review,
    )
    expect(await store.listAudit(bothSchools, student.id)).toMatchObject([
      {},
      {},
      {
        before: { ...review, lessonId: 'week-1' },
        after: { ...changed, lessonId: 'week-1' },
      },
    ])
    await expect(
      store.saveLessonReview(
        { id: '', name: 'Mentor A' },
        bothSchools,
        student.id,
        'week-1',
        review,
        changed,
      ),
    ).rejects.toThrow()
    expect(
      await store.getLessonReview(bothSchools, student.id, 'week-1'),
    ).toEqual(changed)
    expect(await store.listAudit(bothSchools, student.id)).toHaveLength(3)
  })

  it('loads one active student and their reviews, excluding archived records', async () => {
    const store = createStudentStore(database)
    const actor = { id: 'mentor-a', name: 'Mentor A' }
    const student = await store.createStudent(actor, bothSchools, {
      name: 'Test Student',
      mentorName: 'Test Mentor',
      schoolId: 'school-maple',
    })
    const review = {
      deliverables: { 'week-1-live-preview': 'present' as const },
      understanding: 'confident' as const,
    }
    await store.saveLessonReview(
      actor,
      bothSchools,
      student.id,
      'week-1',
      review,
      null,
    )
    expect(await store.getStudent(bothSchools, student.id)).toEqual(student)
    expect(await store.listReviews(bothSchools, student.id)).toEqual([
      { lessonId: 'week-1', ...review },
    ])
    await store.archiveStudent(actor, bothSchools, student.id)
    expect(await store.getStudent(bothSchools, student.id)).toBeNull()
  })

  it('rejects invalid reviews and prevents edits to archived students', async () => {
    const store = createStudentStore(database)
    const actor = { id: 'mentor-a', name: 'Mentor A' }
    const student = await store.createStudent(actor, bothSchools, {
      name: 'Test Student',
      mentorName: 'Mentor A',
      schoolId: 'school-maple',
    })
    const invalid = {
      deliverables: { 'week-1-live-preview': 'invented' },
      understanding: 'confident',
    }
    await expect(
      store.saveLessonReview(
        actor,
        bothSchools,
        student.id,
        'week-1',
        invalid as never,
        null,
      ),
    ).rejects.toThrow('Invalid lesson review')
    expect(
      await store.getLessonReview(bothSchools, student.id, 'week-1'),
    ).toBeNull()
    await store.archiveStudent(actor, bothSchools, student.id)
    await expect(
      store.updateStudent(
        actor,
        bothSchools,
        student.id,
        { name: 'Updated', mentorName: 'Mentor A', schoolId: 'school-maple' },
        {
          name: 'Test Student',
          mentorName: 'Mentor A',
          schoolId: 'school-maple',
        },
      ),
    ).rejects.toThrow('Student not found')
    expect(await store.listAudit(bothSchools, student.id)).toHaveLength(2)
  })

  it('rejects a stale mentor review without changing the saved review or audit', async () => {
    const store = createStudentStore(database)
    const actor = { id: 'mentor-a', name: 'Mentor A' }
    const substitute = { id: 'mentor-b', name: 'Mentor B' }
    const student = await store.createStudent(actor, bothSchools, {
      name: 'Test Student',
      mentorName: 'Mentor A',
      schoolId: 'school-maple',
    })
    const first = {
      deliverables: { 'week-1-live-preview': 'present' as const },
      understanding: 'developing' as const,
    }
    const stale = {
      deliverables: { 'week-1-live-preview': 'not_yet_checked' as const },
      understanding: 'needs_support' as const,
    }
    await store.saveLessonReview(
      substitute,
      bothSchools,
      student.id,
      'week-1',
      first,
      null,
    )
    await expect(
      store.saveLessonReview(
        actor,
        bothSchools,
        student.id,
        'week-1',
        stale,
        null,
      ),
    ).rejects.toThrow('Review changed')
    expect(
      await store.getLessonReview(bothSchools, student.id, 'week-1'),
    ).toEqual(first)
    expect(await store.listAudit(bothSchools, student.id)).toHaveLength(2)
    await store.saveLessonReview(
      actor,
      bothSchools,
      student.id,
      'week-1',
      stale,
      first,
    )
    expect(
      await store.getLessonReview(bothSchools, student.id, 'week-1'),
    ).toEqual(stale)
  })

  describe('restoring an archived student', () => {
    const archiver = { id: 'mentor-a', name: 'Mentor A' }
    const restorer = { id: 'mentor-b', name: 'Mentor B' }
    const review = {
      deliverables: { 'week-1-live-preview': 'present' as const },
      understanding: 'confident' as const,
    }

    async function archivedStudent(name: string, schoolId: string) {
      const store = createStudentStore(database)
      const student = await store.createStudent(archiver, bothSchools, {
        name,
        mentorName: 'Mentor A',
        schoolId,
      })
      await store.saveLessonReview(
        archiver,
        bothSchools,
        student.id,
        'week-1',
        review,
        null,
      )
      await store.archiveStudent(archiver, bothSchools, student.id)
      return student
    }

    it('lists only archived students in scope, by name, for all schools or one', async () => {
      const store = createStudentStore(database)
      const second = await archivedStudent('Zuri Example', 'school-maple')
      const first = await archivedStudent('Ari Example', 'school-maple')
      const lake = await archivedStudent('Lake Example', 'school-lake')
      const active = await store.createStudent(archiver, bothSchools, {
        name: 'Active Example',
        mentorName: 'Mentor A',
        schoolId: 'school-maple',
      })
      const maple = new Set(['school-maple'])

      expect(await store.listArchivedStudents(maple)).toEqual([
        { ...first, archived: true },
        { ...second, archived: true },
      ])
      expect(
        (await store.listArchivedStudents(bothSchools)).map(({ id }) => id),
      ).toEqual([first.id, lake.id, second.id])
      expect(
        (await store.listArchivedStudents(bothSchools, 'school-lake')).map(
          ({ id }) => id,
        ),
      ).toEqual([lake.id])
      expect(await store.listArchivedStudents(new Set())).toEqual([])
      await expect(
        store.listArchivedStudents(maple, 'school-lake'),
      ).rejects.toThrow(SchoolNotFoundError)
      expect(await store.listStudents(bothSchools)).toEqual([active])
    })

    it('returns the student to the active list with reviews and history intact', async () => {
      const store = createStudentStore(database)
      const student = await archivedStudent('Ari Example', 'school-maple')
      const history = await store.listAudit(bothSchools, student.id)

      expect(
        await store.restoreStudent(
          restorer,
          new Set(['school-maple']),
          student.id,
        ),
      ).toEqual(student)

      expect(await store.listStudents(bothSchools)).toEqual([student])
      expect(await store.listArchivedStudents(bothSchools)).toEqual([])
      expect(await store.listReviews(bothSchools, student.id)).toEqual([
        { lessonId: 'week-1', ...review },
      ])
      const audit = await store.listAudit(bothSchools, student.id)
      expect(audit?.slice(0, -1)).toEqual(history)
      expect(audit?.at(-1)).toMatchObject({
        actorId: 'mentor-b',
        actorName: 'Mentor B',
        action: 'student.restored',
        before: { archived: true },
        after: { archived: false },
      })
    })

    it('reports a conflict without a second audit event when the student is already active', async () => {
      const store = createStudentStore(database)
      const student = await archivedStudent('Ari Example', 'school-maple')
      await store.restoreStudent(restorer, bothSchools, student.id)
      const history = await store.listAudit(bothSchools, student.id)

      await expect(
        store.restoreStudent(archiver, bothSchools, student.id),
      ).rejects.toThrow(StudentConflictError)
      expect(await store.listAudit(bothSchools, student.id)).toEqual(history)
    })

    it("treats another school's student, archived or active, and unknown IDs as not found", async () => {
      const store = createStudentStore(database)
      const archived = await archivedStudent('Lake Example', 'school-lake')
      const active = await store.createStudent(archiver, bothSchools, {
        name: 'Active Example',
        mentorName: 'Mentor A',
        schoolId: 'school-lake',
      })
      for (const id of [archived.id, active.id, 'unknown-student']) {
        await expect(
          store.restoreStudent(restorer, new Set(['school-maple']), id),
        ).rejects.toThrow(StudentNotFoundError)
      }
      expect(await store.getStudent(bothSchools, archived.id)).toBeNull()
      expect(await store.listAudit(bothSchools, archived.id)).toHaveLength(3)
    })

    it('keeps the student archived when the audit insert fails', async () => {
      const store = createStudentStore(database)
      const student = await archivedStudent('Ari Example', 'school-maple')
      await expect(
        store.restoreStudent(
          { id: '', name: 'Mentor B' },
          bothSchools,
          student.id,
        ),
      ).rejects.toThrow()
      expect(await store.getStudent(bothSchools, student.id)).toBeNull()
      expect(await store.listAudit(bothSchools, student.id)).toHaveLength(3)
    })
  })
})
