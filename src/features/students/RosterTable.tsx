import { Link } from '@/components/Link'
import { WorkStatus } from '@/components/status/WorkStatus'
import { Avatar } from '@/components/ui/Avatar'
import { Table } from '@/components/ui/Table'
import { weekNumber } from '@/features/curriculum/lessons'
import { understandingOption } from '@/features/curriculum/understanding'
import type { Lesson } from '@/features/curriculum/lessons'
import type { RosterRow } from './roster'
import styles from './RosterTable.module.css'

export function RosterTable({
  rows,
  showSchool,
  lessonFor,
}: {
  rows: RosterRow[]
  showSchool: boolean
  lessonFor(row: RosterRow): Lesson
}) {
  return (
    <Table
      className={styles.table}
      role="table"
      caption="Students, sorted by name"
    >
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">
            Student
          </th>
          {showSchool && (
            <th scope="col" role="columnheader">
              School
            </th>
          )}
          <th scope="col" role="columnheader">
            Mentor
          </th>
          {showSchool && (
            <th scope="col" role="columnheader">
              Week
            </th>
          )}
          <th scope="col" role="columnheader">
            Deliverables
          </th>
          <th scope="col" role="columnheader">
            Understanding
          </th>
          <th scope="col" role="columnheader">
            Action
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => {
          const week = weekNumber(lessonFor(row).id)
          return (
            <tr key={row.id} role="row">
              <th scope="row" role="rowheader">
                <span className={styles.name}>
                  <span aria-hidden="true">
                    <Avatar name={row.name} />
                  </span>
                  <span>{row.name}</span>
                </span>
              </th>
              {showSchool && (
                <td role="cell">
                  <span className={styles.mobileLabel} aria-hidden="true">
                    School
                  </span>
                  {row.schoolName}
                </td>
              )}
              <td role="cell">
                <span className={styles.mobileLabel} aria-hidden="true">
                  Mentor
                </span>
                {row.mentorName}
              </td>
              {showSchool && (
                <td role="cell">
                  <span className={styles.mobileLabel} aria-hidden="true">
                    Week
                  </span>
                  Week {week}
                </td>
              )}
              <td role="cell">
                <span className={styles.mobileLabel} aria-hidden="true">
                  Deliverables
                </span>
                <div>
                  <span className={styles.deliverables}>
                    {row.present} of {row.total}
                  </span>
                  <small className={styles.work}>
                    <WorkStatus status={row.work} />
                  </small>
                </div>
              </td>
              <td role="cell">
                <span className={styles.mobileLabel} aria-hidden="true">
                  Understanding
                </span>
                <span>
                  {row.understanding === null
                    ? 'Not reviewed'
                    : understandingOption(row.understanding).label}
                </span>
              </td>
              <td role="cell">
                <Link
                  href={`/students/${encodeURIComponent(row.id)}?lesson=${encodeURIComponent(row.lessonId)}`}
                  aria-label={`Review ${row.name}, week ${week}`}
                >
                  Review
                </Link>
              </td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
