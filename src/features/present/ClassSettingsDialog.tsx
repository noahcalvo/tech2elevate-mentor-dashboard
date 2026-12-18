'use client'

import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field } from '@/components/ui/Field'
import { InlineAlert } from '@/components/ui/InlineAlert'
import { Select } from '@/components/ui/Select'
import { useId, useState } from 'react'
import type { RefObject } from 'react'
import { lessons, weekNumber } from '@/features/curriculum/lessons'
import { fetchSchools } from '@/features/schools/useSchools'
import type { School } from '@/server/storage/schools'
import styles from './ClassSettingsDialog.module.css'

export function ClassSettingsDialog({
  school,
  isOpen,
  onClose,
  onChanged,
  returnFocusRef,
}: {
  school: School
  isOpen: boolean
  onClose(): void
  onChanged(school: School): void
  returnFocusRef?: RefObject<HTMLButtonElement | null>
}) {
  const id = useId()
  const [current, setCurrent] = useState(school)
  const [selected, setSelected] = useState(school.currentLessonId)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function save() {
    setBusy(true)
    setProblem('')
    try {
      const response = await fetch(`/api/schools/${school.id}/current-lesson`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          lessonId: selected,
          expected: current.currentLessonId,
        }),
      })
      if (response.status === 409) {
        const schools = await fetchSchools()
        const latest = schools.find((item) => item.id === school.id)
        if (!latest || weekNumber(latest.currentLessonId) === undefined) {
          throw new Error('School not found')
        }
        setCurrent(latest)
        onChanged(latest)
        setProblem(
          `Someone else changed ${school.name}'s week to Week ${weekNumber(latest.currentLessonId)}. Choose again if needed.`,
        )
      } else {
        if (!response.ok) throw new Error('Unable to change the week')
        const changed = (await response.json()) as School
        onChanged(changed)
        onClose()
      }
    } catch {
      setProblem('Unable to change the week. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!isOpen) return null

  return (
    <Dialog
      title={`Class settings · ${school.name}`}
      open
      onClose={() => {
        if (!busy) onClose()
      }}
      returnFocusRef={returnFocusRef}
      className={styles.dialog}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy || selected === current.currentLessonId}
            onClick={() => void save()}
          >
            Change active week for {school.name}
          </Button>
        </>
      }
    >
      <div className={styles.content}>
        <Field id={id} label={`Active week for ${school.name}`}>
          <Select
            value={selected}
            disabled={busy}
            onChange={(event) => setSelected(event.target.value)}
          >
            {lessons.map((lesson, index) => (
              <option key={lesson.id} value={lesson.id}>
                Week {index + 1}: {lesson.title}
              </option>
            ))}
          </Select>
        </Field>
        <p className={styles.weeks}>
          <strong>Current: Week {weekNumber(current.currentLessonId)}</strong> →{' '}
          <strong>New: Week {weekNumber(selected)}</strong>
        </p>
        <InlineAlert>
          Changes This week and the default review week for everyone at{' '}
          {school.name}. Saved reviews are not changed.
        </InlineAlert>
        {problem && <InlineAlert tone="error">{problem}</InlineAlert>}
      </div>
    </Dialog>
  )
}
