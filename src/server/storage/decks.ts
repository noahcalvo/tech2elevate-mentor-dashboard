import { ForbiddenError } from '../authErrors'
import { recordAudit } from './audit'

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

export type ListedDeck = Deck & { canRemove: boolean }

export type DeckViewer = { actor: Actor; programOwner: boolean }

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

// Expects $2 = the viewer is a program owner and $3 = the viewer's user ID.
// instructor_name is typed text, so it never proves who uploaded a deck.
const mayRemove = `($2::boolean OR uploaded_by_id = $3)`

function toDeck<Row extends DeckRow>({ uploadedAt, ...rest }: Row) {
  return { ...rest, uploadedAt: new Date(uploadedAt).toISOString() }
}

export function createDeckStore(database: Database) {
  return {
    async createDeck(actor: Actor, input: NewDeck): Promise<ListedDeck> {
      return database.transaction(async (transaction) => {
        const result = await transaction.query<DeckRow>(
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
        const deck = toDeck(result.rows[0])
        await recordAudit(
          transaction,
          actor,
          { deckId: deck.id },
          'deck.added',
          null,
          deck,
        )
        return { ...deck, canRemove: true }
      })
    },

    async listDecks(
      lessonId: string,
      { actor, programOwner }: DeckViewer,
    ): Promise<ListedDeck[]> {
      const result = await database.query<DeckRow & { canRemove: boolean }>(
        `SELECT ${deckColumns}, ${mayRemove} AS "canRemove" FROM decks
         WHERE lesson_id = $1 AND removed_at IS NULL
         ORDER BY uploaded_at DESC, id`,
        [lessonId, programOwner, actor.id],
      )
      return result.rows.map((row) => toDeck(row))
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

    async removeDeck(
      { actor, programOwner }: DeckViewer,
      id: string,
    ): Promise<Deck> {
      return database.transaction(async (transaction) => {
        const result = await transaction.query<DeckRow>(
          `UPDATE decks
           SET removed_at = now(), removed_by_id = $3, removed_by_name = $4
           WHERE id = $1 AND removed_at IS NULL AND ${mayRemove}
           RETURNING ${deckColumns}`,
          [id, programOwner, actor.id, actor.name],
        )
        if (!result.rows[0]) {
          const existing = await transaction.query(
            'SELECT 1 FROM decks WHERE id = $1 AND removed_at IS NULL',
            [id],
          )
          if (existing.rows[0]) throw new ForbiddenError('Not allowed')
          throw new DeckNotFoundError('Deck not found')
        }
        const deck = toDeck(result.rows[0])
        await recordAudit(
          transaction,
          actor,
          { deckId: id },
          'deck.removed',
          deck,
          null,
        )
        return deck
      })
    },
  }
}
