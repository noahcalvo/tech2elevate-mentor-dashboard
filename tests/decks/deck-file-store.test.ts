/** @jest-environment node */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  GET as getLocalFile,
  PUT as putLocalFile,
} from '../../src/app/api/dev/deck-files/[...key]/route'
import { createMemoryDeckFileStore } from './memory-deck-file-store'
import { createLocalDeckFileStore } from '../../src/server/decks/localFiles'
import { createS3DeckFileStore } from '../../src/server/decks/s3Files'
import { deckFileStoreContract } from './deck-file-store.contract'
import { startFakeS3Server } from './fake-s3-server'

const appOrigin = 'https://app.example.test'
const secret = 'test-secret'
function localRequest(url: string, init?: RequestInit) {
  const request = new Request(new URL(url, appOrigin), init)
  const key = new URL(request.url).pathname
    .split('/')
    .slice(4)
    .map(decodeURIComponent)
  const handler = request.method === 'PUT' ? putLocalFile : getLocalFile
  return handler(request, { params: Promise.resolve({ key }) })
}

deckFileStoreContract('memory', async () => {
  const store = createMemoryDeckFileStore()
  return { store, request: store.request, cleanup: async () => {} }
})

deckFileStoreContract('local filesystem', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'deck-files-'))
  const env = jest.replaceProperty(process, 'env', {
    ...process.env,
    DECK_STORAGE: 'local',
    DECK_LOCAL_DIR: directory,
    AUTH_SECRET: secret,
  })
  return {
    store: createLocalDeckFileStore(directory, secret),
    request: localRequest,
    cleanup: async () => {
      env.restore()
      await rm(directory, { recursive: true, force: true })
    },
  }
})

async function s3Harness() {
  const server = await startFakeS3Server({ allowOrigin: appOrigin })
  const store = createS3DeckFileStore({
    bucket: 'tgt-test-decks',
    endpoint: server.endpoint,
    region: 'auto',
    accessKeyId: 'test-access',
    secretAccessKey: 'test-secret',
  })
  return { store, request: fetch, cleanup: server.close }
}

deckFileStoreContract('S3 (fake server)', s3Harness)

it('signs the S3 PUT size and content type and supports browser preflight', async () => {
  const { store, cleanup } = await s3Harness()
  try {
    const key = 'decks/week-1/a.pdf'
    const { url } = await store.createUploadUrl(key, 5)
    const query = new URL(url).searchParams
    expect(query.get('X-Amz-Expires')).toBe('300')
    expect(query.get('X-Amz-SignedHeaders')?.split(';')).toEqual(
      expect.arrayContaining(['content-type', 'content-length']),
    )
    const options = await fetch(url, {
      method: 'OPTIONS',
      headers: {
        Origin: appOrigin,
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type',
      },
    })
    expect(options.status).toBe(204)
    expect(options.headers.get('access-control-allow-origin')).toBe(appOrigin)
    expect(options.headers.get('access-control-allow-headers')).toBe(
      'content-type, range',
    )
    expect(options.headers.get('access-control-allow-methods')).toBe(
      'GET, PUT, HEAD',
    )
    const download = new URL(await store.createDownloadUrl(key))
    expect(download.searchParams.get('X-Amz-Expires')).toBe('300')
  } finally {
    await cleanup()
  }
})

describe('local filesystem store', () => {
  it('rejects keys that escape the directory', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'deck-files-'))
    try {
      const store = createLocalDeckFileStore(directory, secret)
      await expect(store.createUploadUrl('../x.pdf', 1)).rejects.toThrow()
      await expect(store.readStart('/etc/x.pdf', 5)).rejects.toThrow()
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})

describe('dev route', () => {
  let directory: string
  const originalEnv = process.env

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'deck-files-'))
    process.env = {
      ...originalEnv,
      NODE_ENV: 'test',
      DECK_STORAGE: 'local',
      DECK_LOCAL_DIR: directory,
      AUTH_SECRET: secret,
    }
  })
  afterEach(async () => {
    process.env = originalEnv
    await rm(directory, { recursive: true, force: true })
  })

  it('404 outside local mode or in production', async () => {
    const url = await createLocalDeckFileStore(
      directory,
      secret,
    ).createDownloadUrl('decks/week-1/a.pdf')
    process.env.DECK_STORAGE = 's3'
    expect((await localRequest(url)).status).toBe(404)
    process.env.DECK_STORAGE = 'local'
    Object.assign(process.env, { NODE_ENV: 'production' })
    const upload = await createLocalDeckFileStore(
      directory,
      secret,
    ).createUploadUrl('decks/week-1/a.pdf', 1)
    expect(
      (
        await localRequest(upload.url, {
          method: 'PUT',
          body: 'A',
          headers: upload.headers,
        })
      ).status,
    ).toBe(404)
  })

  it('rejects bad signature, expired URL and wrong length', async () => {
    const store = createLocalDeckFileStore(directory, secret)
    const key = 'decks/week-1/a.pdf'
    const { url, headers } = await store.createUploadUrl(key, 3)
    const tampered = new URL(url, appOrigin)
    const signature = tampered.searchParams.get('signature')!
    tampered.searchParams.set(
      'signature',
      (signature[0] === 'a' ? 'b' : 'a') + signature.slice(1),
    )
    const put = (target: string, body: string) =>
      localRequest(target, { method: 'PUT', headers, body })
    expect((await put(tampered.href, 'PDF')).ok).toBe(false)
    expect((await localRequest(url)).status).toBe(403)
    expect((await put(url, 'P')).ok).toBe(false)
    expect((await put(url, '%PDF-')).ok).toBe(false)
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 301_000)
    try {
      expect((await put(url, 'PDF')).ok).toBe(false)
    } finally {
      clock.mockRestore()
    }
    expect(await store.head(key)).toBeNull()
  })
})
