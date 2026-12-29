'use client'

import { useEffect, useId, useState } from 'react'

import { Link } from '@/components/Link'
import { StatusLabel } from '@/components/StatusLabel'
import { InlineError } from '@/components/states'
import { Field } from '@/components/ui/Field'
import { Panel } from '@/components/ui/Panel'
import { TextArea } from '@/components/ui/TextArea'
import { deliverableSummary } from '@/features/curriculum/progress'
import {
  notYetAssessedLabel,
  understandingOptions,
} from '@/features/curriculum/understanding'
import { ChoiceGroup } from '@/features/students/ChoiceGroup'
import { ReviewSaveBar } from './ReviewSaveBar'
import styles from './LessonReviewForm.module.css'
import type { SaveState } from './ReviewSaveBar'
import type { Lesson } from '@/features/curriculum/lessons'
import type { DeliverableState } from '@/features/curriculum/progress'
import type { UnderstandingState } from '@/features/curriculum/understanding'
import { nextStepLimit, normalizeNextStep } from './types'
import type { Detail } from './types'

type Saved = {
  deliverables: Record<string, DeliverableState>
  understanding: UnderstandingState
  nextStep?: string | null
}
type Baseline = Required<Saved>
// The form edits the Next step as text; an empty field means none.
type Values = Omit<Saved, 'nextStep'> & { nextStep: string }
type Props = {
  studentId: string
  lesson: Lesson
  initial?: Saved
  refresh(): Promise<Detail>
  onDirtyChange(dirty: boolean): void
  nextStudent?: { name: string; href: string }
}
const options: { value: DeliverableState; label: string }[] = [
  { value: 'not_yet_checked', label: 'Not yet checked' },
  { value: 'present', label: 'Present' },
  { value: 'not_yet_complete', label: 'Not yet complete' },
]
const nextStepHint =
  'Describe the work to do next, not the person. For example: Add alt text to the gallery images.'
function valuesFor(lesson: Lesson, initial?: Saved): Values {
  return {
    deliverables: Object.fromEntries(
      lesson.deliverables.map((item) => [
        item.id,
        initial?.deliverables[item.id] ?? 'not_yet_checked',
      ]),
    ),
    understanding: initial?.understanding ?? 'not_yet_assessed',
    nextStep: initial?.nextStep ?? '',
  }
}
function baselineFor(saved?: Saved): Baseline | null {
  return saved
    ? {
        deliverables: saved.deliverables,
        understanding: saved.understanding,
        nextStep: saved.nextStep ?? null,
      }
    : null
}
function limitMessage(length: number) {
  const left = nextStepLimit - length
  if (left <= 0) return 'No characters left.'
  return left <= 20 ? '20 characters or fewer left.' : ''
}

export function LessonReviewForm({
  studentId,
  lesson,
  initial,
  refresh,
  onDirtyChange,
  nextStudent,
}: Props) {
  const id = useId()
  const [values, setValues] = useState(() => valuesFor(lesson, initial))
  const [expected, setExpected] = useState(() => baselineFor(initial))
  const [state, setState] = useState<SaveState>('clean')
  const [reloadError, setReloadError] = useState('')
  const [refreshError, setRefreshError] = useState(false)
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])
  function change(next: Values) {
    setValues(next)
    setState((current) => (current === 'conflict' ? 'conflict' : 'dirty'))
    setReloadError('')
    setRefreshError(false)
    onDirtyChange(true)
  }
  function discard() {
    setValues(valuesFor(lesson, expected ?? undefined))
    setState('clean')
    setReloadError('')
    onDirtyChange(false)
  }
  async function save() {
    setState('saving')
    setRefreshError(false)
    const payload: Baseline = {
      deliverables: values.deliverables,
      understanding: values.understanding,
      nextStep: normalizeNextStep(values.nextStep),
    }
    try {
      const response = await fetch(
        `/api/students/${encodeURIComponent(studentId)}/reviews/${encodeURIComponent(lesson.id)}`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...payload, expected }),
        },
      )
      if (!response.ok) {
        setState(response.status === 409 ? 'conflict' : 'error')
        return
      }
      setExpected(payload)
      setValues(valuesFor(lesson, payload))
      setState('saved')
      onDirtyChange(false)
      try {
        await refresh()
      } catch {
        setRefreshError(true)
      }
    } catch {
      setState('error')
    }
  }
  async function loadLatest() {
    setState('saving')
    setReloadError('')
    try {
      const detail = await refresh()
      const latest = detail.reviews.find(
        (review) => review.lessonId === lesson.id,
      )
      setValues(valuesFor(lesson, latest))
      setExpected(baselineFor(latest))
      setState('clean')
      onDirtyChange(false)
    } catch {
      setState('conflict')
      setReloadError(
        'Unable to load the latest review. Your draft has not been discarded.',
      )
    }
  }
  const summary = deliverableSummary(lesson, values.deliverables)
  const selected = understandingOptions.find(
    (option) => option.value === values.understanding,
  )
  return (
    <div>
      <p className={styles.intro}>
        {lesson.description} <Link href={lesson.sourceUrl}>View lesson</Link>
      </p>
      <fieldset disabled={state === 'saving'} className={styles.fields}>
        <legend className="sr-only">{lesson.title} review</legend>
        <div className={styles.grid}>
          <Panel
            className={styles.panel}
            title="1. What did they build?"
            description="Observe the student's work."
            actions={
              <StatusLabel>{`${summary.present} of ${summary.total} present`}</StatusLabel>
            }
          >
            {lesson.deliverables.map((item) => (
              <ChoiceGroup
                key={item.id}
                legend={`${item.description}${item.required ? '' : ' (optional)'}`}
                name={`${id}-${item.id}`}
                options={options}
                value={values.deliverables[item.id]}
                onChange={(value) =>
                  change({
                    ...values,
                    deliverables: { ...values.deliverables, [item.id]: value },
                  })
                }
              />
            ))}
          </Panel>
          <Panel
            className={styles.panel}
            title="2. What do they understand?"
            description="Ask them to explain their work in their own words."
          >
            <div className={styles.prompt}>
              <p>
                <strong>Try asking</strong>
              </p>
              <p>
                {lesson.understandingPrompt ??
                  'No suggested question has been written for this lesson yet.'}
              </p>
            </div>
            <ChoiceGroup
              legend="Understanding"
              name={`${id}-understanding`}
              options={understandingOptions}
              value={values.understanding}
              onChange={(understanding) => change({ ...values, understanding })}
              onClear={() =>
                change({ ...values, understanding: 'not_yet_assessed' })
              }
              hint="Record what the student explained or demonstrated, separately from completed work."
            />
            <p className={styles.meaning} aria-live="polite">
              {selected
                ? `${selected.label}: ${selected.meaning}`
                : notYetAssessedLabel}
            </p>
          </Panel>
          <Panel
            className={`${styles.panel} ${styles.wide}`}
            title="3. Next step"
          >
            <Field
              id={`${id}-next-step`}
              label="Next step (optional)"
              hint={
                <>
                  <span>{nextStepHint}</span>{' '}
                  <span className={styles.count}>
                    {`${values.nextStep.length} of ${nextStepLimit} characters`}
                  </span>
                </>
              }
            >
              <TextArea
                maxLength={nextStepLimit}
                value={values.nextStep}
                onChange={(event) =>
                  change({ ...values, nextStep: event.target.value })
                }
              />
            </Field>
            <p
              className="sr-only"
              aria-live="polite"
              data-testid="next-step-limit"
            >
              {limitMessage(values.nextStep.length)}
            </p>
          </Panel>
        </div>
      </fieldset>
      {reloadError && <InlineError message={reloadError} />}
      {refreshError && (
        <InlineError message="The review was saved, but history could not be refreshed." />
      )}
      <ReviewSaveBar
        state={state}
        onSave={() => void save()}
        onDiscard={discard}
        onLoadLatest={() => void loadLatest()}
        nextStudent={nextStudent}
      />
    </div>
  )
}
