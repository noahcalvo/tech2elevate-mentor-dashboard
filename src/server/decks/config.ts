import type { DeckFileStore } from './files'
import { createLocalDeckFileStore } from './localFiles'
import { createS3DeckFileStore, type S3DeckStorageConfig } from './s3Files'

function misconfigured(): Error {
  return new Error('Deck storage is misconfigured')
}

function optional(env: NodeJS.ProcessEnv, name: string): string | undefined {
  return env[name]?.trim() || undefined
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = optional(env, name)
  if (!value) throw misconfigured()
  return value
}

export function s3DeckStorageConfigFromEnv(
  env: NodeJS.ProcessEnv,
): S3DeckStorageConfig {
  return {
    bucket: required(env, 'DECK_S3_BUCKET'),
    endpoint: required(env, 'DECK_S3_ENDPOINT'),
    region: optional(env, 'DECK_S3_REGION') ?? 'auto',
    accessKeyId: required(env, 'DECK_S3_ACCESS_KEY_ID'),
    secretAccessKey: required(env, 'DECK_S3_SECRET_ACCESS_KEY'),
  }
}

export function localDeckFileStoreFromEnv(env: NodeJS.ProcessEnv) {
  if (
    optional(env, 'DECK_STORAGE') !== 'local' ||
    env.NODE_ENV === 'production'
  )
    return null
  return createLocalDeckFileStore(
    optional(env, 'DECK_LOCAL_DIR') ?? '.local-decks',
    required(env, 'AUTH_SECRET'),
  )
}

export function deckFileStoreFromEnv(
  env: NodeJS.ProcessEnv,
): DeckFileStore | null {
  const mode = optional(env, 'DECK_STORAGE')
  if (!mode) return null
  if (mode === 's3')
    return createS3DeckFileStore(s3DeckStorageConfigFromEnv(env))

  const local = localDeckFileStoreFromEnv(env)
  if (local) return local
  throw misconfigured()
}
