import { readdir } from 'node:fs/promises'
import { basename, join } from 'node:path'

import { runner } from 'node-pg-migrate'
import { createLegacySqlMigrationLoader } from 'node-pg-migrate/migrationLoader'

import {
  MigrationConfigurationError,
  validateMigrationSchema,
} from './config.mjs'

const silentLogger = {
  info() {},
  warn() {},
  error() {},
}

export async function migrateDatabase({
  client,
  expectedDatabase,
  schema = 'public',
  directory,
}) {
  validateMigrationSchema(schema)
  if (!expectedDatabase?.trim()) {
    throw new MigrationConfigurationError('MIGRATION_TARGET_REQUIRED')
  }
  const connected = await client.query(
    'SELECT current_database() AS database_name',
  )
  if (connected.rows[0].database_name !== expectedDatabase) {
    throw new MigrationConfigurationError('MIGRATION_TARGET_MISMATCH')
  }

  const files = (await readdir(directory)).filter((file) =>
    file.endsWith('.sql'),
  )
  if (
    files.length === 0 ||
    files.some((file) => !/^\d+_[a-z0-9_]+\.sql$/.test(file))
  ) {
    throw new MigrationConfigurationError('MIGRATION_FILES_INVALID')
  }

  await client.query("SET statement_timeout = '60s'")
  await client.query("SET lock_timeout = '10s'")
  const loadSql = createLegacySqlMigrationLoader()
  try {
    const applied = await runner({
      dbClient: client,
      dir: join(directory, '*.sql'),
      useGlob: true,
      schema,
      migrationsSchema: schema,
      migrationsTable: 'pgmigrations',
      direction: 'up',
      checkOrder: true,
      singleTransaction: true,
      noLock: false,
      advisoryLockMode: 'wait',
      logger: silentLogger,
      migrationLoaderStrategies: [
        {
          extensions: ['.sql'],
          async loader(paths) {
            // This hook runs while the runner holds its database advisory lock.
            // Its built-in checkOrder alone accepts an unknown newer suffix.
            const history = await client.query(
              `SELECT name FROM "${schema}".pgmigrations ORDER BY run_on, id`,
            )
            const names = paths.map((path) => basename(path, '.sql'))
            if (history.rows.some((row, index) => row.name !== names[index])) {
              throw new MigrationConfigurationError(
                'MIGRATION_HISTORY_MISMATCH',
              )
            }
            return loadSql(paths)
          },
        },
      ],
    })
    return applied.map((migration) => migration.name)
  } catch (error) {
    if (error.cause instanceof MigrationConfigurationError) throw error.cause
    throw error
  }
}
