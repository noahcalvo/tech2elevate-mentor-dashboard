import { Users } from 'lucide-react'

import { ButtonLink } from '@/components/ButtonLink'
import { PageBreadcrumbs } from '@/components/PageBreadcrumbs'
import { PageHeader } from '@/components/PageHeader'
import { StatusLabel } from '@/components/StatusLabel'
import { Link } from '@/components/Link'
import { Panel } from '@/components/ui/Panel'
import { lessons, weekNumber } from './lessons'
import styles from './Curriculum.module.css'

import type { Lesson } from './lessons'

export function LessonDetail({ lesson }: { lesson: Lesson }) {
  return (
    <div className={styles.page}>
      <PageBreadcrumbs
        label="Lesson breadcrumb"
        items={[
          { label: 'Curriculum', href: '/curriculum' },
          { label: lesson.title },
        ]}
      />
      <PageHeader
        context={`Week ${weekNumber(lesson.id)} of ${lessons.length}`}
        title={lesson.title}
        description={lesson.description}
        action={
          <ButtonLink
            href={`/students?lesson=${encodeURIComponent(lesson.id)}`}
            variant="primary"
          >
            <Users size={16} aria-hidden />
            Review a student
          </ButtonLink>
        }
      />
      <div className={styles.plan}>
        <Panel title="What students will learn" className={styles.planPanel}>
          <ul className={styles.topics} role="list">
            {lesson.topics.map((topic, index) => (
              <li key={topic}>
                <span aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span>{topic}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <div className={styles.planStack}>
          <Panel
            className={styles.planPanel}
            title="What students should build"
            description="Observe the student's work before reviewing understanding."
          >
            <ol className={styles.deliverables} role="list">
              {lesson.deliverables.map((deliverable, index) => (
                <li key={deliverable.id}>
                  <span className={styles.marker} aria-hidden="true">
                    {index + 1}
                  </span>
                  <span>
                    {deliverable.description}{' '}
                    {!deliverable.required && (
                      <StatusLabel>Optional</StatusLabel>
                    )}
                  </span>
                </li>
              ))}
            </ol>
            <p className={styles.planNote}>
              These are lesson criteria, not student completion indicators.
            </p>
          </Panel>
          <Panel className={styles.planPanel} title="Check for understanding">
            {lesson.understandingPrompt ? (
              <div className={styles.prompt}>
                <p>
                  <strong>Suggested open-ended question</strong>
                </p>
                <p>{lesson.understandingPrompt}</p>
              </div>
            ) : (
              <p className={styles.planNote}>
                No suggested question has been written for this lesson yet.
              </p>
            )}
            <p className={styles.planNote}>
              Ask students to explain or apply the idea in their own words. A
              working storefront is not proof of understanding.
            </p>
            <div className={styles.planLinks}>
              <Link href={lesson.sourceUrl}>
                View {lesson.title} lesson on tech2elevate.com
              </Link>
              <Link href={`/present?lesson=${lesson.id}`}>
                Presenter materials
              </Link>
              <Link href="/curriculum#mentor-guide">Mentor guide</Link>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
