export interface DeckFileStore {
  createUploadUrl(
    key: string,
    sizeBytes: number,
  ): Promise<{ url: string; headers: Record<string, string> }>
  createDownloadUrl(key: string): Promise<string>
  head(key: string): Promise<{ sizeBytes: number } | null>
  readStart(key: string, length: number): Promise<Uint8Array | null>
  delete(key: string): Promise<void>
}

export const DECK_URL_TTL_SECONDS = 300
export const DECK_CONTENT_TYPE = 'application/pdf'
export const DECK_DOWNLOAD_CACHE_CONTROL = 'private, no-store'

export class StorageNotConfiguredError extends Error {}
