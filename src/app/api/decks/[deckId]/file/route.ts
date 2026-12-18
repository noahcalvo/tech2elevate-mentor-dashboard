import { requireViewer } from '@/server/auth'
import { StorageNotConfiguredError } from '@/server/decks/files'
import { getDeckFiles } from '@/server/decks/runtime'
import { respond } from '@/server/http'
import { DeckNotFoundError } from '@/server/storage/decks'
import { getDeckStore } from '@/server/storage/runtime'

type Context = { params: Promise<{ deckId: string }> }

export async function GET(_request: Request, context: Context) {
  return respond(async () => {
    await requireViewer()
    const files = getDeckFiles()
    if (!files) throw new StorageNotConfiguredError()
    const { deckId } = await context.params
    const deck = await getDeckStore().getDeck(deckId)
    if (!deck) throw new DeckNotFoundError()
    const location = await files.createDownloadUrl(deck.objectKey)
    return new Response(null, {
      status: 302,
      headers: {
        Location: location,
        'Cache-Control': 'no-store',
      },
    })
  })
}
