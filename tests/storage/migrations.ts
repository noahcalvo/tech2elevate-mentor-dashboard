import { readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { Queryable } from '../../src/server/storage/database'

const directory = join(process.cwd(), 'migrations')

export async function insertSampleSchools(database: Queryable) {
  await database.query(
    `INSERT INTO schools (id, name) VALUES ('school-maple', 'Maple Grove'), ('school-lake', 'Lakeside')`,
  )
}

/** Every migration file, in the filename order the runner applies them. */
export async function readMigrations(): Promise<
  { name: string; sql: string }[]
> {
  const files = (await readdir(directory))
    .filter((file) => file.endsWith('.sql'))
    .sort()
  return Promise.all(
    files.map(async (file) => ({
      name: basename(file, '.sql'),
      sql: await readFile(join(directory, file), 'utf8'),
    })),
  )
}
