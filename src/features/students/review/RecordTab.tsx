'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { SectionHeader } from '@/components/SectionHeader'
import { InlineError } from '@/components/states'
import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import {
  useConfirmLeave,
  useReportUnsavedChanges,
} from '@/components/UnsavedChanges'
import {
  StudentEditConflictError,
  StudentForm,
} from '@/features/students/StudentForm'
import {
  rosterReturnUrl,
  STUDENTS_FLASH_KEY,
} from '@/features/students/returnTo'
import type { Detail, Student } from './types'
import type { School } from '@/server/storage/schools'
import styles from './RecordTab.module.css'

type Values = Pick<Student, 'name' | 'mentorName' | 'schoolId'>

export function RecordTab({
  student,
  schools,
  refresh,
  onDirtyChange,
}: {
  student: Student
  schools: readonly School[]
  refresh(): Promise<Detail>
  onDirtyChange(dirty: boolean): void
}) {
  const router = useRouter()
  const [savedStudent, setSavedStudent] = useState<Values>(student)
  const [editing, setEditing] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [move, setMove] = useState<Values | null>(null)
  const saveButtonRef = useRef<HTMLButtonElement>(null)
  const archiveButtonRef = useRef<HTMLButtonElement>(null)
  const resolveMove = useRef<((allowed: boolean) => void) | null>(null)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [archiveError, setArchiveError] = useState('')
  const [refreshError, setRefreshError] = useState('')
  const url = `/api/students/${encodeURIComponent(student.id)}`
  useReportUnsavedChanges(dirty)
  const confirmLeave = useConfirmLeave(dirty)
  const labelForSchool = (id: string) =>
    schools.find((school) => school.id === id)?.name ?? id
  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])
  useEffect(() => {
    setSavedStudent(student)
  }, [student])
  useEffect(
    () => () => {
      resolveMove.current?.(false)
    },
    [],
  )

  function beforeSave(values: Values, expected: Values | null) {
    if (!expected || expected.schoolId === values.schoolId) {
      return Promise.resolve(true)
    }
    setMove(values)
    return new Promise<boolean>((resolve) => {
      resolveMove.current = resolve
    })
  }
  function finishMove(allowed: boolean) {
    setMove(null)
    resolveMove.current?.(allowed)
    resolveMove.current = null
  }
  async function save(values: Values, expected?: Values) {
    const response = await fetch(url, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...values, expected }),
    })
    if (response.status === 409) throw new StudentEditConflictError()
    if (!response.ok) throw new Error('Unable to save')
    setSavedStudent(values)
    setRefreshError('')
    try {
      await refresh()
    } catch {
      setRefreshError(
        'The student was saved, but history could not be refreshed.',
      )
    }
  }
  async function archive() {
    if (archiving) return
    setArchiving(true)
    setArchiveError('')
    try {
      const response = await fetch(url, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
      })
      if (!response.ok) throw new Error('Unable to archive')
      try {
        sessionStorage.setItem(
          STUDENTS_FLASH_KEY,
          `${savedStudent.name} was archived.`,
        )
      } catch {
        /* Storage may be unavailable. */
      }
      router.push(rosterReturnUrl(savedStudent.schoolId))
    } catch {
      setArchiveError('Unable to archive this student.')
    } finally {
      setArchiving(false)
    }
  }
  async function openArchive() {
    if (!(await confirmLeave(archiveButtonRef.current ?? undefined))) return
    setDirty(false)
    setEditing(false)
    setArchiveError('')
    setConfirmArchive(true)
  }
  return (
    <Panel className={styles.record}>
      <SectionHeader title="Student details" />
      {editing ? (
        <StudentForm
          schools={schools}
          initialName={savedStudent.name}
          initialMentorName={savedStudent.mentorName}
          initialSchoolId={savedStudent.schoolId}
          onSave={save}
          onBeforeSave={beforeSave}
          submitButtonRef={saveButtonRef}
          onLoadLatest={async () => (await refresh()).student}
          onDirtyChange={setDirty}
          onCancel={() => {
            setDirty(false)
            setEditing(false)
          }}
          submitVariant="secondary"
        />
      ) : (
        <>
          <dl className={styles.details}>
            <dt>Student name</dt>
            <dd>{savedStudent.name}</dd>
            <dt>School</dt>
            <dd>{labelForSchool(savedStudent.schoolId)}</dd>
            <dt>Assigned mentor</dt>
            <dd>{savedStudent.mentorName}</dd>
          </dl>
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit student
          </Button>
        </>
      )}
      {refreshError && <InlineError message={refreshError} />}
      <section className={styles.archive}>
        <SectionHeader title="Archive student" />
        <p>
          Archiving removes {savedStudent.name} from active rosters. Their
          history is kept.
        </p>
        <Button
          ref={archiveButtonRef}
          variant="danger"
          onClick={() => void openArchive()}
        >
          Archive student
        </Button>
      </section>
      <ConfirmDialog
        isOpen={Boolean(move)}
        returnFocusRef={saveButtonRef}
        heading={`Move ${savedStudent.name} to ${move ? labelForSchool(move.schoolId) : ''}?`}
        confirmLabel="Move student"
        onConfirm={() => finishMove(true)}
        onCancel={() => finishMove(false)}
      >
        <p>Their saved reviews stay with them.</p>
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={confirmArchive}
        returnFocusRef={archiveButtonRef}
        heading={`Archive ${savedStudent.name}?`}
        confirmLabel="Archive student"
        tone="destructive"
        isBusy={archiving}
        error={archiveError}
        onConfirm={() => void archive()}
        onCancel={() => setConfirmArchive(false)}
      >
        <p>
          They will be removed from the active roster. Their history is kept.
        </p>
      </ConfirmDialog>
    </Panel>
  )
}
