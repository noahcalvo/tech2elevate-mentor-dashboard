import { randomUUID } from 'node:crypto'

import { MAX_DECK_BYTES } from '@/features/decks/rules'
import { requireViewer } from '@/server/auth'
import { StorageNotConfiguredError } from '@/server/decks/files'
import {
  type LessonContext,
  readDeckInput,
  requireDeckLesson,
} from '@/server/decks/request'
import { getDeckFiles } from '@/server/decks/runtime'
import { InvalidInputError, PayloadTooLargeError, respond } from '@/server/http'

export async function POST(request: Request, context: LessonContext) {
  return respond(async () => {
    await requireViewer()
    const lessonId = await requireDeckLesson(context)
    const { sizeBytes } = await readDeckInput(request)
    if (
      typeof sizeBytes !== 'number' ||
      !Number.isInteger(sizeBytes) ||
      sizeBytes < 1
    ) {
      throw new InvalidInputError()
    }
    if (sizeBytes > MAX_DECK_BYTES) throw new PayloadTooLargeError()

    const files = getDeckFiles()
    if (!files) throw new StorageNotConfiguredError()
    const objectKey = `decks/${lessonId}/${randomUUID()}.pdf`
    const { url, headers } = await files.createUploadUrl(objectKey, sizeBytes)
    return Response.json(
      { objectKey, url, headers },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  })
}
