'use client'

import { useEffect, useState } from 'react'
import { Check, Minus } from 'lucide-react'
import { Link } from '@/components/Link'
import { EmptyState, InlineError, LoadingState } from '@/components/states'
import { Table } from '@/components/ui/Table'
import { lessonsThrough } from '@/features/curriculum/lessons'
import { lessonStatusLabels } from '@/features/curriculum/progress'
import type { LessonStatus } from '@/features/curriculum/progress'
import type { StudentProgress } from '@/features/schools/progress'
import type { School } from '@/server/storage/schools'
import styles from './ProgressMatrix.module.css'

function CompletionMark({ status }: { status: LessonStatus }) {
  return (
    <span aria-hidden="true" className={`${styles.mark} ${styles[status]}`}>
      {status === 'complete' && <Check size={16} />}
      {status === 'not_yet_complete' && <Minus size={16} />}
    </span>
  )
}

type Data = { school: School; students: StudentProgress[] }
type Result = { key: string; data?: Data; error?: boolean }

export function ProgressMatrix({
  schoolId,
  query,
}: {
  schoolId: string
  query: string
}) {
  const [result, setResult] = useState<Result | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    async function load() {
      try {
        const response = await fetch(
          `/api/schools/${encodeURIComponent(schoolId)}/progress`,
          { cache: 'no-store' },
        )
        if (!response.ok) throw new Error('Unable to load')
        const data = (await response.json()) as Data
        if (active) setResult({ key: schoolId, data })
      } catch {
        if (active) setResult({ key: schoolId, error: true })
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [schoolId, attempt])
  const current = result?.key === schoolId ? result : null
  if (current?.error) {
    return (
      <InlineError
        message="Unable to load progress. Check the connection and try again."
        onRetry={() => {
          setResult(null)
          setAttempt((value) => value + 1)
        }}
      />
    )
  }
  if (!current?.data) return <LoadingState label="Loading progress…" />
  const { school, students } = current.data
  const visible = students.filter((student) =>
    student.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  )
  const weeks = lessonsThrough(school.currentLessonId)
  if (!students.length) {
    return (
      <EmptyState>
        <p>No students at {school.name} yet.</p>
      </EmptyState>
    )
  }
  if (!visible.length) {
    return (
      <EmptyState>
        <p>No students match your filters.</p>
      </EmptyState>
    )
  }
  return (
    <div className={styles.matrix}>
      <Table
        className={styles.table}
        scrollClassName={styles.scroll}
        scrollRegionLabel="Progress by week"
        caption={`Lesson completion at ${school.name}`}
        stickyFirstColumn
        stickyHeader
      >
        <thead>
          <tr>
            <th scope="col">Student</th>
            {weeks.map((lesson, index) => (
              <th key={lesson.id} scope="col">
                Week {index + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((student) => (
            <tr key={student.id}>
              <th scope="row">{student.name}</th>
              {weeks.map((lesson, index) => {
                const status = student.statuses[lesson.id] ?? 'not_checked'
                return (
                  <td key={lesson.id}>
                    <Link
                      href={`/students/${encodeURIComponent(student.id)}?lesson=${encodeURIComponent(lesson.id)}`}
                      className={styles.cell}
                      aria-label={`${student.name}, week ${index + 1}, ${lessonStatusLabels[status].toLowerCase()}`}
                    >
                      <CompletionMark status={status} />
                    </Link>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </Table>
      <ul className={styles.legend} role="list" aria-label="Legend">
        {(Object.keys(lessonStatusLabels) as LessonStatus[]).map((status) => (
          <li key={status}>
            <CompletionMark status={status} /> {lessonStatusLabels[status]}
          </li>
        ))}
      </ul>
    </div>
  )
}
