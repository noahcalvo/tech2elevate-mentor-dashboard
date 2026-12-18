'use client'

import { Settings } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useId, useRef, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { SchoolContextSelector } from '@/components/SchoolContextSelector'
import { InlineError, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Select } from '@/components/ui/Select'
import { useViewer } from '@/components/ViewerProvider'
import { lessons, weekNumber } from '@/features/curriculum/lessons'
import { useSchoolContext } from '@/features/schools/useSchoolContext'
import { useSchools } from '@/features/schools/useSchools'
import type { School } from '@/server/storage/schools'
import { ClassSettingsDialog } from './ClassSettingsDialog'
import { DeckPicker } from './DeckPicker'
import styles from './PresentPage.module.css'
import type { ComponentProps } from 'react'

function LessonDeckPicker(
  props: Omit<ComponentProps<typeof DeckPicker>, 'selectedId' | 'onSelect'>,
) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  return (
    <DeckPicker {...props} selectedId={selectedId} onSelect={setSelectedId} />
  )
}

export function PresentPage() {
  const { memberships } = useViewer()
  const { schools, error, reload } = useSchools()
  const { school, setSchool } = useSchoolContext(schools)
  const search = useSearchParams().toString()
  const router = useRouter()
  const pathname = usePathname()
  const lessonSelectId = useId()
  const settingsButton = useRef<HTMLButtonElement>(null)
  const [settingsSchool, setSettingsSchool] = useState<string | null>(null)
  const [schoolChanges, setSchoolChanges] = useState<
    Partial<Record<School['id'], School>>
  >({})

  const loadedSchool = schools?.find((item) => item.id === school)
  const activeSchool =
    loadedSchool && (schoolChanges[loadedSchool.id] ?? loadedSchool)
  const activeLessonId = activeSchool?.currentLessonId
  const mayChangeWeek =
    activeSchool &&
    memberships.some(
      (membership) =>
        membership.schoolId === activeSchool.id && membership.role === 'admin',
    )
  const requested = new URLSearchParams(search).get('lesson')
  const requestedLesson = lessons.find((item) => item.id === requested)
  const lesson =
    requestedLesson ??
    lessons.find((item) => item.id === activeLessonId) ??
    lessons[0]
  function chooseLesson(id: string) {
    const params = new URLSearchParams(search)
    params.set('lesson', id)
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title="Teach"
        description="Prepare slides and deliver the lesson without opening student records."
        action={
          mayChangeWeek && (
            <Button
              ref={settingsButton}
              variant="secondary"
              onClick={() => setSettingsSchool(activeSchool.id)}
            >
              <Settings size={16} aria-hidden />
              Class settings
            </Button>
          )
        }
      />
      {mayChangeWeek && settingsSchool === activeSchool.id && (
        <ClassSettingsDialog
          key={activeSchool.id}
          school={activeSchool}
          isOpen
          onClose={() => setSettingsSchool(null)}
          returnFocusRef={settingsButton}
          onChanged={(changed) =>
            setSchoolChanges((items) => ({ ...items, [changed.id]: changed }))
          }
        />
      )}
      <div className={styles.context}>
        <SchoolContextSelector
          schools={schools}
          value={school}
          onChange={setSchool}
        />
      </div>
      {error && (
        <InlineError
          message="The school's current week couldn't be loaded."
          onRetry={() => void reload()}
        />
      )}
      {!error && schools === null && !requestedLesson ? (
        <LoadingState label="Loading school lesson…" rows={1} />
      ) : (
        <LessonDeckPicker
          key={lesson.id}
          lessonId={lesson.id}
          onUploadToAnotherLesson={(deck) => chooseLesson(deck.lessonId)}
          session={
            <div className={styles.session}>
              <p className={styles.eyebrow}>
                {activeLessonId && activeLessonId !== lesson.id
                  ? 'Lesson preview'
                  : 'Current teaching session'}
              </p>
              <h2>
                Week {weekNumber(lesson.id)} — {lesson.title}
              </h2>
              {activeSchool &&
                activeLessonId &&
                activeLessonId !== lesson.id && (
                  <p>
                    This is not {activeSchool.name}&apos;s current week (Week{' '}
                    {weekNumber(activeLessonId)}).
                  </p>
                )}
            </div>
          }
          libraryControls={
            <div className={styles.libraryControls}>
              <Field id={lessonSelectId} label="Choose lesson">
                <Select
                  value={lesson.id}
                  onChange={(event) => chooseLesson(event.target.value)}
                >
                  {lessons.map((item) => (
                    <option key={item.id} value={item.id}>
                      Week {weekNumber(item.id)}: {item.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          }
        />
      )}
    </div>
  )
}
