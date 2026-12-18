export class MigrationConfigurationError extends Error {
  constructor(code) {
    super('Migration configuration is invalid.')
    this.code = code
  }
}

function reject(code) {
  throw new MigrationConfigurationError(code)
}

export function validateMigrationSchema(schema) {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) {
    reject('MIGRATION_SCHEMA_INVALID')
  }
  return schema
}

export async function loadMigrationConfig(env) {
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    reject('MIGRATION_TLS_OVERRIDE_UNSUPPORTED')
  }
  const connectionString = env.MIGRATION_DATABASE_URL
  if (!connectionString?.trim()) reject('MIGRATION_SECRET_REQUIRED')

  let url
  try {
    url = new URL(connectionString)
    // Validate escapes before node-postgres parses the same input.
    decodeURIComponent(url.username)
    decodeURIComponent(url.password)
  } catch {
    reject('MIGRATION_URL_INVALID')
  }
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    !url.username ||
    !url.password ||
    url.hash ||
    /\s/.test(connectionString)
  ) {
    reject('MIGRATION_URL_INVALID')
  }

  const expectedDatabase = env.MIGRATION_EXPECTED_DATABASE?.trim()
  if (!expectedDatabase) reject('MIGRATION_TARGET_REQUIRED')
  let database
  try {
    database = decodeURIComponent(url.pathname.slice(1))
  } catch {
    reject('MIGRATION_URL_INVALID')
  }
  if (database !== expectedDatabase) reject('MIGRATION_TARGET_MISMATCH')

  const modes = url.searchParams.getAll('sslmode')
  if (modes.length !== 1 || modes[0] !== 'verify-full') {
    reject('MIGRATION_TLS_REQUIRED')
  }
  for (const key of url.searchParams.keys()) {
    if (!['sslmode', 'sslrootcert'].includes(key)) {
      reject('MIGRATION_URL_OPTION_UNSUPPORTED')
    }
  }
  const certificates = url.searchParams.getAll('sslrootcert')
  if (
    certificates.length > 1 ||
    (certificates.length === 1 && !certificates[0].trim())
  ) {
    reject('MIGRATION_URL_OPTION_UNSUPPORTED')
  }

  return {
    connectionString,
    expectedDatabase,
    schema: validateMigrationSchema(env.MIGRATION_SCHEMA ?? 'public'),
  }
}
