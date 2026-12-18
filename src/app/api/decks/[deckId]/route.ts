import { requireViewer } from '@/server/auth'
import { requireJson, respond } from '@/server/http'
import { DeckNotFoundError } from '@/server/storage/decks'
import { getDeckStore } from '@/server/storage/runtime'

type Context = { params: Promise<{ deckId: string }> }

export async function GET(_request: Request, context: Context) {
  return respond(async () => {
    await requireViewer()
    const { deckId } = await context.params
    const found = await getDeckStore().getDeck(deckId)
    if (!found) throw new DeckNotFoundError()
    const { objectKey: _objectKey, ...deck } = found
    return Response.json(deck)
  })
}

export async function DELETE(request: Request, context: Context) {
  return respond(async () => {
    const { actor } = await requireViewer()
    requireJson(request)
    const { deckId } = await context.params
    return Response.json(await getDeckStore().removeDeck(actor, deckId))
  })
}
