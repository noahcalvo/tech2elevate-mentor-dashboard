/** @jest-environment node */
import { PGlite } from '@electric-sql/pglite'

import {
  createDeckStore,
  DeckNotFoundError,
} from '../../src/server/storage/decks'
import { readMigrations } from './migrations'

import type { Database } from '../../src/server/storage/database'

describe('PostgreSQL deck storage', () => {
  let postgres: PGlite
  let database: Database
  const mentor = { id: 'mentor-a', name: 'Mentor A' }
  const input = (id: string, lessonId = 'week-3') => ({
    id,
    lessonId,
    instructorName: 'Sam P.',
    name: `Deck ${id}`,
    objectKey: `decks/${lessonId}/${id}.pdf`,
    sizeBytes: 1234,
  })

  beforeEach(async () => {
    postgres = new PGlite()
    for (const migration of await readMigrations()) {
      await postgres.exec(migration.sql)
    }
    database = {
      query: (sql, params) => postgres.query(sql, params),
      transaction: (operation) =>
        postgres.transaction((tx) =>
          operation({ query: (sql, params) => tx.query(sql, params) }),
        ),
    }
  })

  afterEach(async () => {
    await postgres.close()
  })

  it('lists a lesson’s decks newest first and keeps other lessons apart', async () => {
    const store = createDeckStore(database)
    await store.createDeck(mentor, input('first'))
    // PGlite timestamps have millisecond precision, so the two can tie.
    await postgres.query(
      `UPDATE decks SET uploaded_at = uploaded_at - interval '1 minute' WHERE id = 'first'`,
    )
    const second = await store.createDeck(mentor, input('second'))
    await store.createDeck(mentor, input('other', 'week-4'))

    const decks = await store.listDecks('week-3')

    expect(decks.map((deck) => deck.id)).toEqual(['second', 'first'])
    expect(decks[0]).toEqual(second)
    expect(second).toMatchObject({
      lessonId: 'week-3',
      instructorName: 'Sam P.',
      name: 'Deck second',
      sizeBytes: 1234,
    })
    expect(new Date(second.uploadedAt).toISOString()).toBe(second.uploadedAt)
  })

  it('returns the object key for a stored deck', async () => {
    const store = createDeckStore(database)
    await store.createDeck(mentor, input('one'))

    expect((await store.getDeck('one'))?.objectKey).toBe('decks/week-3/one.pdf')
    expect(await store.getDeck('missing')).toBeNull()
  })

  it('hides a removed deck and refuses to remove it twice', async () => {
    const store = createDeckStore(database)
    await store.createDeck(mentor, input('one'))

    const removed = await store.removeDeck(mentor, 'one')

    expect(removed.id).toBe('one')
    expect(await store.listDecks('week-3')).toEqual([])
    expect(await store.getDeck('one')).toBeNull()
    await expect(store.removeDeck(mentor, 'one')).rejects.toBeInstanceOf(
      DeckNotFoundError,
    )
    await expect(store.removeDeck(mentor, 'nope')).rejects.toBeInstanceOf(
      DeckNotFoundError,
    )
  })
})
