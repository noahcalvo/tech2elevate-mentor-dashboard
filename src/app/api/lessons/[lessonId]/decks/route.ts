import { randomUUID } from 'node:crypto'

import { isPdfSignature, MAX_DECK_BYTES } from '@/features/decks/rules'
import { requireViewer } from '@/server/auth'
import {
  StorageNotConfiguredError,
  type DeckFileStore,
} from '@/server/decks/files'
import {
  type LessonContext,
  readDeckInput,
  requireDeckLesson,
} from '@/server/decks/request'
import { getDeckFiles } from '@/server/decks/runtime'
import { InvalidInputError, PayloadTooLargeError, respond } from '@/server/http'
import { getDeckStore } from '@/server/storage/runtime'

function validKey(key: unknown, lessonId: string): key is string {
  const prefix = `decks/${lessonId}/`
  if (typeof key !== 'string' || !key.startsWith(prefix)) return false
  const filename = key.slice(prefix.length)
  return filename.length === 40 && /^[0-9a-f-]{36}\.pdf$/.test(filename)
}

async function validateStoredDeck(
  files: DeckFileStore,
  key: string,
): Promise<number> {
  const sizeBytes = (await files.head(key))?.sizeBytes ?? 0
  if (sizeBytes > MAX_DECK_BYTES) {
    await files.delete(key)
    throw new PayloadTooLargeError()
  }
  const start =
    Number.isInteger(sizeBytes) && sizeBytes >= 1
      ? await files.readStart(key, 5)
      : null
  if (!start || !isPdfSignature(start)) {
    await files.delete(key)
    throw new InvalidInputError()
  }
  return sizeBytes
}

export async function GET(_request: Request, context: LessonContext) {
  return respond(async () => {
    const viewer = await requireViewer()
    const lessonId = await requireDeckLesson(context)
    return Response.json({
      configured: getDeckFiles() !== null,
      decks: await getDeckStore().listDecks(lessonId, viewer),
    })
  })
}

export async function POST(request: Request, context: LessonContext) {
  return respond(async () => {
    const { actor } = await requireViewer()
    const lessonId = await requireDeckLesson(context)
    const { objectKey, name, instructorName } = await readDeckInput(request)
    if (!validKey(objectKey, lessonId)) throw new InvalidInputError()

    const files = getDeckFiles()
    if (!files) throw new StorageNotConfiguredError()
    const sizeBytes = await validateStoredDeck(files, objectKey)
    try {
      const deck = await getDeckStore().createDeck(actor, {
        id: randomUUID(),
        lessonId,
        instructorName,
        name,
        objectKey,
        sizeBytes,
      })
      return Response.json(deck, { status: 201 })
    } catch (error) {
      const failure = error as { code?: string; constraint?: string }
      if (
        failure.code === '23505' &&
        failure.constraint === 'decks_object_key_key'
      ) {
        throw new InvalidInputError()
      }
      throw error
    }
  })
}
