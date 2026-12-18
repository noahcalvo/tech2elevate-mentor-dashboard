import type { DeckFileStore } from '../../src/server/decks/files'

type Harness = {
  store: DeckFileStore
  request(url: string, init?: RequestInit): Promise<Response>
  cleanup(): Promise<void>
}

function bytes(length: number, seed: number): Uint8Array {
  const data = new Uint8Array(length)
  for (let i = 0; i < length; i++) data[i] = (i * 31 + seed) % 256
  return data
}

export function deckFileStoreContract(
  name: string,
  create: () => Promise<Harness>,
): void {
  describe(`DeckFileStore contract: ${name}`, () => {
    let harness: Harness
    beforeEach(async () => {
      harness = await create()
    })
    afterEach(async () => {
      await harness?.cleanup()
    })

    async function upload(key: string, body: Uint8Array<ArrayBuffer>) {
      const { url, headers } = await harness.store.createUploadUrl(
        key,
        body.length,
      )
      expect(new Headers(headers).get('Content-Type')).toBe('application/pdf')
      expect(
        (await harness.request(url, { method: 'PUT', headers, body })).ok,
      ).toBe(true)
    }

    it('presigned upload then head and readStart see the exact bytes', async () => {
      const small = Uint8Array.from([0x25, 0x50, 0x00, 0xff, 0x01])
      const large = Uint8Array.from(bytes(1_200_000, 7))
      await upload('decks/week-1/small.pdf', small)
      await upload('decks/week-1/large.pdf', large)

      expect(await harness.store.head('decks/week-1/large.pdf')).toEqual({
        sizeBytes: 1_200_000,
      })
      expect(
        await harness.store.readStart('decks/week-1/small.pdf', 5),
      ).toEqual(small)
      expect(
        await harness.store.readStart('decks/week-1/large.pdf', 5),
      ).toEqual(large.slice(0, 5))
    })

    it('head and readStart return null for an unknown key', async () => {
      expect(await harness.store.head('decks/week-1/missing.pdf')).toBeNull()
      expect(
        await harness.store.readStart('decks/week-1/missing.pdf', 5),
      ).toBeNull()
    })

    it('delete removes the object', async () => {
      const key = 'decks/week-1/a.pdf'
      await upload(key, Uint8Array.of(1))
      await harness.store.delete(key)
      expect(await harness.store.head(key)).toBeNull()
    })

    it('replaces the bytes when uploading to an existing key', async () => {
      const key = 'decks/week-1/a.pdf'
      await upload(key, Uint8Array.of(1, 2, 3))
      await upload(key, Uint8Array.of(9))
      expect(await harness.store.head(key)).toEqual({ sizeBytes: 1 })
      expect(await harness.store.readStart(key, 1)).toEqual(Uint8Array.of(9))
    })

    it('download URL returns the bytes with application/pdf', async () => {
      const key = 'decks/week-1/a.pdf'
      const body = Uint8Array.of(1, 0, 255)
      await upload(key, body)
      const response = await harness.request(
        await harness.store.createDownloadUrl(key),
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('application/pdf')
      expect(response.headers.get('cache-control')).toBe('private, no-store')
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(body)
    })

    it('keeps keys that share a prefix independent', async () => {
      await upload('decks/week-1/a.pdf', Uint8Array.of(1))
      await upload('decks/week-1/ab.pdf', Uint8Array.of(2))

      expect(await harness.store.readStart('decks/week-1/a.pdf', 1)).toEqual(
        Uint8Array.of(1),
      )
      expect(await harness.store.readStart('decks/week-1/ab.pdf', 1)).toEqual(
        Uint8Array.of(2),
      )
    })
  })
}
