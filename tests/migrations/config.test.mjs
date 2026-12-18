import assert from 'node:assert/strict'
import { test } from 'node:test'

import { loadMigrationConfig } from '../../scripts/migrations/config.mjs'

const databaseUrl =
  'postgresql://migration_user:synthetic-only@database.invalid/mentor_disposable?sslmode=verify-full'
const valid = {
  MIGRATION_DATABASE_URL: databaseUrl,
  MIGRATION_EXPECTED_DATABASE: 'mentor_disposable',
}

test('rejects the process-wide TLS bypass even when the URL requires verification', async () => {
  await assert.rejects(
    loadMigrationConfig({ ...valid, NODE_TLS_REJECT_UNAUTHORIZED: '0' }),
    { code: 'MIGRATION_TLS_OVERRIDE_UNSUPPORTED' },
  )
  await assert.doesNotReject(
    loadMigrationConfig({ ...valid, NODE_TLS_REJECT_UNAUTHORIZED: '1' }),
  )
})

test('requires a dedicated migration secret rather than the runtime URL', async () => {
  await assert.rejects(
    loadMigrationConfig({
      DATABASE_URL: databaseUrl,
      MIGRATION_EXPECTED_DATABASE: 'mentor_disposable',
    }),
    { code: 'MIGRATION_SECRET_REQUIRED' },
  )
})

test('preserves escaped credentials', async () => {
  const escaped = databaseUrl.replace(
    'synthetic-only',
    'synthetic%40%3A%2Fvalue',
  )
  const config = await loadMigrationConfig({
    MIGRATION_DATABASE_URL: escaped,
    MIGRATION_EXPECTED_DATABASE: 'mentor_disposable',
  })
  assert.equal(config.connectionString, escaped)
  assert.equal(config.expectedDatabase, 'mentor_disposable')
  assert.equal(config.schema, 'public')
})

test('requires the explicitly selected database to match the URL', async () => {
  for (const expected of [undefined, '', '  ']) {
    await assert.rejects(
      loadMigrationConfig({
        ...valid,
        MIGRATION_EXPECTED_DATABASE: expected,
      }),
      { code: 'MIGRATION_TARGET_REQUIRED' },
    )
  }
  await assert.rejects(
    loadMigrationConfig({
      ...valid,
      MIGRATION_EXPECTED_DATABASE: 'different_database',
    }),
    { code: 'MIGRATION_TARGET_MISMATCH' },
  )
})

test('rejects malformed, non-PostgreSQL and incomplete connection URLs', async () => {
  for (const url of [
    'not a URL',
    databaseUrl.replace('postgresql:', 'https:'),
    databaseUrl.replace('migration_user:', ':'),
    databaseUrl.replace(':synthetic-only@', '@'),
    databaseUrl.replace('database.invalid', ''),
    `${databaseUrl}#unexpected-fragment`,
  ]) {
    await assert.rejects(
      loadMigrationConfig({ ...valid, MIGRATION_DATABASE_URL: url }),
      { code: 'MIGRATION_URL_INVALID' },
    )
  }
})

test('requires one verify-full TLS setting and rejects ambiguous options', async () => {
  for (const suffix of ['', '?sslmode=require', '?sslmode=disable']) {
    await assert.rejects(
      loadMigrationConfig({
        ...valid,
        MIGRATION_DATABASE_URL: databaseUrl.split('?')[0] + suffix,
      }),
      { code: 'MIGRATION_TLS_REQUIRED' },
    )
  }
  for (const suffix of [
    '&sslmode=verify-full',
    '&ssl=false',
    '&uselibpqcompat=true',
    '&options=-c%20search_path=other',
    '&sslrootcert=a&sslrootcert=b',
    '&SSLMode=disable',
  ]) {
    await assert.rejects(
      loadMigrationConfig({
        ...valid,
        MIGRATION_DATABASE_URL: databaseUrl + suffix,
      }),
    )
  }
  const config = await loadMigrationConfig({
    ...valid,
    MIGRATION_DATABASE_URL: `${databaseUrl}&sslrootcert=%2Ftrusted%2Froot.crt`,
  })
  assert.equal(config.schema, 'public')
})

test('accepts a safe explicit schema but rejects SQL-shaped identifiers', async () => {
  const config = await loadMigrationConfig({
    ...valid,
    MIGRATION_SCHEMA: 'migration_test_123',
  })
  assert.equal(config.schema, 'migration_test_123')
  for (const schema of [
    'public; DROP SCHEMA public',
    "x' OR true --",
    'a'.repeat(64),
  ]) {
    await assert.rejects(
      loadMigrationConfig({ ...valid, MIGRATION_SCHEMA: schema }),
      { code: 'MIGRATION_SCHEMA_INVALID' },
    )
  }
})
