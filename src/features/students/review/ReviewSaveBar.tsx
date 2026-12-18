'use client'

import { Button } from '@/components/ui/Button'
import { Link } from '@/components/Link'
import styles from './ReviewSaveBar.module.css'

export type SaveState =
  'clean' | 'dirty' | 'saving' | 'saved' | 'error' | 'conflict'

export function ReviewSaveBar({
  state,
  onSave,
  onDiscard,
  onLoadLatest,
  nextStudent,
}: {
  state: SaveState
  onSave(): void
  onDiscard(): void
  onLoadLatest(): void
  nextStudent?: { name: string; href: string }
}) {
  const dirty = state === 'dirty' || state === 'error' || state === 'conflict'
  const text = {
    clean: 'No changes',
    dirty: 'Unsaved changes',
    saving: 'Saving…',
    saved: 'Review saved.',
    error: 'The review could not be saved. Please try again.',
    conflict:
      'This review was changed by another mentor. Your draft has not been saved.',
  }[state]
  return (
    <section className={styles.bar} aria-label="Review actions">
      <div>
        {dirty && state !== 'dirty' && <p>Unsaved changes</p>}
        <p
          role={state === 'error' || state === 'conflict' ? 'alert' : 'status'}
        >
          {text}
        </p>
      </div>
      <div className={styles.actions}>
        {dirty && state !== 'conflict' && (
          <Button variant="secondary" onClick={onDiscard}>
            Discard changes
          </Button>
        )}
        {state === 'conflict' && (
          <Button variant="secondary" onClick={onLoadLatest}>
            Discard draft and load latest
          </Button>
        )}
        <Button
          variant="primary"
          disabled={state !== 'dirty' && state !== 'error'}
          onClick={onSave}
        >
          Save review
        </Button>
        {state === 'saved' && nextStudent && (
          <Link href={nextStudent.href}>Next student: {nextStudent.name}</Link>
        )}
      </div>
    </section>
  )
}
