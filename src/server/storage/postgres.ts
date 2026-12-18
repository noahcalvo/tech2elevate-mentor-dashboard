import { Pool } from 'pg'

import type { Database, Queryable } from './database'

export function createPostgresDatabase(
  connectionString: string,
): Database & { close(): Promise<void> } {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5000 })
  pool.on('error', () => {
    console.error('PostgreSQL connection pool error')
  })
  return {
    query: (sql, params) => pool.query(sql, params),
    async transaction<T>(operation: (transaction: Queryable) => Promise<T>) {
      const client = await pool.connect()
      let discard = false
      try {
        await client.query('BEGIN')
        const result = await operation({
          query: (sql, params) => client.query(sql, params),
        })
        await client.query('COMMIT')
        return result
      } catch (error) {
        try {
          await client.query('ROLLBACK')
        } catch {
          discard = true
        }
        throw error
      } finally {
        if (discard) client.release(true)
        else client.release()
      }
    },
    close: () => pool.end(),
  }
}
