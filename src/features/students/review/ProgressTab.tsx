'use client'

import { useId, useState } from 'react'
import { Link } from '@/components/Link'
import { SectionHeader } from '@/components/SectionHeader'
import { useLeaveGuard } from '@/components/UnsavedChanges'
import { WorkStatus } from '@/components/status/WorkStatus'
import { UnderstandingStatus } from '@/components/status/UnderstandingStatus'
import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import { lessons, weekNumber } from '@/features/curriculum/lessons'
import { lessonStatus } from '@/features/curriculum/progress'
import { describeAuditEvent } from './auditEvents'
import { reviewHref } from './reviewUrl'
import type { Audit, Review } from './types'
import type { School } from '@/server/storage/schools'
import styles from './ProgressTab.module.css'

export function ProgressTab({
  studentId,
  reviews,
  audit,
  schools,
  currentLessonId,
}: {
  studentId: string
  reviews: Review[]
  audit: Audit[]
  schools: readonly School[]
  currentLessonId?: string
}) {
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const leaveGuard = useLeaveGuard()
  return (
    <Panel>
      <SectionHeader title="Lesson progress" />
      <ol className={styles.lessons} role="list">
        {lessons.map((lesson) => {
          const review = reviews.find((item) => item.lessonId === lesson.id)
          const week = weekNumber(lesson.id)
          return (
            <li key={lesson.id}>
              <p>
                Week {week}: {lesson.title}{' '}
                {lesson.id === currentLessonId && (
                  <strong className={styles.current}>Current week</strong>
                )}
              </p>
              <p>
                <WorkStatus
                  status={lessonStatus(lesson, review?.deliverables)}
                />{' '}
                · <UnderstandingStatus value={review?.understanding ?? null} />
              </p>
              <p>
                <Link
                  href={reviewHref(studentId, lesson.id)}
                  onClickCapture={leaveGuard}
                >
                  Open week {week} review
                </Link>
              </p>
            </li>
          )
        })}
      </ol>
      <Button
        variant="quiet"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        Recent changes ({audit.length})
      </Button>
      <div id={id} hidden={!expanded}>
        {audit.length === 0 ? (
          <p>No changes recorded yet.</p>
        ) : (
          <ol className={styles.history} role="list">
            {[...audit]
              .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
              .map((event, index) => {
                const description = describeAuditEvent(event, schools)
                return (
                  <li key={index}>
                    <p>
                      <time dateTime={event.createdAt}>{description.when}</time>{' '}
                      · {description.actor}
                    </p>
                    <p>{description.summary}</p>
                    {description.details.map((detail, i) => (
                      <p key={i}>{detail}</p>
                    ))}
                  </li>
                )
              })}
          </ol>
        )}
      </div>
    </Panel>
  )
}
