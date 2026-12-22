'use client'

import { Ellipsis, Upload } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Menu } from '@/components/ui/Menu'
import { Panel } from '@/components/ui/Panel'
import { useViewer } from '@/components/ViewerProvider'
import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState, InlineError, LoadingState } from '@/components/states'
import { weekNumber } from '@/features/curriculum/lessons'
import { AddDeckDialog } from '@/features/decks/AddDeckDialog'
import { formatDeckDate, formatDeckSize } from '@/features/decks/format'
import { DeckPreview } from './DeckPreview'
import styles from './DeckPicker.module.css'
import type { ReactNode } from 'react'
import type { Deck } from '@/server/storage/decks'

// Without the server's flag, removal stays hidden.
type PoolDeck = Deck & { canRemove?: boolean }
type Pool = { configured: boolean; decks: PoolDeck[] }
type Props = {
  lessonId: string
  selectedId: string | null
  onSelect(id: string | null): void
  session?: ReactNode
  libraryControls?: ReactNode
  onUploadToAnotherLesson?(deck: Deck): void
}

export function DeckPicker({
  lessonId,
  selectedId,
  onSelect,
  session,
  libraryControls,
  onUploadToAnotherLesson,
}: Props) {
  const { name } = useViewer()
  const [pool, setPool] = useState<Pool | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [adding, setAdding] = useState(false)
  const addDeckRef = useRef<HTMLButtonElement>(null)
  const focusAfterRemovalRef = useRef<HTMLButtonElement>(null)
  const [removing, setRemoving] = useState<Deck | null>(null)
  const [busy, setBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string>()

  useEffect(() => {
    let active = true
    fetch(`/api/lessons/${lessonId}/decks`, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Unable to load')
        return response.json() as Promise<Pool>
      })
      .then((data) => {
        if (active) setPool(data)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [lessonId, attempt])

  const selected = pool?.configured
    ? (pool.decks.find((deck) => deck.id === selectedId) ?? pool.decks[0])
    : undefined
  async function remove() {
    if (!removing) return
    setBusy(true)
    setRemoveError(undefined)
    try {
      const response = await fetch(`/api/decks/${removing.id}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
      })
      if (response.status === 403) {
        // The menu trigger disappears once the deck can't be removed.
        focusAfterRemovalRef.current = addDeckRef.current
        setPool(
          (current) =>
            current && {
              ...current,
              decks: current.decks.map((deck) =>
                deck.id === removing.id ? { ...deck, canRemove: false } : deck,
              ),
            },
        )
        setRemoveError(
          'Only the person who uploaded this deck or a program owner can remove it.',
        )
        return
      }
      // 404 means someone else already removed it.
      if (!response.ok && response.status !== 404)
        throw new Error('Unable to remove')
      // The menu trigger disappears along with the removed deck.
      focusAfterRemovalRef.current = addDeckRef.current
      setPool(
        (current) =>
          current && {
            ...current,
            decks: current.decks.filter((deck) => deck.id !== removing.id),
          },
      )
      if (selectedId === removing.id) onSelect(null)
      setRemoving(null)
    } catch {
      setRemoveError('The deck could not be removed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.grid}>
      <Panel className={styles.session}>
        {session}
        {selected ? (
          <DeckPreview key={selected.id} deck={selected} />
        ) : (
          <div className={styles.previewEmpty}>
            {pool ? 'No deck selected' : 'Deck preview'}
          </div>
        )}
      </Panel>
      <Panel
        title="Deck library"
        description="Slide decks are shared across schools for this lesson."
        className={styles.library}
      >
        {libraryControls}
        {error ? (
          <InlineError
            message="Unable to load slide decks. Check the connection and try again."
            onRetry={() => {
              setError(false)
              setPool(null)
              setAttempt((n) => n + 1)
            }}
          />
        ) : !pool ? (
          <LoadingState label="Loading slide decks…" rows={1} />
        ) : !pool.configured ? (
          <p>Slide decks aren&apos;t set up in this environment yet.</p>
        ) : (
          <>
            <Button
              ref={addDeckRef}
              variant="secondary"
              onClick={() => setAdding(true)}
            >
              <Upload size={16} aria-hidden /> Add PDF deck
            </Button>
            {pool.decks.length === 0 ? (
              <EmptyState>
                <p>No decks for Week {weekNumber(lessonId)} yet.</p>
              </EmptyState>
            ) : (
              <fieldset className={styles.decks}>
                <legend>Slide decks</legend>
                {pool.decks.map((deck) => (
                  <div key={deck.id} className={styles.deck}>
                    <label>
                      <input
                        type="radio"
                        name="deck"
                        checked={selected?.id === deck.id}
                        onChange={() => onSelect(deck.id)}
                      />
                      <span>
                        <strong>{deck.name}</strong>
                        {name === deck.instructorName && (
                          <>
                            {' '}
                            · <span>Matches your name</span>
                          </>
                        )}
                        <small>
                          {deck.instructorName} ·{' '}
                          {formatDeckDate(deck.uploadedAt)} ·{' '}
                          {formatDeckSize(deck.sizeBytes)}
                        </small>
                      </span>
                    </label>
                    {deck.canRemove && (
                      <Menu
                        label={`More actions for ${deck.name}`}
                        triggerContent={<Ellipsis size={18} aria-hidden />}
                        items={[
                          {
                            label: 'Remove deck',
                            onSelect: () => {
                              // Menu restores focus to its trigger before selecting an action.
                              focusAfterRemovalRef.current =
                                document.activeElement as HTMLButtonElement
                              setRemoveError(undefined)
                              setRemoving(deck)
                            },
                          },
                        ]}
                      />
                    )}
                  </div>
                ))}
              </fieldset>
            )}
          </>
        )}
      </Panel>
      <AddDeckDialog
        lessonId={lessonId}
        isOpen={adding}
        onClose={() => setAdding(false)}
        returnFocusRef={addDeckRef}
        onUploaded={(deck) => {
          setAdding(false)
          if (deck.lessonId !== lessonId) {
            onUploadToAnotherLesson?.(deck)
            return
          }
          setPool(
            (current) =>
              current && {
                ...current,
                decks: [
                  deck,
                  ...current.decks.filter((item) => item.id !== deck.id),
                ],
              },
          )
          onSelect(deck.id)
        }}
      />
      <ConfirmDialog
        isOpen={removing !== null}
        returnFocusRef={focusAfterRemovalRef}
        heading={`Remove "${removing?.name ?? ''}"?`}
        confirmLabel="Remove deck"
        tone="destructive"
        isBusy={busy}
        error={removeError}
        onConfirm={() => {
          void remove()
        }}
        onCancel={() => setRemoving(null)}
      >
        {removing && (
          <p>
            This removes {removing.instructorName}&apos;s deck for every school.
            The file is kept.
          </p>
        )}
      </ConfirmDialog>
    </div>
  )
}
