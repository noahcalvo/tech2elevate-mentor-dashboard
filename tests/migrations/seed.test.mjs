import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'

function run(env) {
  return spawnSync(process.execPath, ['scripts/seed-dev.mjs'], {
    env: { PATH: process.env.PATH, ...env },
    encoding: 'utf8',
  })
}

test('refuses production and missing database configuration', () => {
  const production = run({ NODE_ENV: 'production', DATABASE_URL: 'unused' })
  assert.equal(production.status, 1)
  assert.match(production.stderr, /production/i)
  const missing = run({ NODE_ENV: 'development' })
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /DATABASE_URL/)
})
