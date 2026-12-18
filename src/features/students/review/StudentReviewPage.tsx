'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useId, useState } from 'react'

import { Link } from '@/components/Link'
import { PageBreadcrumbs } from '@/components/PageBreadcrumbs'
import { PageHeader } from '@/components/PageHeader'
import { SectionHeader } from '@/components/SectionHeader'
import {
  useConfirmLeave,
  useLeaveGuard,
  useReportUnsavedChanges,
} from '@/components/UnsavedChanges'
import { lessons, weekNumber } from '@/features/curriculum/lessons'
import { InlineError, LoadingState } from '@/components/states'
import { Avatar } from '@/components/ui/Avatar'
import { Field } from '@/components/ui/Field'
import { Panel } from '@/components/ui/Panel'
import { Select } from '@/components/ui/Select'
import { Tabs } from '@/components/ui/Tabs'
import { useSchools } from '@/features/schools/useSchools'
import { LessonReviewForm } from './LessonReviewForm'
import { ProgressTab } from './ProgressTab'
import { RecordTab } from './RecordTab'
import { rosterReturnUrl } from '@/features/students/returnTo'
import { parseReviewView, resolveReviewLesson, reviewHref } from './reviewUrl'
import styles from './StudentReviewPage.module.css'

import type { RosterRow } from '@/features/students/roster'
import type { Detail, PanelProps, ReviewView } from './types'

class RequestError extends Error {
  constructor(readonly status: number) {
    super('Request failed')
  }
}
async function requestJson(url: string, init?: RequestInit) {
  const response = await fetch(url, init)
  if (!response.ok) throw new RequestError(response.status)
  return response.json()
}
function loadErrorMessage(reason: unknown) {
  if (reason instanceof RequestError && reason.status === 401) {
    return 'Your session has ended. Sign in again to view this student.'
  }
  if (reason instanceof RequestError && reason.status === 404) {
    return 'This student could not be found. They may have been archived.'
  }
  return 'Unable to load this student.'
}

function ReviewPanel({
  detail,
  lessonId,
  refresh,
  onDirtyChange,
  revision,
  nextStudent,
}: PanelProps & {
  onDirtyChange: (dirty: boolean) => void
  revision: number
  nextStudent?: { name: string; href: string }
}) {
  const lesson = lessons.find((item) => item.id === lessonId) ?? lessons[0]
  return (
    <section>
      <SectionHeader
        title={lesson.title}
        description="Review work manually. Understanding estimates guide support, not rankings."
      />
      <div role="region" aria-label={lesson.title}>
        <LessonReviewForm
          key={`${detail.student.id}-${lesson.id}-${revision}`}
          lesson={lesson}
          initial={detail.reviews.find(
            (review) => review.lessonId === lesson.id,
          )}
          studentId={detail.student.id}
          refresh={refresh}
          onDirtyChange={onDirtyChange}
          nextStudent={nextStudent}
        />
      </div>
    </section>
  )
}

export function StudentReviewPage({ id }: { id: string }) {
  const router = useRouter()
  const search = useSearchParams()
  const requested = search.get('lesson')
  const view = parseReviewView(search.get('view'))
  const [detail, setDetail] = useState<Detail | null>(null)
  const { schools, error: schoolsError } = useSchools()
  const [roster, setRoster] = useState<{
    schoolId: string
    students: RosterRow[]
  } | null>(null)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [recordDirty, setRecordDirty] = useState(false)
  const [recordRevision, setRecordRevision] = useState(0)
  const [revision, setRevision] = useState(0)
  const selectId = useId()
  const url = `/api/students/${encodeURIComponent(id)}`
  async function refresh() {
    const data = (await requestJson(url, { cache: 'no-store' })) as Detail
    setDetail((current) =>
      current?.student.id === data.student.id ? data : current,
    )
    return data
  }
  useReportUnsavedChanges(dirty)
  const confirmLeave = useConfirmLeave(dirty || recordDirty)
  const leaveGuard = useLeaveGuard(dirty || recordDirty)
  useEffect(() => {
    let active = true
    requestJson(url, { cache: 'no-store' })
      .then((studentDetail: Detail) => {
        if (active) setDetail(studentDetail)
      })
      .catch((reason: unknown) => {
        if (active) setError(loadErrorMessage(reason))
      })
    return () => {
      active = false
    }
  }, [url])
  const schoolId = detail?.student.schoolId
  useEffect(() => {
    if (!schoolId) return undefined
    let active = true
    requestJson(`/api/roster?school=${encodeURIComponent(schoolId)}`, {
      cache: 'no-store',
    })
      .then((data: { students: RosterRow[] }) => {
        if (active) setRoster({ schoolId, students: data.students })
      })
      .catch(() => {
        if (active) setRoster(null)
      })
    return () => {
      active = false
    }
  }, [schoolId])
  const activeSchool = schools?.find(
    (school) => school.id === detail?.student.schoolId,
  )
  const schoolLessonId = activeSchool?.currentLessonId
  const currentLessonId = lessons.find(
    (lesson) => lesson.id === schoolLessonId,
  )?.id
  const lessonId = resolveReviewLesson(requested, currentLessonId)
  useEffect(() => {
    if (detail?.student.id === id && schools && requested !== lessonId) {
      router.replace(reviewHref(id, lessonId, view))
    }
  }, [detail, schools, requested, lessonId, router, id, view])
  useEffect(() => {
    if (!dirty && !recordDirty) return undefined
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, recordDirty])
  async function change(
    lesson: string,
    nextView: ReviewView,
    opener?: HTMLElement,
  ) {
    if (lesson === lessonId && nextView === view) return
    if (!(await confirmLeave(opener))) return
    if (dirty) {
      setDirty(false)
      setRevision((value) => value + 1)
    }
    if (recordDirty) {
      setRecordDirty(false)
      setRecordRevision((value) => value + 1)
    }
    router.replace(reviewHref(id, lesson, nextView))
  }

  if (!detail || detail.student.id !== id || (!schools && !schoolsError)) {
    return (
      <div className={styles.page}>
        <PageBreadcrumbs
          label="Student breadcrumb"
          items={[
            { label: 'Students', href: '/students' },
            { label: 'Student' },
          ]}
        />
        <PageHeader
          context="Student review"
          title={error ? 'Student unavailable' : 'Loading student'}
        />
        <Panel>
          {error ? (
            <InlineError message={error} />
          ) : (
            <LoadingState label="Loading student…" />
          )}
          <p>
            <Link href="/students">Return to students</Link>
          </p>
        </Panel>
      </div>
    )
  }
  const rosterUrl = rosterReturnUrl(detail.student.schoolId)
  const schoolLabel = activeSchool?.name ?? detail.student.schoolId
  const props: PanelProps = { detail, lessonId, refresh }
  const rows =
    roster?.schoolId === detail.student.schoolId ? roster.students : []
  const index = rows.findIndex((student) => student.id === id)
  const next = index >= 0 ? rows[index + 1] : undefined
  const nextStudent = next
    ? { name: next.name, href: reviewHref(next.id, lessonId) }
    : undefined
  return (
    <div className={styles.page}>
      <PageBreadcrumbs
        label="Student breadcrumb"
        items={[
          { label: 'Students', href: rosterUrl, onNavigate: leaveGuard },
          { label: detail.student.name },
        ]}
      />
      <div className={styles.profile}>
        <div className={styles.avatar} aria-hidden="true">
          <Avatar name={detail.student.name} />
        </div>
        <PageHeader
          title={detail.student.name}
          description={`${schoolLabel} · Mentor: ${detail.student.mentorName}`}
          action={
            <Link href={rosterUrl} onClickCapture={leaveGuard}>
              Back to roster
            </Link>
          }
        />
      </div>
      {schoolsError ? (
        <InlineError message="The school's current week couldn't be loaded." />
      ) : (
        !currentLessonId && (
          <p role="status">
            The school&apos;s current week couldn&apos;t be loaded.
          </p>
        )
      )}
      <Tabs
        label="Student profile"
        value={view}
        onChange={(name, opener) =>
          void change(lessonId, parseReviewView(name), opener)
        }
        tabs={[
          {
            value: 'review',
            label: 'Review',
            content: (
              <>
                {view === 'review' && (
                  <div className={styles.lessonContext}>
                    <p>
                      Week {weekNumber(lessonId)}
                      {currentLessonId &&
                        (lessonId === currentLessonId
                          ? ' · Current lesson'
                          : ` · Not ${schoolLabel}'s current week`)}
                    </p>
                    {currentLessonId && lessonId !== currentLessonId && (
                      <p>
                        <Link
                          href={reviewHref(id, currentLessonId)}
                          onClick={(event) => {
                            event.preventDefault()
                            void change(
                              currentLessonId,
                              'review',
                              event.currentTarget,
                            )
                          }}
                        >
                          Return to current week
                        </Link>
                      </p>
                    )}
                    <Field id={selectId} label="Change lesson">
                      <Select
                        value={lessonId}
                        onChange={(event) =>
                          void change(
                            event.currentTarget.value,
                            'review',
                            event.currentTarget,
                          )
                        }
                      >
                        {lessons.map((lesson, index) => (
                          <option key={lesson.id} value={lesson.id}>
                            Week {index + 1} · {lesson.title}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                )}
                <div onClickCapture={leaveGuard}>
                  <ReviewPanel
                    {...props}
                    onDirtyChange={setDirty}
                    revision={revision}
                    nextStudent={nextStudent}
                  />
                </div>
              </>
            ),
          },
          {
            value: 'progress',
            label: 'Progress',
            content: (
              <ProgressTab
                studentId={id}
                reviews={detail.reviews}
                audit={detail.audit}
                schools={schools ?? []}
                currentLessonId={currentLessonId}
              />
            ),
          },
          {
            value: 'record',
            label: 'Record',
            content: (
              <RecordTab
                key={`${id}-${recordRevision}`}
                student={detail.student}
                schools={schools ?? []}
                refresh={refresh}
                onDirtyChange={setRecordDirty}
              />
            ),
          },
        ]}
      />
    </div>
  )
}
