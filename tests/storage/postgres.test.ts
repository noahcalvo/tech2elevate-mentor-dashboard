/** @jest-environment node */
import { Pool } from 'pg'
import { EventEmitter } from 'node:events'

import { createPostgresDatabase } from '../../src/server/storage/postgres'

jest.mock('pg', () => ({ Pool: jest.fn() }))

it('handles an idle connection failure without crashing or logging connection details', () => {
  const pool = new EventEmitter()
  jest.mocked(Pool).mockImplementation(() => pool as unknown as Pool)
  const log = jest.spyOn(console, 'error').mockImplementation(() => {})
  try {
    createPostgresDatabase('postgres://test')
    expect(() =>
      pool.emit('error', new Error('sensitive database detail')),
    ).not.toThrow()
    expect(log).toHaveBeenCalledWith('PostgreSQL connection pool error')
  } finally {
    log.mockRestore()
  }
})

it('commits successful work and releases its connection', async () => {
  const client = {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  }
  const pool = {
    connect: jest.fn().mockResolvedValue(client),
    query: jest.fn(),
    on: jest.fn(),
  }
  jest.mocked(Pool).mockImplementation(() => pool as unknown as Pool)
  const database = createPostgresDatabase('postgres://test')

  await expect(
    database.transaction(async (tx) => {
      await tx.query('INSERT INTO example VALUES ($1)', ['synthetic'])
      return 'saved'
    }),
  ).resolves.toBe('saved')

  expect(client.query.mock.calls).toEqual([
    ['BEGIN'],
    ['INSERT INTO example VALUES ($1)', ['synthetic']],
    ['COMMIT'],
  ])
  expect(client.release).toHaveBeenCalledTimes(1)
})

it('rolls back failed work and releases its connection', async () => {
  const client = {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  }
  const pool = {
    connect: jest.fn().mockResolvedValue(client),
    query: jest.fn(),
    on: jest.fn(),
  }
  jest.mocked(Pool).mockImplementation(() => pool as unknown as Pool)
  const database = createPostgresDatabase('postgres://test')

  await expect(
    database.transaction(async () => {
      throw new Error('audit failed')
    }),
  ).rejects.toThrow('audit failed')
  expect(client.query.mock.calls).toEqual([['BEGIN'], ['ROLLBACK']])
  expect(client.release).toHaveBeenCalledTimes(1)
})
