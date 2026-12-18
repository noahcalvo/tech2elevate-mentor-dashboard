import { createHash, randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { Client } from 'pg'

import { migrateDatabase } from '../../scripts/migrations/run.mjs'
import { startFakeS3Server } from '../decks/fake-s3-server'
import {
  accounts,
  demoPdf,
  screenshotDeck,
  screenshotInviteToken,
  students,
} from './seed-data'

const baseURL = 'http://127.0.0.1:3100'
const bucket = 'e2e-decks'

async function startDatabase() {
  if (process.env.E2E_DATABASE_URL !== undefined) {
    const url = new URL(process.env.E2E_DATABASE_URL)
    const schema = `e2e_${randomBytes(8).toString('hex')}`
    const expectedDatabase = decodeURI(url.pathname.slice(1))
    if (!expectedDatabase)
      throw new Error('E2E_DATABASE_URL must name a disposable database')
    url.searchParams.set('options', `-c search_path=${schema}`)
    const client = new Client({ connectionString: url.href })
    await client.connect()
    return {
      url: url.href,
      client,
      expectedDatabase,
      schema,
      async close() {
        try {
          await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
        } finally {
          await client.end()
        }
      },
    }
  }

  // A new in-memory instance already isolates every local run. Use public
  // instead of depending on startup search_path options in the socket server.
  const db = await PGlite.create()
  const socket = new PGLiteSocketServer({
    db,
    host: '127.0.0.1',
    port: 0,
    maxConnections: 10,
  })
  try {
    await socket.start()
    const url = `postgresql://postgres@${socket.getServerConn()}/postgres?sslmode=disable`
    const client = new Client({ connectionString: url })
    await client.connect()
    return {
      url,
      client,
      expectedDatabase: 'postgres',
      schema: 'public',
      async close() {
        try {
          await client.end()
        } finally {
          await socket.stop()
          await db.close()
        }
      },
    }
  } catch (error) {
    await socket.stop()
    await db.close()
    throw error
  }
}

async function seedDatabase(client: Client, endpoint: string) {
  await client.query(
    `INSERT INTO schools (id, name, current_lesson_id)
     VALUES ('maple-grove', 'Maple Grove', 'week-1'),
            ('lakeside', 'Lakeside', 'week-4')`,
  )
  for (const { githubId, login, name } of Object.values(accounts)) {
    await client.query(
      'INSERT INTO users (id, github_id, github_login, display_name) VALUES ($1, $2, $1, $3)',
      [login, githubId, name],
    )
  }
  for (const [account, school, role] of [
    [accounts.admin, 'maple-grove', 'admin'],
    [accounts.mentor, 'maple-grove', 'mentor'],
    [accounts.otherSchool, 'lakeside', 'mentor'],
  ] as const) {
    await client.query(
      'INSERT INTO school_memberships (user_id, school_id, role, added_by_id) VALUES ($1, $2, $3, $4)',
      [account.login, school, role, accounts.owner.login],
    )
  }
  for (const { id, name, schoolId, mentorName } of Object.values(students)) {
    await client.query(
      'INSERT INTO students (id, name, school_id, mentor_name) VALUES ($1, $2, $3, $4)',
      [id, name, schoolId, mentorName],
    )
  }
  await client.query(
    `INSERT INTO invites (school_id, role, token_hash, created_by_id, expires_at)
     VALUES ('maple-grove', 'mentor', $1, $2, now() + interval '7 days')`,
    [
      createHash('sha256').update(screenshotInviteToken).digest(),
      accounts.admin.login,
    ],
  )

  const uploaded = await fetch(`${endpoint}/${bucket}/${screenshotDeck.key}`, {
    method: 'PUT',
    body: new Uint8Array(demoPdf),
  })
  if (!uploaded.ok)
    throw new Error(`Failed to seed screenshot deck (${uploaded.status})`)
  await client.query(
    `INSERT INTO decks (id, lesson_id, instructor_name, name, object_key, size_bytes, uploaded_by_id, uploaded_by_name)
     VALUES ($1, 'week-1', $2, $3, $4, $5, $6, $2)`,
    [
      screenshotDeck.id,
      accounts.mentor.name,
      screenshotDeck.name,
      screenshotDeck.key,
      demoPdf.length,
      accounts.mentor.login,
    ],
  )
}

export default async function globalSetup() {
  const database = await startDatabase()
  let s3: Awaited<ReturnType<typeof startFakeS3Server>> | undefined
  async function cleanup() {
    try {
      await s3?.close()
    } finally {
      await database.close()
    }
  }

  try {
    const { client, expectedDatabase, schema } = database
    // The schema name is either a hex suffix generated above or the constant public.
    await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`)
    await migrateDatabase({
      client,
      expectedDatabase,
      schema,
      directory: resolve('migrations'),
    })
    s3 = await startFakeS3Server({ allowOrigin: baseURL })
    await seedDatabase(client, s3.endpoint)

    Object.assign(process.env, {
      DATABASE_URL: database.url,
      AUTH_SECRET: 'e2e-only-secret-not-for-production',
      AUTH_URL: baseURL,
      AUTH_GITHUB_ID: 'e2e',
      AUTH_GITHUB_SECRET: 'e2e',
      PROGRAM_OWNER_GITHUB_IDS: '900001',
      DECK_STORAGE: 's3',
      DECK_S3_ENDPOINT: s3.endpoint,
      DECK_S3_BUCKET: bucket,
      DECK_S3_ACCESS_KEY_ID: 'e2e',
      DECK_S3_SECRET_ACCESS_KEY: 'e2e',
      DECK_S3_REGION: 'auto',
    })
    return cleanup
  } catch (error) {
    await cleanup()
    throw error
  }
}
