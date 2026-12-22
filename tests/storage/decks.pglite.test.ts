/** @jest-environment node */
import { PGlite } from '@electric-sql/pglite'

import {
  createDeckStore,
  DeckNotFoundError,
} from '../../src/server/storage/decks'
import { ForbiddenError } from '../../src/server/authErrors'
import { readMigrations } from './migrations'

import type { Database } from '../../src/server/storage/database'

describe('PostgreSQL deck storage', () => {
  let postgres: PGlite
  let database: Database
  const mentor = { id: 'mentor-a', name: 'Mentor A' }
  const uploader = { actor: mentor, programOwner: false }
  const other = {
    actor: { id: 'mentor-b', name: 'Mentor B' },
    programOwner: false,
  }
  const owner = {
    actor: { id: 'owner', name: 'Program Owner' },
    programOwner: true,
  }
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

    const decks = await store.listDecks('week-3', uploader)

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

    const removed = await store.removeDeck(uploader, 'one')

    expect(removed.id).toBe('one')
    expect(await store.listDecks('week-3', uploader)).toEqual([])
    expect(await store.getDeck('one')).toBeNull()
    await expect(store.removeDeck(uploader, 'one')).rejects.toBeInstanceOf(
      DeckNotFoundError,
    )
    await expect(store.removeDeck(uploader, 'nope')).rejects.toBeInstanceOf(
      DeckNotFoundError,
    )
  })

  it('lets only the uploader or a program owner remove a deck', async () => {
    const store = createDeckStore(database)
    await store.createDeck(mentor, input('one'))
    await store.createDeck(mentor, input('two'))
    const rows = async () =>
      (await postgres.query('SELECT * FROM decks ORDER BY id')).rows
    const before = await rows()

    // Matching the typed or recorded name does not prove ownership.
    for (const name of ['Mentor B', 'Sam P.', mentor.name]) {
      await expect(
        store.removeDeck({ ...other, actor: { id: 'mentor-b', name } }, 'one'),
      ).rejects.toBeInstanceOf(ForbiddenError)
    }
    expect(await rows()).toEqual(before)

    await store.removeDeck(uploader, 'one')
    await store.removeDeck(owner, 'two')
    expect(await rows()).toMatchObject([
      { id: 'one', removed_by_id: 'mentor-a', removed_by_name: 'Mentor A' },
      { id: 'two', removed_by_id: 'owner', removed_by_name: 'Program Owner' },
    ])
    await expect(store.removeDeck(other, 'one')).rejects.toBeInstanceOf(
      DeckNotFoundError,
    )
  })

  it('lets only a program owner remove a deck with no uploader on record', async () => {
    const store = createDeckStore(database)
    await store.createDeck(mentor, input('one'))
    await postgres.query(`UPDATE decks SET uploaded_by_id = ''`)

    expect(await store.listDecks('week-3', uploader)).toMatchObject([
      { canRemove: false },
    ])
    await expect(store.removeDeck(uploader, 'one')).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    expect((await store.removeDeck(owner, 'one')).id).toBe('one')
  })

  it('flags the decks each viewer can remove without exposing the uploader', async () => {
    const store = createDeckStore(database)
    const created = await store.createDeck(mentor, input('one'))

    expect(created.canRemove).toBe(true)
    for (const [viewer, canRemove] of [
      [uploader, true],
      [other, false],
      [owner, true],
    ] as const) {
      expect(await store.listDecks('week-3', viewer)).toEqual([
        { ...created, canRemove },
      ])
    }
    expect(Object.keys(created).sort()).toEqual([
      'canRemove',
      'id',
      'instructorName',
      'lessonId',
      'name',
      'sizeBytes',
      'uploadedAt',
    ])
  })
})
