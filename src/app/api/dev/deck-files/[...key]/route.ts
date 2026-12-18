import { getLocalDeckFiles } from '@/server/decks/runtime'
import { respond } from '@/server/http'

type Context = { params: Promise<{ key: string[] }> }

async function transfer(request: Request, context: Context) {
  return respond(async () => {
    const files = getLocalDeckFiles()
    if (!files) return new Response(null, { status: 404 })
    const { key } = await context.params
    return files.transfer(request, key.join('/'))
  })
}

export { transfer as GET, transfer as PUT }
