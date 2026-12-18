import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  mkdir,
  open,
  readFile,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { MAX_DECK_BYTES } from '@/features/decks/rules'
import { InvalidInputError, readBodyWithLimit } from '@/server/http'

import {
  DECK_CONTENT_TYPE,
  DECK_DOWNLOAD_CACHE_CONTROL,
  DECK_URL_TTL_SECONDS,
  type DeckFileStore,
} from './files'

type LocalDeckFileStore = DeckFileStore & {
  transfer(request: Request, key: string): Promise<Response>
}

function pathForKey(directory: string, key: string): string {
  const segments = key.split('/')
  if (
    segments.some(
      (part) => !part || part === '.' || part === '..' || /[\\:\0]/.test(part),
    )
  ) {
    throw new InvalidInputError()
  }
  return join(directory, ...segments)
}

async function ifPresent<T>(operation: () => Promise<T>): Promise<T | null> {
  try {
    return await operation()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export function createLocalDeckFileStore(
  directory: string,
  secret: string,
): LocalDeckFileStore {
  function sign(method: string, key: string, size: number, expires: number) {
    return createHmac('sha256', secret)
      .update(JSON.stringify([method, key, size, expires]))
      .digest('hex')
  }

  function signedUrl(method: 'GET' | 'PUT', key: string, size: number) {
    pathForKey(directory, key)
    const expires = Math.floor(Date.now() / 1000) + DECK_URL_TTL_SECONDS
    const query = new URLSearchParams({
      method,
      size: String(size),
      expires: String(expires),
      signature: sign(method, key, size, expires),
    })
    return `/api/dev/deck-files/${key.split('/').map(encodeURIComponent).join('/')}?${query}`
  }

  function authorizedSize(request: Request, key: string): number | null {
    const query = new URL(request.url).searchParams
    const method = query.get('method')
    const rawSize = query.get('size') ?? ''
    const rawExpiry = query.get('expires') ?? ''
    const signature = query.get('signature') ?? ''
    const size = Number(rawSize)
    const expires = Number(rawExpiry)
    if (
      method !== request.method ||
      (method !== 'PUT' && method !== 'GET') ||
      !/^\d+$/.test(rawSize) ||
      size > MAX_DECK_BYTES ||
      (method === 'PUT' ? size < 1 : size !== 0) ||
      !/^\d+$/.test(rawExpiry) ||
      !Number.isSafeInteger(expires) ||
      expires <= Math.floor(Date.now() / 1000) ||
      !/^[0-9a-f]{64}$/.test(signature)
    )
      return null

    return timingSafeEqual(
      Buffer.from(signature, 'hex'),
      Buffer.from(sign(method, key, size, expires), 'hex'),
    )
      ? size
      : null
  }

  return {
    async createUploadUrl(key, sizeBytes) {
      return {
        url: signedUrl('PUT', key, sizeBytes),
        headers: { 'Content-Type': DECK_CONTENT_TYPE },
      }
    },
    async createDownloadUrl(key) {
      return signedUrl('GET', key, 0)
    },
    async head(key) {
      const info = await ifPresent(() => stat(pathForKey(directory, key)))
      return info?.isFile() ? { sizeBytes: info.size } : null
    },
    async readStart(key, length) {
      return ifPresent(async () => {
        const handle = await open(pathForKey(directory, key), 'r')
        try {
          const bytes = new Uint8Array(length)
          const { bytesRead } = await handle.read(bytes, 0, length, 0)
          return bytes.subarray(0, bytesRead)
        } finally {
          await handle.close()
        }
      })
    },
    async delete(key) {
      await ifPresent(() => unlink(pathForKey(directory, key)))
    },
    async transfer(request, key) {
      const size = authorizedSize(request, key)
      if (size === null)
        return Response.json(
          { error: 'Invalid or expired deck URL' },
          { status: 403 },
        )
      const path = pathForKey(directory, key)
      if (request.method === 'PUT') {
        const body = await readBodyWithLimit(request, size)
        if (body.length !== size) throw new InvalidInputError()
        await mkdir(dirname(path), { recursive: true })
        await writeFile(path, body)
        return new Response(null, { status: 204 })
      }

      const body = await ifPresent(() => readFile(path))
      if (!body) return new Response(null, { status: 404 })
      return new Response(body, {
        headers: {
          'Content-Type': DECK_CONTENT_TYPE,
          'Cache-Control': DECK_DOWNLOAD_CACHE_CONTROL,
          'Content-Length': String(body.length),
          'Content-Security-Policy': 'sandbox',
          'X-Content-Type-Options': 'nosniff',
        },
      })
    },
  }
}
