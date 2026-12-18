/** @jest-environment node */
import { PGlite } from '@electric-sql/pglite'
import { lessons } from '../../src/features/curriculum/lessons'
import {
  createSchoolStore,
  SchoolNotFoundError,
} from '../../src/server/storage/schools'
import { createStudentStore } from '../../src/server/storage/students'
import { insertSampleSchools, readMigrations } from './migrations'
import type { Database } from '../../src/server/storage/database'

describe('roster storage', () => {
  let postgres: PGlite
  let database: Database
  let avery: string
  let noah: string
  const mentor = { id: 'mentor', name: 'Mentor' }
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
    const students = createStudentStore(database)
    const create = (name: string, schoolId: 'school-maple' | 'school-lake') =>
      students.createStudent(mentor, bothSchools, {
        name,
        mentorName: 'Mentor',
        schoolId,
      })
    avery = (await create('Avery Chen', 'school-maple')).id
    const archived = (await create('Maya Thompson', 'school-maple')).id
    noah = (await create('Noah Patel', 'school-lake')).id
    await createSchoolStore(database).setCurrentLesson(
      mentor,
      bothSchools,
      'school-maple',
      'week-4',
      'week-1',
    )
    for (const [id, lesson] of [
      [avery, 'week-3'],
      [avery, 'week-4'],
      [archived, 'week-4'],
      [noah, 'week-1'],
    ]) {
      const deliverables = Object.fromEntries(
        lessons
          .find((item) => item.id === lesson)!
          .deliverables.map((item) => [item.id, 'present' as const]),
      )
      const review = { deliverables, understanding: 'confident' as const }
      await students.saveLessonReview(
        mentor,
        bothSchools,
        id,
        lesson,
        review,
        null,
      )
    }
    await students.archiveStudent(mentor, bothSchools, archived)
  })
  afterEach(async () => {
    await postgres.close()
  })

  it('all-schools roster returns only scoped schools', async () => {
    const store = createSchoolStore(database)
    const scope = new Set(['school-maple'])
    const rows = await store.listRosterRows(scope, {})
    expect(rows.schools.map(({ id }) => id)).toEqual(['school-maple'])
    expect(rows.students.map(({ id }) => id)).toEqual([avery])
    expect(rows.reviews.map(({ studentId }) => studentId)).toEqual([avery])
    await expect(
      store.listRosterRows(scope, { schoolId: 'school-lake' }),
    ).rejects.toThrow(SchoolNotFoundError)
    await expect(store.listRosterRows(new Set(), {})).resolves.toEqual({
      schools: [],
      students: [],
      reviews: [],
    })
  })

  it("returns active students with only their school's current-week review", async () => {
    const rows = await createSchoolStore(database).listRosterRows(
      bothSchools,
      {},
    )
    expect(rows.schools.map(({ id }) => id)).toEqual(
      expect.arrayContaining(['school-maple', 'school-lake']),
    )
    expect(rows.students.map((s) => s.id).sort()).toEqual([avery, noah].sort())
    expect(rows.reviews).toEqual(
      expect.arrayContaining([
        {
          studentId: avery,
          lessonId: 'week-4',
          deliverables: {
            'week-4-product-list': 'present',
            'week-4-render-products': 'present',
            'week-4-replace-hardcoded-cards': 'present',
          },
          understanding: 'confident',
        },
        {
          studentId: noah,
          lessonId: 'week-1',
          deliverables: { 'week-1-live-preview': 'present' },
          understanding: 'confident',
        },
      ]),
    )
    expect(rows.reviews).toHaveLength(2)
  })
  it('filters by school', async () => {
    const rows = await createSchoolStore(database).listRosterRows(bothSchools, {
      schoolId: 'school-maple',
    })
    expect(rows.students.map((s) => s.id)).toEqual([avery])
    expect(rows.reviews.map((r) => r.studentId)).toEqual([avery])
    expect(rows.schools.map(({ id }) => id)).toEqual(
      expect.arrayContaining(['school-maple', 'school-lake']),
    )
  })
  it('rejects a filter for a school that does not exist', async () => {
    await expect(
      createSchoolStore(database).listRosterRows(new Set(['nowhere']), {
        schoolId: 'nowhere',
      }),
    ).rejects.toThrow(SchoolNotFoundError)
  })
  it('returns reviews for a requested lesson instead', async () => {
    const rows = await createSchoolStore(database).listRosterRows(bothSchools, {
      lessonId: 'week-3',
    })
    expect(rows.reviews).toEqual([
      {
        studentId: avery,
        lessonId: 'week-3',
        deliverables: {
          'week-3-styled-products': 'present',
          'week-3-cart-section': 'present',
        },
        understanding: 'confident',
      },
    ])
  })
})
