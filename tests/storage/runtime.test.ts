/** @jest-environment node */
import { getDatabase } from '../../src/server/storage/runtime'
import { createPostgresDatabase } from '../../src/server/storage/postgres'

jest.mock('../../src/server/storage/postgres', () => ({
  createPostgresDatabase: jest.fn(),
}))

const originalEnv = process.env
afterEach(() => {
  process.env = originalEnv
})

it('fails closed without a database URL in production', () => {
  process.env = { ...originalEnv, NODE_ENV: 'production' }
  delete process.env.DATABASE_URL
  expect(() => getDatabase()).toThrow('DATABASE_URL is required')
})

it('accepts a loopback DATABASE_URL without TLS in production', () => {
  process.env = { ...originalEnv, NODE_ENV: 'production' }
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    for (const query of ['', '?sslmode=disable']) {
      process.env.DATABASE_URL = `postgresql://${host}/example${query}`
      expect(() => getDatabase()).not.toThrow()
    }
  }
})

it('still requires verify-full for other hosts', () => {
  process.env = { ...originalEnv, NODE_ENV: 'production' }
  for (const url of [
    'postgresql://database.example/example',
    'postgresql://database.example/example?sslmode=disable',
    'postgresql://localhost.example/example?sslmode=disable',
    'postgresql://localhost@evil.com/example?sslmode=disable',
    'postgresql://127.0.0.1.nip.io/example?sslmode=disable',
    'postgresql://localhost.evil.com/example?sslmode=disable',
    'postgresql://localhost/example?host=database.example&sslmode=disable',
    'postgresql://[::1]/example?host=database.example&sslmode=disable',
    'postgresql://localhost/example?hostaddr=192.0.2.1&sslmode=disable',
  ]) {
    process.env.DATABASE_URL = url
    expect(() => getDatabase()).toThrow('verified TLS')
  }
})

it('rejects weaker or ambiguous TLS settings even on loopback', () => {
  process.env = { ...originalEnv, NODE_ENV: 'production' }
  for (const query of [
    'sslmode=require',
    'sslmode=verify-full&sslmode=disable',
  ]) {
    process.env.DATABASE_URL = `postgresql://localhost/example?${query}`
    expect(() => getDatabase()).toThrow('verified TLS')
  }
})

it('accepts a production URL explicitly requiring verified TLS', () => {
  process.env = {
    ...originalEnv,
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://database.example/example?sslmode=verify-full',
  }
  getDatabase()
  expect(createPostgresDatabase).toHaveBeenCalledWith(process.env.DATABASE_URL)
})
