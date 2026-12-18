import { ButtonLink } from '@/components/ButtonLink'
import { Link } from '@/components/Link'
import { EmptyState } from '@/components/states'
import { UnderstandingStatus } from '@/components/status/UnderstandingStatus'
import { WorkStatus } from '@/components/status/WorkStatus'
import { Avatar } from '@/components/ui/Avatar'
import { Panel } from '@/components/ui/Panel'
import { weekNumber } from '@/features/curriculum/lessons'
import styles from './Overview.module.css'
import type { RosterRow } from '@/features/students/roster'
import type { School } from '@/server/storage/schools'

export const STUDENTS_ON_THIS_WEEK = 8

export function StudentsAtSchool({
  school,
  rows,
}: {
  school: School
  rows: RosterRow[]
}) {
  const rosterUrl = `/students?school=${school.id}`
  return (
    <Panel className={styles.panel} aria-labelledby="school-students-heading">
      <h2 id="school-students-heading">Students at {school.name}</h2>
      {rows.length === 0 ? (
        <EmptyState
          action={
            <div className={styles.actions}>
              <ButtonLink href={rosterUrl}>Add student</ButtonLink>
              <Link href={rosterUrl}>View students</Link>
            </div>
          }
        >
          <p>No students at {school.name} yet.</p>
        </EmptyState>
      ) : (
        <>
          <ul className={styles.students} role="list">
            {rows.slice(0, STUDENTS_ON_THIS_WEEK).map((row) => (
              <li key={row.id}>
                <span aria-hidden="true">
                  <Avatar name={row.name} />
                </span>
                <div className={styles.studentDetails}>
                  <strong>{row.name}</strong>
                  <p>Mentor: {row.mentorName}</p>
                  <p>
                    {row.work === 'not_checked' && row.understanding === null
                      ? `Week ${weekNumber(row.lessonId)} not reviewed`
                      : `${row.present} of ${row.total} deliverables present`}
                  </p>
                  {(row.work !== 'not_checked' ||
                    row.understanding !== null) && (
                    <div className={styles.actions}>
                      <WorkStatus status={row.work} />
                      {row.understanding !== null && (
                        <UnderstandingStatus value={row.understanding} />
                      )}
                    </div>
                  )}
                </div>
                <ButtonLink
                  href={`/students/${encodeURIComponent(row.id)}?lesson=${encodeURIComponent(row.lessonId)}`}
                  size="sm"
                >
                  Review <span className="sr-only">{row.name}</span>
                </ButtonLink>
              </li>
            ))}
          </ul>
          {rows.length > STUDENTS_ON_THIS_WEEK && (
            <Link href={rosterUrl}>
              View all {rows.length} students at {school.name}
            </Link>
          )}
        </>
      )}
    </Panel>
  )
}
