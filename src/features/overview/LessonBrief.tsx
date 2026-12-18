import { Link } from '@/components/Link'
import { Panel } from '@/components/ui/Panel'
import styles from './Overview.module.css'
import type { Lesson } from '@/features/curriculum/lessons'

export function LessonBrief({ lesson }: { lesson: Lesson }) {
  return (
    <Panel className={styles.panel} aria-labelledby="lesson-brief-heading">
      <h2 id="lesson-brief-heading">Lesson brief</h2>
      <h3>Topics</h3>
      <ol className={styles.briefList} role="list">
        {(lesson.briefTopics ?? lesson.topics).map((topic, index) => (
          <li key={topic}>
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <span>{topic}</span>
          </li>
        ))}
      </ol>
      <h3>Deliverables</h3>
      <ol className={styles.briefList} role="list">
        {lesson.deliverables.map((item, index) => (
          <li key={item.id}>
            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <span>{item.description}</span>
          </li>
        ))}
      </ol>
      <Link href={`/curriculum/${lesson.id}`}>Full lesson guide</Link>
    </Panel>
  )
}
