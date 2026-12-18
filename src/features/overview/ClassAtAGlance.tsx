import { Link } from '@/components/Link'
import { Panel } from '@/components/ui/Panel'
import { countWork } from '@/features/students/roster'
import styles from './Overview.module.css'
import type { RosterRow } from '@/features/students/roster'
import type { School } from '@/server/storage/schools'

export function ClassAtAGlance({
  school,
  rows,
}: {
  school: School
  rows: RosterRow[]
}) {
  const counts = countWork(rows)
  const statuses = [
    { key: 'complete', label: 'Complete', count: counts.complete },
    {
      key: 'not_yet_complete',
      label: 'Not yet complete',
      count: counts.not_yet_complete,
    },
    { key: 'not_checked', label: 'Not checked', count: counts.not_checked },
  ]
  return (
    <Panel className={styles.panel} aria-labelledby="class-glance-heading">
      <div className={styles.snapshotHeader}>
        <h2 id="class-glance-heading">Class at a glance</h2>
        <Link href={`/students?school=${school.id}`}>View roster</Link>
      </div>
      <p>
        {rows.length} {rows.length === 1 ? 'student' : 'students'}
      </p>
      <div className={styles.actions}>
        {statuses.map(({ key, label, count }) => (
          <Link key={key} href={`/students?school=${school.id}&status=${key}`}>
            {count} {label}
          </Link>
        ))}
      </div>
      <div
        className={styles.snapshotBar}
        role="img"
        aria-label={`${counts.complete} complete, ${counts.not_yet_complete} not yet complete, ${counts.not_checked} not checked`}
      >
        {statuses.map(({ key, count }) => (
          <span key={key} data-status={key} style={{ flex: count }} />
        ))}
      </div>
      <p>Work completion is separate from understanding.</p>
    </Panel>
  )
}
