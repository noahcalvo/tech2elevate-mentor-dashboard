import { lessonStatusLabels } from '@/features/curriculum/progress'
import type { LessonStatus } from '@/features/curriculum/progress'
import styles from './WorkStatus.module.css'

export function WorkStatus({ status }: { status: LessonStatus }) {
  return (
    <span>
      <span
        className={`${styles.icon} ${status === 'complete' ? styles.complete : ''}`}
        role="presentation"
        aria-hidden="true"
      />{' '}
      {lessonStatusLabels[status]}
    </span>
  )
}
