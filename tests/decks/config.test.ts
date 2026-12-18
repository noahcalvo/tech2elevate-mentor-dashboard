/** @jest-environment node */
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  deckFileStoreFromEnv,
  s3DeckStorageConfigFromEnv,
} from '../../src/server/decks/config'

const s3Env = {
  DECK_STORAGE: 's3',
  DECK_S3_BUCKET: 'tgt-test-decks',
  DECK_S3_ENDPOINT: 'https://storage.example.test',
  DECK_S3_ACCESS_KEY_ID: 'test-access',
  DECK_S3_SECRET_ACCESS_KEY: 'test-secret',
} as const

function env(values: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return values as NodeJS.ProcessEnv
}

it('returns null when deck storage is not configured', () => {
  expect(deckFileStoreFromEnv(env({}))).toBeNull()
  expect(deckFileStoreFromEnv(env({ DECK_STORAGE: '  ' }))).toBeNull()
})

it('refuses local storage in production', () => {
  expect(() =>
    deckFileStoreFromEnv(
      env({ DECK_STORAGE: 'local', NODE_ENV: 'production' }),
    ),
  ).toThrow('Deck storage is misconfigured')
})

it('creates a local store outside production with a signing secret', () => {
  const local = { DECK_STORAGE: 'local', NODE_ENV: 'development' }
  expect(
    deckFileStoreFromEnv(env({ ...local, AUTH_SECRET: 'test-key' })),
  ).not.toBeNull()
  expect(() => deckFileStoreFromEnv(env(local))).toThrow(
    'Deck storage is misconfigured',
  )
})

it('throws for an unknown storage mode', () => {
  expect(() => deckFileStoreFromEnv(env({ DECK_STORAGE: 'ftp' }))).toThrow(
    'Deck storage is misconfigured',
  )
})

it('returns a store for a complete S3 configuration and defaults its region to auto', () => {
  expect(deckFileStoreFromEnv(env(s3Env))).not.toBeNull()
  expect(s3DeckStorageConfigFromEnv(env(s3Env))).toMatchObject({
    endpoint: 'https://storage.example.test',
    region: 'auto',
  })
})

it('requires endpoint and keys for s3', () => {
  for (const name of Object.keys(s3Env).filter(
    (key) => key !== 'DECK_STORAGE',
  )) {
    expect(() =>
      deckFileStoreFromEnv(env({ ...s3Env, [name]: undefined })),
    ).toThrow('Deck storage is misconfigured')
  }
})

it('has no credentials-file or GCS fallback', () => {
  const directory = mkdtempSync(join(tmpdir(), 'deck-credentials-'))
  const path = join(directory, 'credentials.yml')
  try {
    writeFileSync(
      path,
      'access_key_id: "file-key"\nsecret_access_key: "file-secret"\n',
    )
    expect(() =>
      s3DeckStorageConfigFromEnv(
        env({
          ...s3Env,
          DECK_S3_ACCESS_KEY_ID: undefined,
          DECK_S3_SECRET_ACCESS_KEY: undefined,
          DECK_S3_CREDENTIALS_FILE: path,
        }),
      ),
    ).toThrow('Deck storage is misconfigured')
    expect(() =>
      s3DeckStorageConfigFromEnv(
        env({
          ...s3Env,
          DECK_S3_ENDPOINT: undefined,
        }),
      ),
    ).toThrow('Deck storage is misconfigured')
  } finally {
    unlinkSync(path)
    rmdirSync(directory)
  }
})
