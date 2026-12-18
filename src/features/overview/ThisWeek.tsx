'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Link } from '@/components/Link'
import { PageHeader } from '@/components/PageHeader'
import { SchoolContextSelector } from '@/components/SchoolContextSelector'
import { InlineError, LoadingState } from '@/components/states'
import { InlineAlert } from '@/components/ui/InlineAlert'
import { Panel } from '@/components/ui/Panel'
import { lessons, weekNumber } from '@/features/curriculum/lessons'
import { useSchoolContext } from '@/features/schools/useSchoolContext'
import { useSchools } from '@/features/schools/useSchools'
import { StudentsAtSchool } from './StudentsAtSchool'
import { LessonBrief } from './LessonBrief'
import { ClassAtAGlance } from './ClassAtAGlance'
import styles from './Overview.module.css'
import type { RosterRow } from '@/features/students/roster'
import type { School } from '@/server/storage/schools'

type Result =
  | { status: 'ready'; school: School; rows: RosterRow[] }
  | { status: 'unauthorized' }
  | { status: 'failed' }

async function loadRoster(id: string): Promise<Result> {
  try {
    const response = await fetch(
      `/api/roster?school=${encodeURIComponent(id)}`,
      {
        cache: 'no-store',
      },
    )
    if (response.status === 401) return { status: 'unauthorized' }
    if (!response.ok) return { status: 'failed' }
    const data = (await response.json()) as {
      schools: School[]
      students: RosterRow[]
    }
    const school = data.schools.find((item) => item.id === id)
    return school
      ? { status: 'ready', school, rows: data.students }
      : { status: 'failed' }
  } catch {
    return { status: 'failed' }
  }
}

export function ThisWeek() {
  const alreadyMember = useSearchParams().get('invite') === 'already-member'
  const { schools, error, reload } = useSchools()
  const { school: schoolId, setSchool } = useSchoolContext(schools)
  const schoolLabel =
    schools?.find((school) => school.id === schoolId)?.name ?? schoolId
  const [loaded, setLoaded] = useState<{
    schoolId: string
    result: Result
  } | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!schoolId) return undefined
    let active = true
    void loadRoster(schoolId).then((result) => {
      if (active) setLoaded({ schoolId, result })
    })
    return () => {
      active = false
    }
  }, [schoolId, attempt])

  const result = loaded?.schoolId === schoolId ? loaded.result : null
  const currentSchool = result?.status === 'ready' ? result.school : null
  const lesson = lessons.find(
    (item) => item.id === currentSchool?.currentLessonId,
  )
  const week = lesson ? weekNumber(lesson.id) : undefined
  const selector = (
    <SchoolContextSelector
      schools={schools}
      value={schoolId}
      onChange={setSchool}
    />
  )

  return (
    <div className={styles.page}>
      <PageHeader
        title="Overview"
        description="A shared view of what we’re teaching and where we left off."
        action={schools !== null ? selector : undefined}
      />
      {alreadyMember && (
        <InlineAlert>You are already a member of this school.</InlineAlert>
      )}
      {error ? (
        <InlineError
          message="Unable to load schools."
          onRetry={() => void reload()}
        />
      ) : schools === null ? (
        <LoadingState label="Loading schools…" />
      ) : !schoolId ? (
        schools.length > 0 && (
          <Panel className={styles.panel}>
            <p>Choose a school to see this week&apos;s lesson and students.</p>
          </Panel>
        )
      ) : !result ? (
        <LoadingState label={`Loading ${schoolLabel}…`} />
      ) : result.status === 'unauthorized' ? (
        <InlineError message="Your session has ended. Sign in again to view this class." />
      ) : result.status === 'failed' ? (
        <InlineError
          message={`Unable to load ${schoolLabel}.`}
          onRetry={() => {
            setLoaded(null)
            setAttempt((n) => n + 1)
          }}
        />
      ) : !lesson || !week ? (
        <Panel className={styles.panel}>
          <p>No active week is set for {result.school.name}.</p>
          <Link href="/present">Go to Class settings</Link>
        </Panel>
      ) : (
        <>
          <section
            className={styles.banner}
            aria-labelledby="week-lesson-heading"
          >
            <p className={styles.activeLabel}>Currently teaching</p>
            <p className={styles.week}>
              Week {week} of {lessons.length}
            </p>
            <h2 id="week-lesson-heading">{lesson.title}</h2>
            <p>{lesson.description}</p>
          </section>
          <div className={styles.grid}>
            <StudentsAtSchool school={result.school} rows={result.rows} />
            <div className={styles.stack}>
              <LessonBrief lesson={lesson} />
              {result.rows.length > 0 && (
                <ClassAtAGlance school={result.school} rows={result.rows} />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
