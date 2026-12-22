'use client'

import { Plus } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'

import { Link } from '@/components/Link'
import { PageHeader } from '@/components/PageHeader'
import { SchoolContextSelector } from '@/components/SchoolContextSelector'
import { EmptyState, InlineError, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { Tabs } from '@/components/ui/Tabs'
import { TextInput } from '@/components/ui/TextInput'
import { lessons, weekNumber } from '@/features/curriculum/lessons'
import { useSchoolContext } from '@/features/schools/useSchoolContext'
import { useSchools } from '@/features/schools/useSchools'
import {
  applyStudentFilters,
  hasActiveFilters,
  parseStudentFilters,
  withStudentFilters,
} from './filters'
import { rememberRosterUrl, STUDENTS_FLASH_KEY } from './returnTo'
import { ArchivedStudentsDialog } from './ArchivedStudentsDialog'
import { buildRoster } from './roster'
import { RosterTable } from './RosterTable'
import { StudentForm } from './StudentForm'
import { ProgressMatrix } from './ProgressMatrix'
import { useSearchDraft } from './useSearchDraft'
import styles from './StudentList.module.css'
import type { StudentFilters, WorkFilter } from './filters'
import type { RosterRow } from './roster'
import type { School } from '@/server/storage/schools'

type Student = {
  id: string
  name: string
  mentorName: string
  schoolId: string
}
type Roster = { schools: School[]; students: RosterRow[] }
type Result = { key: string; data?: Roster; error?: boolean }

export function StudentList() {
  const id = useId()
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const filters = parseStudentFilters(new URLSearchParams(search))
  const [searchState, setSearchState] = useSearchDraft(filters.q)
  const { schools, error: schoolsError, reload: reloadSchools } = useSchools()
  const { school, setSchool } = useSchoolContext(schools, { allowAll: true })
  const key = `${school ?? ''}|${filters.lesson ?? ''}`
  const [result, setResult] = useState<Result | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [progressVersion, setProgressVersion] = useState(0)
  const [isAdding, setIsAdding] = useState(false)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const archivedButtonRef = useRef<HTMLButtonElement>(null)
  const [flash, setFlash] = useState('')
  const [added, setAdded] = useState<{
    student: Student
    hidden: boolean
    lessonId: string | null
  } | null>(null)

  useEffect(() => {
    try {
      const message = sessionStorage.getItem(STUDENTS_FLASH_KEY)
      if (message) {
        sessionStorage.removeItem(STUDENTS_FLASH_KEY)
        setFlash(message)
      }
    } catch {
      // Storage may be unavailable.
    }
  }, [])
  useEffect(() => {
    rememberRosterUrl(`${pathname}${search ? `?${search}` : ''}`)
  }, [pathname, search])
  useEffect(() => {
    setAdded(null)
  }, [school, filters.q, filters.mentor, filters.status])
  useEffect(() => {
    if (!school) return undefined
    let active = true
    const params = new URLSearchParams()
    if (school !== 'all') params.set('school', school)
    if (filters.lesson) params.set('lesson', filters.lesson)
    async function load() {
      try {
        const response = await fetch(
          `/api/roster${params.size ? `?${params}` : ''}`,
          { cache: 'no-store' },
        )
        if (!response.ok) throw new Error('Unable to load')
        const data = (await response.json()) as Roster
        if (active) setResult({ key, data })
      } catch {
        if (active) setResult({ key, error: true })
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [school, filters.lesson, key, attempt])

  const current = result?.key === key ? result : null
  const data = current?.data
  const rows = data?.students ?? []
  const visible = applyStudentFilters(rows, filters)
  const activeFilters = hasActiveFilters(filters)
  const mentors = [...new Set(rows.map((row) => row.mentorName))].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  )
  const selectedSchool = data?.schools.find((item) => item.id === school)
  const schoolLabel =
    schools?.find((item) => item.id === school)?.name ?? school
  const selectedLesson = lessons.find(
    (item) => item.id === (filters.lesson ?? selectedSchool?.currentLessonId),
  )

  function updateFilters(next: StudentFilters) {
    setAdded(null)
    const params = withStudentFilters(new URLSearchParams(search), next)
    router.replace(`${pathname}${params.size ? `?${params}` : ''}`, {
      scroll: false,
    })
  }
  function clearFilters() {
    setSearchState((current) => ({
      ...current,
      value: '',
      pending: [...current.pending, ''],
    }))
    updateFilters(
      filters.view === 'progress'
        ? { ...filters, q: '' }
        : { ...filters, q: '', mentor: '', status: 'all' },
    )
  }
  function closeDialog() {
    if (!isCreating) setIsAdding(false)
  }
  function openDialog(opener: HTMLButtonElement) {
    addButtonRef.current = opener
    setIsAdding(true)
  }

  function reloadActiveStudents() {
    // An earlier "was archived" message may no longer be true.
    setFlash('')
    setAttempt((value) => value + 1)
    setProgressVersion((value) => value + 1)
  }

  async function createStudent(values: Omit<Student, 'id'>) {
    setIsCreating(true)
    try {
      const response = await fetch('/api/students', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(values),
      })
      if (!response.ok) throw new Error('Unable to save')
      const student = (await response.json()) as Student
      const studentSchool = data?.schools.find(
        (item) => item.id === student.schoolId,
      )
      if (studentSchool) {
        const [row] = buildRoster(
          { schools: [studentSchool], students: [student], reviews: [] },
          filters.lesson ?? undefined,
        )
        const hidden =
          (school !== 'all' && student.schoolId !== school) ||
          (filters.view === 'progress'
            ? !row.name
                .toLowerCase()
                .includes(searchState.value.trim().toLowerCase())
            : applyStudentFilters([row], filters).length === 0)
        setAdded({ student, hidden, lessonId: row.lessonId })
        if (school === 'all' || student.schoolId === school) {
          setResult((previous) =>
            previous?.key === key && previous.data
              ? {
                  ...previous,
                  data: {
                    ...previous.data,
                    students: [...previous.data.students, row].sort(
                      (a, b) =>
                        a.name.localeCompare(b.name, undefined, {
                          sensitivity: 'base',
                        }) || a.id.localeCompare(b.id),
                    ),
                  },
                }
              : previous,
          )
        }
      } else {
        setAdded({
          student,
          hidden: true,
          lessonId: filters.lesson,
        })
        setAttempt((value) => value + 1)
      }
      setIsAdding(false)
      setProgressVersion((value) => value + 1)
    } finally {
      setIsCreating(false)
    }
  }

  const activeTabContent = (
    <>
      <div className={styles.toolbar} role="search">
        <Field
          id={`${id}-search`}
          label={
            filters.view === 'progress'
              ? 'Search students'
              : 'Search students or mentors'
          }
        >
          <TextInput
            type="search"
            value={searchState.value}
            autoComplete="off"
            onChange={(event) => {
              const value = event.target.value
              setSearchState((current) => ({
                ...current,
                value,
                pending: [...current.pending, value],
              }))
              updateFilters({ ...filters, q: value })
            }}
          />
        </Field>
        {filters.view === 'current' && (
          <>
            <Field id={`${id}-mentor`} label="Mentor">
              <Select
                value={filters.mentor}
                onChange={(event) =>
                  updateFilters({
                    ...filters,
                    q: searchState.value,
                    mentor: event.target.value,
                  })
                }
              >
                <option value="">All mentors</option>
                {mentors.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id={`${id}-status`} label="Status">
              <Select
                value={filters.status}
                onChange={(event) =>
                  updateFilters({
                    ...filters,
                    q: searchState.value,
                    status: event.target.value as WorkFilter,
                  })
                }
              >
                <option value="all">All statuses</option>
                <option value="complete">Complete</option>
                <option value="not_yet_complete">Not yet complete</option>
                <option value="not_checked">Not checked</option>
              </Select>
            </Field>
          </>
        )}
        {(filters.view === 'current' ? activeFilters : Boolean(filters.q)) && (
          <Button variant="quiet" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>
      <div className={styles.content}>
        {schoolsError ? (
          <InlineError
            message="Unable to load schools. Check the connection and try again."
            onRetry={() => void reloadSchools()}
          />
        ) : schools?.length === 0 ? null : filters.view === 'progress' ? (
          school === 'all' ? (
            <EmptyState>
              <p>Choose a school to see progress by week.</p>
            </EmptyState>
          ) : school ? (
            <ProgressMatrix
              key={progressVersion}
              schoolId={school}
              query={searchState.value}
            />
          ) : (
            <LoadingState label="Loading progress…" />
          )
        ) : current?.error ? (
          <InlineError
            message="Unable to load students. Check the connection and try again."
            onRetry={() => {
              setResult(null)
              setAttempt((value) => value + 1)
            }}
          />
        ) : !data ? (
          <LoadingState label="Loading students…" />
        ) : (
          <>
            {selectedLesson && (
              <p>
                Week {weekNumber(selectedLesson.id)} · {selectedLesson.title}
                {filters.lesson && (
                  <>
                    {' '}
                    · Not the current week{' '}
                    <Link
                      href={`${pathname}?${withStudentFilters(new URLSearchParams(search), { ...filters, lesson: null })}`}
                    >
                      Back to current week
                    </Link>
                  </>
                )}
              </p>
            )}
            {rows.length === 0 ? (
              <EmptyState
                action={
                  <Button
                    variant="secondary"
                    disabled={!schools?.length}
                    onClick={(event) => openDialog(event.currentTarget)}
                  >
                    Add student
                  </Button>
                }
              >
                <p>
                  {school && school !== 'all'
                    ? `No students at ${schoolLabel} yet`
                    : 'No students yet'}
                </p>
              </EmptyState>
            ) : visible.length === 0 ? (
              <EmptyState>
                <p>No students match your filters.</p>
              </EmptyState>
            ) : (
              <RosterTable
                rows={visible}
                showSchool={school === 'all'}
                lessonFor={(row) =>
                  lessons.find((lesson) => lesson.id === row.lessonId)!
                }
              />
            )}
            <p className={styles.count} aria-live="polite">
              Showing {visible.length} of {rows.length} students
            </p>
          </>
        )}
      </div>
    </>
  )

  return (
    <div className={styles.page}>
      <PageHeader
        title="Students"
        description="Find a student and open their current lesson review."
        action={
          <div className={styles.headerActions}>
            <SchoolContextSelector
              schools={schools}
              value={school}
              onChange={(next) => {
                setAdded(null)
                setSchool(next)
              }}
              allowAll
            />
            <Button
              ref={archivedButtonRef}
              variant="secondary"
              disabled={!school || !schools?.length}
              onClick={() => setShowArchived(true)}
            >
              Archived students
            </Button>
            <Button
              disabled={!data || !schools?.length}
              onClick={(event) => openDialog(event.currentTarget)}
            >
              <Plus size={16} aria-hidden />
              Add student
            </Button>
          </div>
        }
      />
      {flash && (
        <p role="status" className={styles.notice}>
          {flash}
        </p>
      )}
      {added && (
        <p role="status" className={styles.notice}>
          {added.student.name} was added.
          {added.hidden && ' They are hidden by the current filters.'}{' '}
          <Link
            href={`/students/${encodeURIComponent(added.student.id)}${added.lessonId ? `?lesson=${encodeURIComponent(added.lessonId)}` : ''}`}
          >
            Review {added.student.name}
          </Link>
        </p>
      )}
      <Tabs
        label="Student roster views"
        value={filters.view}
        onChange={(view) => {
          if (view === filters.view) return
          updateFilters({
            ...filters,
            q: searchState.value,
            view: view === 'progress' ? 'progress' : 'current',
          })
        }}
        tabs={[
          { value: 'current', label: 'Current week' },
          { value: 'progress', label: 'Progress by week' },
        ].map((tab) => ({
          ...tab,
          content: tab.value === filters.view ? activeTabContent : null,
        }))}
      />
      {showArchived && school && schools && (
        <ArchivedStudentsDialog
          key={school}
          school={school}
          schools={schools}
          returnFocusRef={archivedButtonRef}
          onActiveStudentsChanged={reloadActiveStudents}
          onClose={() => setShowArchived(false)}
        />
      )}
      {isAdding && schools && (
        <Dialog
          title="Add student"
          open
          onClose={closeDialog}
          returnFocusRef={addButtonRef}
        >
          <p className={styles.dialogIntro}>
            Create a student record and assign a mentor and school. Use
            synthetic data only.
          </p>
          <StudentForm
            schools={schools}
            defaultSchoolId={school && school !== 'all' ? school : undefined}
            onSave={createStudent}
            onCancel={closeDialog}
          />
        </Dialog>
      )}
    </div>
  )
}
