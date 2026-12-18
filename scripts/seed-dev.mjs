import { Client } from 'pg'

if (process.env.NODE_ENV === 'production') {
  console.error('Development seed is not allowed in production.')
  process.exit(1)
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required.')
  process.exit(1)
}

const client = new Client({ connectionString: process.env.DATABASE_URL })
try {
  await client.connect()
  await client.query('BEGIN', [])
  // Serialize seeders and prevent another writer from inserting between the check and seed.
  await client.query('LOCK TABLE schools IN EXCLUSIVE MODE', [])
  const existing = await client.query('SELECT 1 FROM schools LIMIT 1', [])
  if (existing.rowCount) throw new Error('schools already contains rows')

  const schools = []
  for (const name of ['Maple Grove', 'Lakeside']) {
    const result = await client.query(
      'INSERT INTO schools (name) VALUES ($1) RETURNING id',
      [name],
    )
    schools.push(result.rows[0].id)
  }
  for (let index = 0; index < 8; index += 1) {
    const student = await client.query(
      'INSERT INTO students (id, name, mentor_name, school_id) VALUES ($1, $2, $3, $4) RETURNING id',
      [
        `seed-student-${index + 1}`,
        `Student ${index + 1}`,
        'Sample Mentor',
        schools[index % 2],
      ],
    )
    if (index < 3) {
      await client.query(
        'INSERT INTO lesson_reviews (student_id, lesson_id, deliverables, understanding) VALUES ($1, $2, $3, $4)',
        [student.rows[0].id, 'week-1', '{}', 'developing'],
      )
    }
  }
  if (process.env.SEED_GITHUB_ID) {
    const user = await client.query(
      'INSERT INTO users (github_id, github_login) VALUES ($1, $2) RETURNING id',
      [process.env.SEED_GITHUB_ID, 'seed-admin'],
    )
    for (const school of schools) {
      await client.query(
        'INSERT INTO school_memberships (user_id, school_id, role, added_by_id) VALUES ($1, $2, $3, $4)',
        [user.rows[0].id, school, 'admin', user.rows[0].id],
      )
    }
  }
  await client.query('COMMIT', [])
  console.info('Development seed complete.')
} catch {
  try {
    await client.query('ROLLBACK', [])
  } catch {
    /* connection may have failed */
  }
  console.error('Development seed failed; no data was committed.')
  process.exitCode = 1
} finally {
  await client.end()
}
