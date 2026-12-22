'use client'

import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

import { EmptyState, InlineError, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import styles from './ArchivedStudentsDialog.module.css'

import type { SchoolChoice } from '@/features/schools/context'
import type { School } from '@/server/storage/schools'

type ArchivedStudent = {
  id: string
  name: string
  mentorName: string
  schoolId: string
}

export function ArchivedStudentsDialog({
  school,
  schools,
  returnFocusRef,
  onActiveStudentsChanged,
  onClose,
}: {
  school: SchoolChoice
  schools: readonly School[]
  returnFocusRef: RefObject<HTMLElement | null>
  onActiveStudentsChanged(): void
  onClose(): void
}) {
  const [students, setStudents] = useState<ArchivedStudent[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<{
    message: string
    failed?: boolean
  } | null>(null)
  const outcomeRef = useRef<HTMLParagraphElement>(null)

  const schoolName = (id: string) =>
    schools.find((item) => item.id === id)?.name ?? id
  const place = school === 'all' ? 'your schools' : schoolName(school)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const response = await fetch(
          `/api/students/archived${school === 'all' ? '' : `?school=${encodeURIComponent(school)}`}`,
          { cache: 'no-store' },
        )
        if (!response.ok) throw new Error('Unable to load')
        const data = (await response.json()) as ArchivedStudent[]
        if (active) setStudents(data)
      } catch {
        if (active) setLoadFailed(true)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [school, attempt])

  // Restoring removes or disables the button that had focus.
  useEffect(() => {
    if (outcome) outcomeRef.current?.focus()
  }, [outcome])

  function reload() {
    setStudents(null)
    setLoadFailed(false)
    setAttempt((value) => value + 1)
  }

  async function restore(student: ArchivedStudent) {
    if (restoringId) return
    setRestoringId(student.id)
    setOutcome(null)
    try {
      const response = await fetch(
        `/api/students/${encodeURIComponent(student.id)}/restore`,
        { method: 'POST', headers: { 'content-type': 'application/json' } },
      )
      if (response.ok) {
        setStudents(
          (current) => current?.filter(({ id }) => id !== student.id) ?? null,
        )
        setOutcome({
          message: `${student.name} was restored to the active list.`,
        })
        onActiveStudentsChanged()
      } else if (response.status === 409 || response.status === 404) {
        setOutcome({
          message:
            response.status === 409
              ? `${student.name} was already restored, so nothing changed.`
              : `${student.name} is no longer available to restore.`,
        })
        reload()
        onActiveStudentsChanged()
      } else {
        throw new Error('Unable to restore')
      }
    } catch {
      setOutcome({
        message: `Unable to restore ${student.name}. Check the connection and try again.`,
        failed: true,
      })
    } finally {
      setRestoringId(null)
    }
  }

  return (
    <Dialog
      open
      title="Archived students"
      returnFocusRef={returnFocusRef}
      onClose={() => {
        if (!restoringId) onClose()
      }}
      footer={
        <Button
          variant="secondary"
          disabled={restoringId !== null}
          onClick={onClose}
        >
          Close
        </Button>
      }
    >
      <p className={styles.intro}>
        Archived students at {place}. Restoring a student returns them to the
        active list with their reviews and history.
      </p>
      {outcome && (
        <p
          ref={outcomeRef}
          tabIndex={-1}
          role={outcome.failed ? 'alert' : 'status'}
          className={outcome.failed ? styles.failed : styles.outcome}
        >
          {outcome.message}
        </p>
      )}
      {loadFailed ? (
        <InlineError
          message="Unable to load archived students. Check the connection and try again."
          onRetry={reload}
        />
      ) : !students ? (
        <LoadingState label="Loading archived students…" />
      ) : students.length === 0 ? (
        <EmptyState>
          <p>No archived students at {place}.</p>
        </EmptyState>
      ) : (
        <ul className={styles.list}>
          {students.map((student) => (
            <li key={student.id}>
              <div className={styles.student}>
                <strong>{student.name}</strong>
                <span className={styles.details}>
                  {school === 'all' && `${schoolName(student.schoolId)} · `}
                  Mentor: {student.mentorName}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Restore ${student.name}`}
                loading={restoringId === student.id}
                disabled={restoringId !== null}
                onClick={() => void restore(student)}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
