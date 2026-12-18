import { deckFileStoreFromEnv, localDeckFileStoreFromEnv } from './config'
import type { DeckFileStore } from './files'

let cached: { store: DeckFileStore | null } | undefined

export function getDeckFiles(): DeckFileStore | null {
  cached ??= { store: deckFileStoreFromEnv(process.env) }
  return cached.store
}

export function getLocalDeckFiles() {
  return localDeckFileStoreFromEnv(process.env)
}
