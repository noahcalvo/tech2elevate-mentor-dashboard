/** @jest-environment node */
import { randomUUID } from 'node:crypto'

import { Pool } from 'pg'

import { createPostgresDatabase } from '../../src/server/storage/postgres'
import {
  createStudentStore,
  ReviewConflictError,
  StudentConflictError,
} from '../../src/server/storage/students'
import { insertSampleSchools, readMigrations } from './migrations'

it('migrates an empty schema, persists reviews across reconnects and rolls back failed audits', async () => {
  const scope = new Set(['school-maple', 'school-lake'])
  const url = new URL(process.env.TEST_DATABASE_URL!)
  const schema = `test_${randomUUID().replaceAll('-', '')}`
  const admin = new Pool({
    connectionString: url.toString(),
    connectionTimeoutMillis: 5000,
  })
  try {
    await admin.query(`CREATE SCHEMA "${schema}"`)
  } finally {
    await admin.end()
  }
  url.searchParams.set('options', `-c search_path=${schema}`)
  const database = createPostgresDatabase(url.toString())
  let studentId = ''
  let savedNextStep = ''
  let savedReview = {
    deliverables: { 'week-1-live-preview': 'present' as const },
    understanding: 'developing' as 'developing' | 'confident' | 'needs_support',
  }
  try {
    for (const migration of await readMigrations()) {
      await database.query(migration.sql)
    }
    await insertSampleSchools(database)
    const store = createStudentStore(database)
    const student = await store.createStudent(
      { id: 'mentor-a', name: 'Mentor A' },
      scope,
      {
        name: 'Synthetic Student',
        mentorName: 'Mentor A',
        schoolId: 'school-maple',
      },
    )
    studentId = student.id
    await store.saveLessonReview(
      { id: 'mentor-b', name: 'Mentor B' },
      scope,
      student.id,
      'week-1',
      savedReview,
      null,
    )
    const candidates = [
      { ...savedReview, understanding: 'confident' as const },
      { ...savedReview, understanding: 'needs_support' as const },
    ]
    const outcomes = await Promise.allSettled(
      candidates.map((candidate) =>
        store.saveLessonReview(
          { id: 'mentor-c', name: 'Mentor C' },
          scope,
          student.id,
          'week-1',
          candidate,
          savedReview,
        ),
      ),
    )
    expect(
      outcomes.filter((outcome) => outcome.status === 'fulfilled'),
    ).toHaveLength(1)
    expect(
      outcomes.filter((outcome) => outcome.status === 'rejected'),
    ).toHaveLength(1)
    const rejected = outcomes.find((outcome) => outcome.status === 'rejected')
    expect(
      rejected && rejected.status === 'rejected' && rejected.reason,
    ).toBeInstanceOf(ReviewConflictError)
    savedReview =
      candidates[
        outcomes.findIndex((outcome) => outcome.status === 'fulfilled')
      ]
    const nextSteps = ['Add a footer.', 'Add a header.']
    const nextStepOutcomes = await Promise.allSettled(
      nextSteps.map((nextStep) =>
        store.saveLessonReview(
          { id: 'mentor-d', name: 'Mentor D' },
          scope,
          student.id,
          'week-1',
          { ...savedReview, nextStep },
          { ...savedReview, nextStep: null },
        ),
      ),
    )
    expect(
      nextStepOutcomes.filter((outcome) => outcome.status === 'fulfilled'),
    ).toHaveLength(1)
    expect(
      nextStepOutcomes.find((outcome) => outcome.status === 'rejected')?.reason,
    ).toBeInstanceOf(ReviewConflictError)
    savedNextStep =
      nextSteps[
        nextStepOutcomes.findIndex((outcome) => outcome.status === 'fulfilled')
      ]
    const baseline = {
      name: 'Concurrent Student',
      mentorName: 'Mentor A',
      schoolId: 'school-maple' as const,
    }
    const concurrentStudent = await store.createStudent(
      { id: 'mentor-a', name: 'Mentor A' },
      scope,
      baseline,
    )
    const studentCandidates = [
      { ...baseline, name: 'Revised Student' },
      { ...baseline, mentorName: 'Mentor B' },
    ]
    const studentOutcomes = await Promise.allSettled(
      studentCandidates.map((candidate) =>
        store.updateStudent(
          { id: 'mentor-b', name: 'Mentor B' },
          scope,
          concurrentStudent.id,
          candidate,
          baseline,
        ),
      ),
    )
    expect(
      studentOutcomes.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1)
    const studentRejection = studentOutcomes.find(
      (result) => result.status === 'rejected',
    )
    expect(
      studentRejection &&
        studentRejection.status === 'rejected' &&
        studentRejection.reason,
    ).toBeInstanceOf(StudentConflictError)
    const winner =
      studentCandidates[
        studentOutcomes.findIndex((result) => result.status === 'fulfilled')
      ]
    expect(await store.getStudent(scope, concurrentStudent.id)).toMatchObject(
      winner,
    )
    expect(await store.listAudit(scope, concurrentStudent.id)).toHaveLength(2)
    await store.archiveStudent(
      { id: 'mentor-a', name: 'Mentor A' },
      scope,
      concurrentStudent.id,
    )
    const restoreOutcomes = await Promise.allSettled(
      ['mentor-a', 'mentor-b'].map((id) =>
        store.restoreStudent({ id, name: id }, scope, concurrentStudent.id),
      ),
    )
    expect(
      restoreOutcomes.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1)
    const restoreRejection = restoreOutcomes.find(
      (result) => result.status === 'rejected',
    )
    expect(restoreRejection?.reason).toBeInstanceOf(StudentConflictError)
    expect(await store.listAudit(scope, concurrentStudent.id)).toHaveLength(4)
    await expect(
      store.updateStudent(
        { id: '', name: 'Mentor B' },
        scope,
        student.id,
        {
          name: 'Should Roll Back',
          mentorName: 'Mentor B',
          schoolId: 'school-lake',
        },
        {
          name: 'Synthetic Student',
          mentorName: 'Mentor A',
          schoolId: 'school-maple',
        },
      ),
    ).rejects.toThrow()
  } finally {
    await database.close()
  }
  const reconnected = createPostgresDatabase(url.toString())
  try {
    const store = createStudentStore(reconnected)
    expect(await store.getStudent(scope, studentId)).toMatchObject({
      name: 'Synthetic Student',
      mentorName: 'Mentor A',
      schoolId: 'school-maple',
    })
    expect(await store.getLessonReview(scope, studentId, 'week-1')).toEqual({
      ...savedReview,
      nextStep: savedNextStep,
    })
    expect(await store.listAudit(scope, studentId)).toMatchObject([
      { actorId: 'mentor-a', action: 'student.created' },
      {
        actorId: 'mentor-b',
        action: 'lesson.reviewed',
        after: { lessonId: 'week-1' },
      },
      {
        actorId: 'mentor-c',
        action: 'lesson.reviewed',
        after: { lessonId: 'week-1' },
      },
      {
        actorId: 'mentor-d',
        action: 'lesson.reviewed',
        after: { lessonId: 'week-1', nextStepChanged: true },
      },
    ])
  } finally {
    await reconnected.close()
  }
}, 30000)
