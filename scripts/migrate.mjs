import { fileURLToPath } from 'node:url'

import { Client } from 'pg'

import {
  loadMigrationConfig,
  MigrationConfigurationError,
} from './migrations/config.mjs'

let client
let stage = 'configuration'

try {
  if (process.argv.length > 2) {
    throw new Error('arguments')
  }
  const config = await loadMigrationConfig(process.env)
  stage = 'connection'
  client = new Client({
    connectionString: config.connectionString,
    connectionTimeoutMillis: 5000,
    statement_timeout: 60000,
    lock_timeout: 10000,
    application_name: 'tech2elevate-migrations',
  })
  client.on('error', () => {
    console.error('Migration connection failed.')
    process.exitCode = 1
  })
  await client.connect()

  stage = 'migration'
  const { migrateDatabase } = await import('./migrations/run.mjs')
  const applied = await migrateDatabase({
    client,
    expectedDatabase: config.expectedDatabase,
    schema: config.schema,
    directory: fileURLToPath(new URL('../migrations/', import.meta.url)),
  })
  if (process.exitCode !== 1) {
    console.info(`Migration complete: ${applied.length} applied.`)
  }
} catch (error) {
  if (process.argv.length > 2) {
    console.error(
      'Migration arguments are not supported; use secure inputs.',
    )
  } else if (error instanceof MigrationConfigurationError) {
    console.error(`Migration configuration failed (${error.code}).`)
  } else {
    // Database errors can contain credentials, SQL and data; never print them.
    console.error(`Migration failed during ${stage}.`)
  }
  process.exitCode = 1
} finally {
  if (client) {
    try {
      await client.end()
    } catch {
      console.error('Migration connection cleanup failed.')
      process.exitCode = 1
    }
  }
}
