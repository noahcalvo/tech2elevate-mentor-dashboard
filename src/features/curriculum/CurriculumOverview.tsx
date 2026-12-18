'use client'

import { PageHeader } from '@/components/PageHeader'
import { SchoolContextSelector } from '@/components/SchoolContextSelector'
import { SectionHeader } from '@/components/SectionHeader'
import { InlineError } from '@/components/states'
import { Panel } from '@/components/ui/Panel'
import { useSchoolContext } from '@/features/schools/useSchoolContext'
import { useSchools } from '@/features/schools/useSchools'
import { LessonList } from './LessonList'
import { lessons } from './lessons'
import { MentorGuide } from './MentorGuide'
import styles from './Curriculum.module.css'

export function CurriculumOverview() {
  const { schools, error } = useSchools()
  const { school, setSchool } = useSchoolContext(schools)
  const activeSchool = schools?.find((item) => item.id === school)
  return (
    <div className={styles.page}>
      <PageHeader
        title="Curriculum"
        description="Explore the learning goals and deliverables for each lesson."
        action={
          schools !== null && (
            <SchoolContextSelector
              schools={schools}
              value={school}
              onChange={setSchool}
            />
          )
        }
      />
      {error && (
        <InlineError message="Unable to load the current school week." />
      )}
      <Panel className={styles.tablePanel}>
        <div className={styles.tableHeading}>
          <SectionHeader
            title="Lessons"
            description={`Storefront project · ${lessons.length} lessons in order`}
          />
        </div>
        <LessonList
          lessons={lessons}
          currentLessonId={activeSchool?.currentLessonId}
        />
      </Panel>
      <MentorGuide />
    </div>
  )
}
