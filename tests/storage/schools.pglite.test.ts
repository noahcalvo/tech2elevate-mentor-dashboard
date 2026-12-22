/** @jest-environment node */
import { PGlite } from '@electric-sql/pglite'

import { lessons } from '../../src/features/curriculum/lessons'
import {
  createSchoolStore,
  InvalidLessonError,
  SchoolConflictError,
  SchoolNameConflictError,
  SchoolNotFoundError,
} from '../../src/server/storage/schools'
import { createStudentStore } from '../../src/server/storage/students'
import { insertSampleSchools, readMigrations } from './migrations'

import type { Database } from '../../src/server/storage/database'

describe('PostgreSQL school storage', () => {
  let postgres: PGlite
  let database: Database
  const mentor = { id: 'mentor-a', name: 'Mentor A' }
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

  const auditEvents = async () =>
    (
      await postgres.query(
        `SELECT actor_id, actor_name, school_id, action, before_value, after_value
         FROM audit_events ORDER BY id`,
      )
    ).rows

  it('creates a school and an admin invite without assigning a membership', async () => {
    const store = createSchoolStore(database)
    const { school, adminInvite } = await store.createSchool(
      mentor,
      'Pine Ridge',
    )
    expect(school).toEqual({
      id: expect.any(String),
      name: 'Pine Ridge',
      currentLessonId: 'week-1',
    })
    await expect(store.schoolExists(school.id)).resolves.toBe(true)
    await expect(store.schoolExists('missing-school')).resolves.toBe(false)
    expect(adminInvite.invite).toMatchObject({
      schoolId: school.id,
      role: 'admin',
    })
    const { rows: memberships } = await postgres.query(
      'SELECT user_id FROM school_memberships WHERE school_id = $1',
      [school.id],
    )
    expect(memberships).toEqual([])
    const { rows } = await postgres.query(
      `SELECT actor_id, school_id, subject_user_id, action, before_value, after_value FROM audit_events WHERE action = 'school.created'`,
    )
    expect(rows).toEqual([
      {
        actor_id: mentor.id,
        school_id: school.id,
        subject_user_id: null,
        action: 'school.created',
        before_value: null,
        after_value: school,
      },
    ])
  })

  it('rolls back the school when the admin invite insert fails', async () => {
    await postgres.exec(`ALTER TABLE invites ADD CHECK (role <> 'admin')`)
    const store = createSchoolStore(database)
    await expect(
      store.createSchool(mentor, 'Pine Ridge'),
    ).rejects.toMatchObject({ code: '23514' })
    expect(
      (await postgres.query('SELECT name FROM schools ORDER BY name')).rows,
    ).toEqual([{ name: 'Lakeside' }, { name: 'Maple Grove' }])
    expect((await postgres.query('SELECT id FROM users')).rows).toEqual([])
    expect((await postgres.query('SELECT id FROM audit_events')).rows).toEqual(
      [],
    )
  })

  it('refuses a duplicate school name case-insensitively', async () => {
    const store = createSchoolStore(database)
    await expect(store.createSchool(mentor, 'maple grove')).rejects.toThrow(
      SchoolNameConflictError,
    )
    expect((await postgres.query('SELECT id FROM users')).rows).toEqual([])
  })

  it('summaries count admins and non-archived students', async () => {
    const schoolStore = createSchoolStore(database)
    const { school } = await schoolStore.createSchool(mentor, 'Pine Ridge')
    await postgres.query(
      `INSERT INTO users (id, github_id, github_login) VALUES ('sample-admin', 4401, 'sample-admin')`,
    )
    await postgres.query(
      `INSERT INTO school_memberships (user_id, school_id, role, added_by_id)
       VALUES ('sample-admin', 'school-lake', 'mentor', $1), ('sample-admin', $2, 'admin', $1)`,
      [mentor.id, school.id],
    )
    await postgres.query(
      `INSERT INTO students (id, name, mentor_name, archived, school_id) VALUES
       ('one', 'Student One', 'Example', false, $1),
       ('two', 'Student Two', 'Example', false, $1),
       ('three', 'Student Three', 'Example', true, $1)`,
      [school.id],
    )
    expect(await schoolStore.listSchoolSummaries()).toEqual([
      { id: 'school-lake', name: 'Lakeside', adminCount: 0, studentCount: 0 },
      {
        id: 'school-maple',
        name: 'Maple Grove',
        adminCount: 0,
        studentCount: 0,
      },
      { id: school.id, name: 'Pine Ridge', adminCount: 1, studentCount: 2 },
    ])
  })

  it('lists the schools by name, all starting at week 1', async () => {
    const schools = await createSchoolStore(database).listSchools(bothSchools)
    expect(schools).toEqual([
      { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-1' },
      { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-1' },
    ])
  })

  it('keeps school listings and progress inside the scope', async () => {
    const store = createSchoolStore(database)
    const scope = new Set(['school-maple'])
    expect((await store.listSchools(scope)).map(({ id }) => id)).toEqual([
      'school-maple',
    ])
    await expect(store.listSchools(new Set())).resolves.toEqual([])
    await expect(store.listProgressRows(scope, 'school-lake')).rejects.toThrow(
      SchoolNotFoundError,
    )
  })

  it('does not read school details outside the scope', async () => {
    const store = createSchoolStore(database)
    const scope = new Set(['school-maple'])

    await expect(store.getSchool(scope, 'school-lake')).resolves.toBeNull()
    await expect(store.getSchool(scope, 'school-maple')).resolves.toEqual({
      id: 'school-maple',
      name: 'Maple Grove',
      currentLessonId: 'week-1',
    })
  })

  it('does not change the active week or attribution outside the scope', async () => {
    const store = createSchoolStore(database)
    const scope = new Set(['school-maple'])
    const schoolRow = () =>
      postgres.query('SELECT * FROM schools WHERE id = $1', ['school-lake'])
    const before = (await schoolRow()).rows

    await expect(
      store.setCurrentLesson(mentor, scope, 'school-lake', 'week-2', 'week-1'),
    ).rejects.toThrow(SchoolNotFoundError)
    expect((await schoolRow()).rows).toEqual(before)
    expect(await auditEvents()).toEqual([])
  })

  it('moves a school to a new week and records who did it', async () => {
    const store = createSchoolStore(database)

    const school = await store.setCurrentLesson(
      mentor,
      bothSchools,
      'school-maple',
      'week-2',
      'week-1',
    )

    expect(school).toEqual({
      id: 'school-maple',
      name: 'Maple Grove',
      currentLessonId: 'week-2',
    })
    expect(await store.getSchool(bothSchools, 'school-maple')).toEqual(school)
    expect(await store.getSchool(bothSchools, 'school-lake')).toMatchObject({
      currentLessonId: 'week-1',
    })
    const recorded = await postgres.query(
      `SELECT current_lesson_updated_by_id AS id,
              current_lesson_updated_by_name AS name,
              current_lesson_updated_at IS NOT NULL AS dated
       FROM schools WHERE id = 'school-maple'`,
    )
    expect(recorded.rows).toEqual([
      { id: 'mentor-a', name: 'Mentor A', dated: true },
    ])
    expect(await auditEvents()).toEqual([
      {
        actor_id: 'mentor-a',
        actor_name: 'Mentor A',
        school_id: 'school-maple',
        action: 'school.week_changed',
        before_value: { currentLessonId: 'week-1' },
        after_value: { currentLessonId: 'week-2' },
      },
    ])
  })

  it('records nothing when the school is already on the chosen week', async () => {
    const store = createSchoolStore(database)
    const other = { id: 'mentor-b', name: 'Mentor B' }
    await store.setCurrentLesson(
      mentor,
      bothSchools,
      'school-maple',
      'week-2',
      'week-1',
    )
    const schoolRows = async () =>
      (await postgres.query('SELECT * FROM schools ORDER BY id')).rows
    const before = { schools: await schoolRows(), events: await auditEvents() }

    await expect(
      store.setCurrentLesson(
        other,
        bothSchools,
        'school-maple',
        'week-2',
        'week-2',
      ),
    ).resolves.toEqual({
      id: 'school-maple',
      name: 'Maple Grove',
      currentLessonId: 'week-2',
    })

    expect({
      schools: await schoolRows(),
      events: await auditEvents(),
    }).toEqual(before)
  })

  it('keeps the current week when the audit insert fails', async () => {
    await postgres.exec(
      `ALTER TABLE audit_events ADD CHECK (action <> 'school.week_changed')`,
    )
    const schoolRows = async () =>
      (await postgres.query('SELECT * FROM schools ORDER BY id')).rows
    const before = await schoolRows()

    await expect(
      createSchoolStore(database).setCurrentLesson(
        mentor,
        bothSchools,
        'school-maple',
        'week-2',
        'week-1',
      ),
    ).rejects.toMatchObject({ code: '23514' })

    expect(await schoolRows()).toEqual(before)
  })

  it('rejects a stale move and keeps the current week', async () => {
    const store = createSchoolStore(database)
    await store.setCurrentLesson(
      mentor,
      bothSchools,
      'school-maple',
      'week-2',
      'week-1',
    )

    await expect(
      store.setCurrentLesson(
        mentor,
        bothSchools,
        'school-maple',
        'week-3',
        'week-1',
      ),
    ).rejects.toThrow(SchoolConflictError)

    expect(await store.getSchool(bothSchools, 'school-maple')).toMatchObject({
      currentLessonId: 'week-2',
    })
    expect(await auditEvents()).toHaveLength(1)
  })

  it('rejects an unknown lesson or school', async () => {
    const store = createSchoolStore(database)

    await expect(
      store.setCurrentLesson(
        mentor,
        bothSchools,
        'school-maple',
        'week-9',
        'week-1',
      ),
    ).rejects.toThrow(InvalidLessonError)
    await expect(
      store.setCurrentLesson(
        mentor,
        new Set(['nowhere']),
        'nowhere',
        'week-2',
        'week-1',
      ),
    ).rejects.toThrow(SchoolNotFoundError)
    expect(await store.getSchool(new Set(['nowhere']), 'nowhere')).toBeNull()
    expect(await auditEvents()).toEqual([])
  })

  it("lists only a school's active students and their reviews", async () => {
    const students = createStudentStore(database)
    const create = (name: string, schoolId: 'school-maple' | 'school-lake') =>
      students.createStudent(mentor, bothSchools, {
        name,
        mentorName: 'Mentor A',
        schoolId,
      })
    const avery = await create('Avery Example', 'school-maple')
    const archived = await create('Casey Example', 'school-maple')
    const elsewhere = await create('Riley Example', 'school-lake')
    const review = {
      deliverables: Object.fromEntries(
        lessons[0].deliverables.map(({ id }) => [id, 'present' as const]),
      ),
      understanding: 'confident' as const,
    }
    for (const student of [avery, archived, elsewhere]) {
      await students.saveLessonReview(
        mentor,
        bothSchools,
        student.id,
        'week-1',
        review,
        null,
      )
    }
    await students.archiveStudent(mentor, bothSchools, archived.id)

    const rows = await createSchoolStore(database).listProgressRows(
      bothSchools,
      'school-maple',
    )

    expect(rows.students).toEqual([{ id: avery.id, name: 'Avery Example' }])
    expect(rows.reviews).toEqual([
      {
        studentId: avery.id,
        lessonId: 'week-1',
        deliverables: expect.any(Object),
      },
    ])
  })
})
