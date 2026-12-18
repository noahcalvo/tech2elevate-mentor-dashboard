import { lessons } from '@/features/curriculum/lessons'
import { deckLabel } from '@/features/decks/rules'
import {
  InvalidInputError,
  readBodyWithLimit,
  requireJson,
} from '@/server/http'
import { LessonNotFoundError } from '@/server/storage/decks'

// Deck requests carry two short labels and a key or byte count, not the file.
const MAX_DECK_METADATA_BYTES = 4 * 1024

export type LessonContext = { params: Promise<{ lessonId: string }> }

export async function requireDeckLesson(context: LessonContext) {
  const { lessonId } = await context.params
  if (!lessons.some((lesson) => lesson.id === lessonId))
    throw new LessonNotFoundError()
  return lessonId
}

export async function readDeckInput(request: Request) {
  requireJson(request)
  const bytes = await readBodyWithLimit(request, MAX_DECK_METADATA_BYTES)
  const body: unknown = JSON.parse(new TextDecoder().decode(bytes))
  if (!body || typeof body !== 'object') throw new InvalidInputError()
  const input = body as Record<string, unknown>
  const name = deckLabel(input.name)
  const instructorName = deckLabel(input.instructorName)
  if (name === null || instructorName === null) throw new InvalidInputError()
  return {
    sizeBytes: input.sizeBytes,
    objectKey: input.objectKey,
    name,
    instructorName,
  }
}
