import { Presenter } from '@/features/decks/Presenter'

type Params = { params: Promise<{ deckId: string }> }

export const metadata = { title: 'Present | tech2elevate' }

export default async function PresentPage({ params }: Params) {
  const { deckId } = await params
  return <Presenter deckId={deckId} />
}
