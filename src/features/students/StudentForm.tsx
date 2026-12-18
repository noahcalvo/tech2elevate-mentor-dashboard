'use client'

import { useEffect, useId, useRef, useState } from 'react'

import { InlineError } from '@/components/states'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { TextInput } from '@/components/ui/TextInput'
import { hasSchool } from '@/features/schools/context'
import styles from './StudentForm.module.css'

import type { ButtonVariant } from '@/components/ui/Button'
import type { FormEvent, RefObject } from 'react'
import type { School } from '@/server/storage/schools'

type StudentNames = { name: string; mentorName: string; schoolId: string }

export class StudentEditConflictError extends Error {}

type StudentFormProps = {
  initialName?: string
  initialMentorName?: string
  initialSchoolId?: string
  defaultSchoolId?: string
  schools: readonly School[]
  onSave: (values: StudentNames, expected?: StudentNames) => Promise<void>
  onLoadLatest?: () => Promise<StudentNames>
  onCancel?: () => void
  onDirtyChange?: (dirty: boolean) => void
  onBeforeSave?: (
    values: StudentNames,
    expected: StudentNames | null,
  ) => Promise<boolean>
  submitButtonRef?: RefObject<HTMLButtonElement | null>
  /** Use `secondary` when another primary action is on the page. */
  submitVariant?: ButtonVariant
}

export function StudentForm({
  initialName = '',
  initialMentorName = '',
  initialSchoolId,
  defaultSchoolId,
  schools,
  onSave,
  onLoadLatest,
  onCancel,
  onDirtyChange,
  onBeforeSave,
  submitButtonRef,
  submitVariant = 'primary',
}: StudentFormProps) {
  const id = useId()
  const [name, setName] = useState(initialName)
  const [mentorName, setMentorName] = useState(initialMentorName)
  const [schoolId, setSchoolId] = useState(
    initialSchoolId ?? defaultSchoolId ?? '',
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)
  // Only edits (an existing school) have saved values to compare against.
  const [expected, setExpected] = useState<StudentNames | null>(
    initialSchoolId
      ? {
          name: initialName,
          mentorName: initialMentorName,
          schoolId: initialSchoolId,
        }
      : null,
  )
  const [conflict, setConflict] = useState(false)
  const [saved, setSaved] = useState(false)
  const dirty =
    expected !== null &&
    (name !== expected.name ||
      mentorName !== expected.mentorName ||
      schoolId !== expected.schoolId)
  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || submitting.current || conflict) return

    const trimmed = { name: name.trim(), mentorName: mentorName.trim() }
    if (!trimmed.name || !trimmed.mentorName) {
      setError('Enter a student and mentor name.')
      return
    }
    if (!hasSchool(schools, schoolId)) {
      setError('Choose a school.')
      return
    }
    const values = { ...trimmed, schoolId }

    setError('')
    setSaved(false)
    submitting.current = true
    try {
      // Keep the submit button focusable while a school-move confirmation is open.
      if (onBeforeSave && !(await onBeforeSave(values, expected))) return
      setSaving(true)
      if (onLoadLatest && expected) await onSave(values, expected)
      else await onSave(values)
      setName(values.name)
      setMentorName(values.mentorName)
      setExpected(values)
      setSaved(true)
    } catch (reason) {
      if (reason instanceof StudentEditConflictError) {
        setConflict(true)
        setError(
          'Student details were changed by another mentor. Your draft has not been saved.',
        )
      } else {
        setError('The student could not be saved. Please try again.')
      }
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  async function loadLatest() {
    if (!onLoadLatest) return
    setSaving(true)
    try {
      const latest = await onLoadLatest()
      setName(latest.name)
      setMentorName(latest.mentorName)
      setSchoolId(latest.schoolId)
      setExpected(latest)
      setSaved(false)
      setConflict(false)
      setError('')
    } catch {
      setError(
        'The latest student details could not be loaded. Your draft has not been discarded.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <Field id={`${id}-name`} label="Student name">
        <TextInput
          value={name}
          maxLength={200}
          autoComplete="off"
          onChange={(event) => {
            setName(event.target.value)
            setSaved(false)
          }}
          disabled={saving}
          aria-invalid={Boolean(error) && !name.trim()}
          required
        />
      </Field>
      <Field id={`${id}-mentor`} label="Assigned mentor">
        <TextInput
          value={mentorName}
          maxLength={200}
          autoComplete="off"
          onChange={(event) => {
            setMentorName(event.target.value)
            setSaved(false)
          }}
          disabled={saving}
          aria-invalid={Boolean(error) && !mentorName.trim()}
          required
        />
      </Field>
      <Field id={`${id}-school`} label="School">
        <Select
          value={schoolId}
          required
          aria-invalid={Boolean(error) && !schoolId}
          disabled={saving}
          onChange={(event) => {
            setSchoolId(event.target.value)
            setSaved(false)
          }}
        >
          <option value="">Choose a school</option>
          {schoolId && !hasSchool(schools, schoolId) && (
            <option value={schoolId} disabled>
              {schoolId}
            </option>
          )}
          {schools
            .filter((school) => school.id !== 'all')
            .map((school) => (
              <option key={school.id} value={school.id}>
                {school.name}
              </option>
            ))}
        </Select>
      </Field>
      {error && <InlineError message={error} />}
      {onLoadLatest && (
        <p role="status" className={styles.status}>
          {saved ? 'Student details saved.' : ''}
        </p>
      )}
      <div className={styles.actions}>
        <Button
          ref={submitButtonRef}
          type="submit"
          variant={submitVariant}
          disabled={saving || conflict}
        >
          {saving ? 'Saving…' : 'Save student'}
        </Button>
        {conflict && (
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() => void loadLatest()}
          >
            Discard student draft and load latest
          </Button>
        )}
        {onCancel && (
          <Button variant="quiet" disabled={saving} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
