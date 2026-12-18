import { ChevronRight } from 'lucide-react'

import { Link } from '@/components/Link'
import { StatusLabel } from '@/components/StatusLabel'
import { Table } from '@/components/ui/Table'
import styles from './Curriculum.module.css'

import type { Lesson } from './lessons'

export function lessonNumber(lessons: readonly Lesson[], lessonId: string) {
  return String(lessons.findIndex((item) => item.id === lessonId) + 1).padStart(
    2,
    '0',
  )
}

function lessonHref(lesson: Lesson) {
  return `/curriculum/${encodeURIComponent(lesson.id)}`
}

type LessonListProps = {
  lessons: readonly Lesson[]
  currentLessonId?: string
}

export function LessonList({ lessons, currentLessonId }: LessonListProps) {
  const currentIndex = lessons.findIndex(
    (lesson) => lesson.id === currentLessonId,
  )
  return (
    <Table
      caption={<span className="sr-only">Lessons</span>}
      className={styles.table}
    >
      <thead>
        <tr>
          <th scope="col">Week</th>
          <th scope="col">Lesson</th>
          <th scope="col">Teaching status</th>
        </tr>
      </thead>
      <tbody>
        {lessons.map((lesson, index) => {
          const current = index === currentIndex
          const status = current
            ? 'Currently teaching'
            : index < currentIndex
              ? 'Previously taught'
              : 'Upcoming'
          return (
            <tr key={lesson.id}>
              <td className={styles.week}>Week {index + 1}</td>
              <td>
                <Link href={lessonHref(lesson)} className={styles.lessonLink}>
                  <span>
                    <span className="sr-only">Lesson {index + 1}: </span>
                    {lesson.title}
                  </span>
                  <ChevronRight size={14} aria-hidden />
                </Link>
                <p className={styles.lessonDescription}>{lesson.description}</p>
              </td>
              <td className={styles.teachingStatus}>
                {currentIndex < 0 ? (
                  '—'
                ) : (
                  <StatusLabel tone={current ? 'positive' : 'neutral'}>
                    {status}
                  </StatusLabel>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
