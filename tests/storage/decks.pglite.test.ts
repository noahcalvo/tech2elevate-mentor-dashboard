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

  const deckRows = async () =>
    (await postgres.query('SELECT * FROM decks ORDER BY id')).rows
  const auditEvents = async () =>
    (
      await postgres.query(
        `SELECT actor_id, actor_name, deck_id, action, before_value, after_value
         FROM audit_events ORDER BY id`,
      )
    ).rows

  it('records who added and who removed a deck', async () => {
    const store = createDeckStore(database)
    const { canRemove: _canRemove, ...deck } = await store.createDeck(
      mentor,
      input('one'),
    )
    const added = {
      actor_id: 'mentor-a',
      actor_name: 'Mentor A',
      deck_id: 'one',
      action: 'deck.added',
      before_value: null,
      after_value: deck,
    }
    expect(await auditEvents()).toEqual([added])

    await store.removeDeck(owner, 'one')

    expect(await auditEvents()).toEqual([
      added,
      {
        actor_id: 'owner',
        actor_name: 'Program Owner',
        deck_id: 'one',
        action: 'deck.removed',
        before_value: deck,
        after_value: null,
      },
    ])
  })

  it('records nothing when a deck is not added or removed', async () => {
    const store = createDeckStore(database)
    await store.createDeck(mentor, input('one'))
    await store.createDeck(mentor, input('two'))
    await store.removeDeck(uploader, 'two')
    const before = await auditEvents()
    expect(before).toHaveLength(3)

    await expect(
      store.createDeck(mentor, {
        ...input('three'),
        objectKey: input('one').objectKey,
      }),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'decks_object_key_key',
    })
    await expect(store.removeDeck(other, 'one')).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    for (const id of ['two', 'missing']) {
      await expect(store.removeDeck(owner, id)).rejects.toBeInstanceOf(
        DeckNotFoundError,
      )
    }

    expect(await auditEvents()).toEqual(before)
  })

  it('neither adds nor removes a deck when the audit insert fails', async () => {
    const store = createDeckStore(database)
    await store.createDeck(mentor, input('one'))
    const before = await deckRows()
    await postgres.exec(
      `ALTER TABLE audit_events
         ADD CONSTRAINT refuse_deck_events CHECK (action NOT LIKE 'deck.%') NOT VALID`,
    )

    const refused = { code: '23514', constraint: 'refuse_deck_events' }
    await expect(store.createDeck(mentor, input('two'))).rejects.toMatchObject(
      refused,
    )
    await expect(store.removeDeck(uploader, 'one')).rejects.toMatchObject(
      refused,
    )

    expect(await deckRows()).toEqual(before)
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
    const before = await deckRows()

    // Matching the typed or recorded name does not prove ownership.
    for (const name of ['Mentor B', 'Sam P.', mentor.name]) {
      await expect(
        store.removeDeck({ ...other, actor: { id: 'mentor-b', name } }, 'one'),
      ).rejects.toBeInstanceOf(ForbiddenError)
    }
    expect(await deckRows()).toEqual(before)

    await store.removeDeck(uploader, 'one')
    await store.removeDeck(owner, 'two')
    expect(await deckRows()).toMatchObject([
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
