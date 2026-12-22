/** @jest-environment node */
import {
  GET as listDecks,
  POST as finalizeDeck,
} from '../../src/app/api/lessons/[lessonId]/decks/route'
import { POST as requestUpload } from '../../src/app/api/lessons/[lessonId]/decks/uploads/route'
import {
  DELETE as removeDeck,
  GET as getDeck,
} from '../../src/app/api/decks/[deckId]/route'
import { GET as downloadDeck } from '../../src/app/api/decks/[deckId]/file/route'
import { getDeckFiles } from '../../src/server/decks/runtime'
import { createMemoryDeckFileStore } from '../decks/memory-deck-file-store'
import { getDeckStore } from '../../src/server/storage/runtime'
import { DeckNotFoundError } from '../../src/server/storage/decks'
import { ForbiddenError } from '../../src/server/authErrors'
import { mockViewer, testViewer } from '../helpers/viewer'

jest.mock('@/server/auth', () =>
  jest.requireActual('../helpers/viewer').viewerMock(),
)
jest.mock('../../src/server/storage/runtime', () => ({
  getDeckStore: jest.fn(),
}))
jest.mock('../../src/server/decks/runtime', () => ({ getDeckFiles: jest.fn() }))

const store = {
  createDeck: jest.fn(),
  listDecks: jest.fn(),
  getDeck: jest.fn(),
  removeDeck: jest.fn(),
}
const pdf = new TextEncoder().encode('%PDF-1.7 synthetic deck')
const lessonContext = (lessonId = 'week-3') => ({
  params: Promise.resolve({ lessonId }),
})
const deckContext = (deckId = 'deck-1') => ({
  params: Promise.resolve({ deckId }),
})
const labels = { name: ' Week 3 ', instructorName: ' Sam P. ' }
const objectKey = 'decks/week-3/00000000-0000-4000-a000-000000000001.pdf'
const post = (body: unknown, contentType = 'application/json') =>
  new Request('http://localhost/x', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: JSON.stringify(body),
  })
const upload = (
  body: unknown = { ...labels, sizeBytes: pdf.length },
  lessonId?: string,
  contentType?: string,
) => requestUpload(post(body, contentType), lessonContext(lessonId))
const finalize = (key = objectKey) =>
  finalizeDeck(post({ ...labels, objectKey: key }), lessonContext())
async function seed(bytes: Uint8Array<ArrayBuffer> = pdf, key = objectKey) {
  const grant = await files.createUploadUrl(key, bytes.length)
  await files.request(grant.url, {
    method: 'PUT',
    headers: grant.headers,
    body: bytes,
  })
}
const deck = {
  id: 'deck-1',
  lessonId: 'week-3',
  instructorName: 'Sam P.',
  name: 'Week 3',
  sizeBytes: pdf.byteLength,
  uploadedAt: '2026-12-10T00:00:00.000Z',
}
let files: ReturnType<typeof createMemoryDeckFileStore>

beforeEach(() => {
  jest.resetAllMocks()
  files = createMemoryDeckFileStore()
  jest.mocked(getDeckStore).mockReturnValue(store as never)
  jest.mocked(getDeckFiles).mockReturnValue(files)
})

it('denies every deck route without a viewer before touching any store', async () => {
  mockViewer(null)

  const statuses = [
    (await listDecks(new Request('http://localhost/x'), lessonContext()))
      .status,
    (await upload()).status,
    (await finalize()).status,
    (await getDeck(new Request('http://localhost/x'), deckContext())).status,
    (
      await removeDeck(
        new Request('http://localhost/x', {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
        }),
        deckContext(),
      )
    ).status,
    (await downloadDeck(new Request('http://localhost/x'), deckContext()))
      .status,
  ]

  expect(statuses).toEqual([401, 401, 401, 401, 401, 401])
  expect(getDeckStore).not.toHaveBeenCalled()
  expect(getDeckFiles).not.toHaveBeenCalled()
})

describe('with a viewer', () => {
  beforeEach(() => {
    mockViewer(testViewer())
  })

  it('refuses oversized JSON metadata before touching storage', async () => {
    const body = {
      ...labels,
      sizeBytes: pdf.length,
      objectKey,
      extra: 'x'.repeat(4096),
    }
    expect((await upload(body)).status).toBe(413)
    expect((await finalizeDeck(post(body), lessonContext())).status).toBe(413)
    expect(getDeckFiles).not.toHaveBeenCalled()
    expect(getDeckStore).not.toHaveBeenCalled()
  })

  it('lists a lesson’s decks and reports whether storage is configured', async () => {
    const listed = { ...deck, canRemove: false }
    store.listDecks.mockResolvedValue([listed])

    const response = await listDecks(
      new Request('http://localhost/x'),
      lessonContext(),
    )
    jest.mocked(getDeckFiles).mockReturnValue(null)
    const unconfigured = await listDecks(
      new Request('http://localhost/x'),
      lessonContext(),
    )

    expect(await response.json()).toEqual({
      configured: true,
      decks: [listed],
    })
    expect(store.listDecks).toHaveBeenCalledWith('week-3', testViewer())
    expect((await unconfigured.json()).configured).toBe(false)
    const unknown = await listDecks(
      new Request('http://localhost/x'),
      lessonContext('week-99'),
    )
    expect(unknown.status).toBe(404)
  })

  it.each(['multipart/form-data', 'text/plain'])(
    'rejects an upload sent as %s without touching storage',
    async (contentType) => {
      const response = await upload(undefined, undefined, contentType)

      expect(response.status).toBe(400)
      expect(getDeckStore).not.toHaveBeenCalled()
      expect(getDeckFiles).not.toHaveBeenCalled()
    },
  )

  it('rejects an upload with missing, malformed or unknown-lesson input', async () => {
    expect(
      (await upload({ ...labels, instructorName: '', sizeBytes: 5 })).status,
    ).toBe(400)
    expect((await upload(null)).status).toBe(400)
    expect((await upload(undefined, 'week-99')).status).toBe(404)
    expect(getDeckFiles).not.toHaveBeenCalled()
  })

  it('answers 503 when slide deck storage is not configured', async () => {
    jest.mocked(getDeckFiles).mockReturnValue(null)

    const response = await upload()

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: 'Slide deck storage is not configured',
    })
  })

  it('upload request refuses oversize with 413 and bad labels with 400', async () => {
    expect((await upload({ ...labels, sizeBytes: 52_428_801 })).status).toBe(
      413,
    )
    expect((await upload({ ...labels, name: '', sizeBytes: 5 })).status).toBe(
      400,
    )
    for (const sizeBytes of [0, -1, 1.5, '5']) {
      expect((await upload({ ...labels, sizeBytes })).status).toBe(400)
    }
    expect(store.createDeck).not.toHaveBeenCalled()
  })

  it('finalize refuses an oversized stored object and deletes it', async () => {
    await seed(new Uint8Array(52_428_801))
    expect((await finalize()).status).toBe(413)
    expect(await files.head(objectKey)).toBeNull()
    expect(store.createDeck).not.toHaveBeenCalled()
  })

  it('finalize refuses a non-PDF and deletes it', async () => {
    expect((await finalize()).status).toBe(400)
    await seed(new TextEncoder().encode('not a PDF'))
    expect((await finalize()).status).toBe(400)
    expect(await files.head(objectKey)).toBeNull()
    expect(store.createDeck).not.toHaveBeenCalled()
  })

  it('finalize refuses a key for another lesson or of the wrong shape', async () => {
    for (const key of [
      objectKey.replace('week-3', 'week-1'),
      'decks/week-3/a.pdf',
      `${objectKey}\n`,
    ]) {
      await seed(pdf, key)
      expect((await finalize(key)).status).toBe(400)
      expect(await files.head(key)).not.toBeNull()
    }
    expect(store.createDeck).not.toHaveBeenCalled()
  })

  it('finalize records a valid deck', async () => {
    store.createDeck.mockImplementation(async (_actor, input) => ({
      ...deck,
      id: input.id,
    }))

    const grant = await upload()
    expect(grant.ok).toBe(true)
    const { objectKey: grantedKey, url, headers } = await grant.json()
    expect(grantedKey).toMatch(/^decks\/week-3\/[0-9a-f-]{36}\.pdf$/)
    expect(
      (await files.request(url, { method: 'PUT', headers, body: pdf })).ok,
    ).toBe(true)
    expect(store.createDeck).not.toHaveBeenCalled()
    const response = await finalize(grantedKey)

    expect(response.status).toBe(201)
    const input = store.createDeck.mock.calls[0][1]
    expect(store.createDeck.mock.calls[0][0]).toEqual({
      id: 'real-user',
      name: 'Real Mentor',
    })
    expect(input).toMatchObject({
      lessonId: 'week-3',
      instructorName: 'Sam P.',
      name: 'Week 3',
      sizeBytes: pdf.byteLength,
    })
    expect(input.objectKey).toBe(grantedKey)
    expect((await response.json()).id).toBe(input.id)
  })

  it('refuses duplicate finalization without deleting the original deck file', async () => {
    await seed()
    store.createDeck.mockRejectedValueOnce({
      code: '23505',
      constraint: 'decks_object_key_key',
    })
    expect((await finalize()).status).toBe(400)
    expect(await files.head(objectKey)).toEqual({ sizeBytes: pdf.length })
  })

  it('returns a deck or 404, and removes it as JSON only', async () => {
    store.getDeck.mockResolvedValueOnce({ ...deck, objectKey: 'k' })
    store.getDeck.mockResolvedValueOnce(null)
    store.removeDeck.mockResolvedValue(deck)
    const delet = (contentType: string) =>
      removeDeck(
        new Request('http://localhost/x', {
          method: 'DELETE',
          headers: { 'content-type': contentType },
        }),
        deckContext(),
      )

    expect(
      await (
        await getDeck(new Request('http://localhost/x'), deckContext())
      ).json(),
    ).toEqual(deck)
    const missing = await getDeck(
      new Request('http://localhost/x'),
      deckContext(),
    )
    expect(missing.status).toBe(404)
    expect(await missing.json()).toEqual({ error: 'Deck not found' })
    expect((await delet('text/plain')).status).toBe(400)
    expect(store.removeDeck).not.toHaveBeenCalled()
    expect((await delet('application/json')).status).toBe(200)
    expect(store.removeDeck).toHaveBeenCalledWith(testViewer(), 'deck-1')
    store.removeDeck.mockRejectedValue(new DeckNotFoundError())
    expect((await delet('application/json')).status).toBe(404)
  })

  it('answers 403 when a school admin may not remove a deck, and keeps its file', async () => {
    const admin = testViewer({ schools: { 'school-maple': 'admin' } })
    mockViewer(admin)
    await seed()
    store.removeDeck.mockRejectedValue(new ForbiddenError())

    const response = await removeDeck(
      new Request('http://localhost/x', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
      }),
      deckContext(),
    )

    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: 'Not allowed' })
    expect(store.removeDeck).toHaveBeenCalledWith(admin, 'deck-1')
    expect(await files.head(objectKey)).toEqual({ sizeBytes: pdf.length })
  })

  it('file redirects to a presigned URL only when signed in', async () => {
    store.getDeck.mockResolvedValue({
      ...deck,
      objectKey,
    })
    await seed()
    const response = await downloadDeck(
      new Request('http://localhost/x'),
      deckContext(),
    )

    expect(response.status).toBe(302)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const bytes = await files.request(response.headers.get('location')!)
    expect(new Uint8Array(await bytes.arrayBuffer())).toEqual(pdf)
    mockViewer(null)
    const refused = await downloadDeck(
      new Request('http://localhost/x'),
      deckContext(),
    )
    expect(refused.status).toBe(401)
    expect(refused.headers.has('location')).toBe(false)
  })

  it('redirects a missing stored file to storage’s 404, and answers 503 when unconfigured', async () => {
    store.getDeck.mockResolvedValue({
      ...deck,
      objectKey: 'decks/week-3/a.pdf',
    })
    const request = () =>
      downloadDeck(new Request('http://localhost/x'), deckContext())

    const response = await request()
    expect(response.status).toBe(302)
    expect(
      (await files.request(response.headers.get('location')!)).status,
    ).toBe(404)
    jest.mocked(getDeckFiles).mockReturnValue(null)
    expect((await request()).status).toBe(503)
  })
})
