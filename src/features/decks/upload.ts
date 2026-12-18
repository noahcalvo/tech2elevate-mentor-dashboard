import type { Deck } from '@/server/storage/decks'

type DeckLabels = { name: string; instructorName: string }
type UploadGrant = {
  objectKey: string
  url: string
  headers: Record<string, string>
}

export const DECK_UPLOAD_FAILED =
  'The deck could not be uploaded. Check the file and try again.'

// Metadata requests do not transfer the PDF but may wait for storage validation.
const METADATA_TIMEOUT_MS = 30_000
// Even small files need time for connection setup and CORS preflight.
const PUT_BASE_TIMEOUT_MS = 20_000
// Allow roughly 1.7 Mbit/s for the actual transfer, within the five-minute grant.
const PUT_TIMEOUT_MS_PER_MIB = 5_000
const BYTES_PER_MIB = 1024 * 1024

function errorMessage(body: unknown): string | undefined {
  if (!body || typeof body !== 'object' || !('error' in body)) return undefined
  return typeof body.error === 'string' && body.error ? body.error : undefined
}

async function postJson<T>(url: string, data: object): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
  })
  const body: unknown = await response.json().catch(() => undefined)
  if (!response.ok || body === undefined) {
    throw new Error(errorMessage(body) ?? DECK_UPLOAD_FAILED)
  }
  return body as T
}

function storageError(text: string): string {
  try {
    return errorMessage(JSON.parse(text)) ?? DECK_UPLOAD_FAILED
  } catch {
    const xml = new DOMParser().parseFromString(text, 'application/xml')
    return xml.documentElement.tagName === 'Error'
      ? xml.documentElement.querySelector('Message')?.textContent ||
          DECK_UPLOAD_FAILED
      : DECK_UPLOAD_FAILED
  }
}

function putFile(
  grant: UploadGrant,
  file: File,
  onProgress: (fraction: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0)
        onProgress(event.loaded / event.total)
    })
    xhr.open('PUT', grant.url)
    xhr.timeout =
      PUT_BASE_TIMEOUT_MS +
      Math.ceil((file.size * PUT_TIMEOUT_MS_PER_MIB) / BYTES_PER_MIB)
    for (const [name, value] of Object.entries(grant.headers))
      xhr.setRequestHeader(name, value)

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1)
        resolve()
      } else {
        reject(new Error(storageError(xhr.responseText)))
      }
    }
    const transferFailed = () => reject(new Error(DECK_UPLOAD_FAILED))
    xhr.onerror = transferFailed
    xhr.onabort = transferFailed
    xhr.ontimeout = () =>
      reject(new Error('The deck upload timed out. Try again.'))
    xhr.send(file)
  })
}

export async function uploadDeck(
  lessonId: string,
  file: File,
  labels: DeckLabels,
  onProgress: (fraction: number) => void,
): Promise<Deck> {
  const path = `/api/lessons/${encodeURIComponent(lessonId)}/decks`
  try {
    const grant = await postJson<UploadGrant>(`${path}/uploads`, {
      ...labels,
      sizeBytes: file.size,
    })
    await putFile(grant, file, onProgress)
    return await postJson<Deck>(path, { ...labels, objectKey: grant.objectKey })
  } catch (error) {
    if (error instanceof Error && !(error instanceof TypeError)) throw error
    throw new Error(DECK_UPLOAD_FAILED)
  }
}
