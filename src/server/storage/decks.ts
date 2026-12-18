import type { Actor } from './actor'
import type { Database } from './database'

export type Deck = {
  id: string
  lessonId: string
  instructorName: string
  name: string
  sizeBytes: number
  uploadedAt: string
}

export type NewDeck = {
  id: string
  lessonId: string
  instructorName: string
  name: string
  objectKey: string
  sizeBytes: number
}

export class DeckNotFoundError extends Error {}
export class LessonNotFoundError extends Error {}

type DeckRow = Omit<Deck, 'uploadedAt'> & { uploadedAt: Date | string }

const deckColumns = `id, lesson_id AS "lessonId", instructor_name AS "instructorName",
  name, size_bytes AS "sizeBytes", uploaded_at AS "uploadedAt"`

function toDeck({ uploadedAt, ...rest }: DeckRow): Deck {
  return { ...rest, uploadedAt: new Date(uploadedAt).toISOString() }
}

export function createDeckStore(database: Database) {
  return {
    async createDeck(actor: Actor, input: NewDeck) {
      const result = await database.query<DeckRow>(
        `INSERT INTO decks (id, lesson_id, instructor_name, name, object_key,
           size_bytes, uploaded_by_id, uploaded_by_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING ${deckColumns}`,
        [
          input.id,
          input.lessonId,
          input.instructorName,
          input.name,
          input.objectKey,
          input.sizeBytes,
          actor.id,
          actor.name,
        ],
      )
      return toDeck(result.rows[0])
    },

    async listDecks(lessonId: string) {
      const result = await database.query<DeckRow>(
        `SELECT ${deckColumns} FROM decks
         WHERE lesson_id = $1 AND removed_at IS NULL
         ORDER BY uploaded_at DESC, id`,
        [lessonId],
      )
      return result.rows.map(toDeck)
    },

    async getDeck(id: string) {
      const result = await database.query<DeckRow & { objectKey: string }>(
        `SELECT ${deckColumns}, object_key AS "objectKey" FROM decks
         WHERE id = $1 AND removed_at IS NULL`,
        [id],
      )
      return result.rows[0]
        ? { ...toDeck(result.rows[0]), objectKey: result.rows[0].objectKey }
        : null
    },

    async removeDeck(actor: Actor, id: string) {
      const result = await database.query<DeckRow>(
        `UPDATE decks
         SET removed_at = now(), removed_by_id = $2, removed_by_name = $3
         WHERE id = $1 AND removed_at IS NULL
         RETURNING ${deckColumns}`,
        [id, actor.id, actor.name],
      )
      if (!result.rows[0]) throw new DeckNotFoundError('Deck not found')
      return toDeck(result.rows[0])
    },
  }
}
