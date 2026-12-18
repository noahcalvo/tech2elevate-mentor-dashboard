import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'

function run(env = {}, args = []) {
  return spawnSync(process.execPath, ['scripts/migrate.mjs', ...args], {
    cwd: process.cwd(),
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
    timeout: 10000,
  })
}

test('missing dedicated input fails safely without using the runtime URL', () => {
  const result = run({
    DATABASE_URL: 'runtime-value-that-must-not-be-used',
    MIGRATION_EXPECTED_DATABASE: 'mentor_disposable',
  })
  assert.equal(result.status, 1)
  assert.match(
    result.stderr,
    /Migration configuration failed \(MIGRATION_SECRET_REQUIRED\)/,
  )
  assert.doesNotMatch(result.stdout + result.stderr, /runtime-value/)
})

test('invalid secret input is never echoed into CLI errors', () => {
  const marker = 'synthetic-secret-must-not-be-printed'
  const result = run({
    MIGRATION_DATABASE_URL: `invalid-${marker}`,
    MIGRATION_EXPECTED_DATABASE: 'mentor_disposable',
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /MIGRATION_URL_INVALID/)
  assert.equal((result.stdout + result.stderr).includes(marker), false)
})

test('database connection errors report only a safe stage, never raw details', () => {
  const marker = 'synthetic-connection-secret-must-not-be-printed'
  const baseUrl = `postgresql://migration_user:${marker}@127.0.0.1:1/mentor_disposable?sslmode=verify-full`
  for (const url of [
    baseUrl,
    // pg reads this file during initialization. Its raw ENOENT includes the
    // marker, so the test catches leaking error details without a database.
    `${baseUrl}&sslrootcert=.agent-tmp%2Fmissing-${marker}.crt`,
  ]) {
    const result = run({
      MIGRATION_DATABASE_URL: url,
      MIGRATION_EXPECTED_DATABASE: 'mentor_disposable',
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Migration failed during connection/)
    assert.doesNotMatch(
      result.stdout + result.stderr,
      /synthetic-connection-secret|127\.0\.0\.1|ENOENT|ECONNREFUSED|EPERM|postgresql:/,
    )
  }
})

test('the CLI does not accept secret-valued arguments', () => {
  const result = run({}, ['synthetic-argument-must-not-be-printed'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /arguments are not supported/i)
  assert.doesNotMatch(result.stdout + result.stderr, /synthetic-argument/)
})
