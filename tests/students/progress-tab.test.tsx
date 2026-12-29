import { fireEvent, render, screen, within } from '@testing-library/react'
import { ProgressTab } from '../../src/features/students/review/ProgressTab'
import { describeAuditEvent } from '../../src/features/students/review/auditEvents'
import { sampleSchoolRows } from '../fixtures/sampleSchool'

const { schools } = sampleSchoolRows

const base = { actorName: 'Sam Okafor', createdAt: '2026-12-11T15:36:00Z' }
const created = {
  ...base,
  action: 'student.created',
  before: null,
  after: {
    name: 'Avery Chen',
    mentorName: 'Priya Natarajan',
    schoolId: 'school-maple',
    archived: false,
  },
}
const updated = {
  ...base,
  action: 'student.updated',
  before: { mentorName: 'Priya Natarajan' },
  after: { mentorName: 'Jordan Rivera' },
}
const archived = {
  ...base,
  action: 'student.archived',
  before: { archived: false },
  after: { archived: true },
}
const reviewed = {
  ...base,
  action: 'lesson.reviewed',
  before: null,
  after: {
    lessonId: 'week-4',
    understanding: 'needs_support',
    deliverables: { unknown: 'not_yet_checked' },
  },
}

it('formats each audit action using readable field and option labels', () => {
  expect(describeAuditEvent(created, schools)).toMatchObject({
    actor: 'Sam Okafor',
    summary: 'Student created',
    details: [
      'Student: Avery Chen',
      'Mentor: Priya Natarajan',
      'School: Maple Grove',
      'Archived: No',
    ],
  })
  expect(describeAuditEvent(updated, schools).details).toEqual([
    'Mentor: Priya Natarajan → Jordan Rivera',
  ])
  expect(describeAuditEvent(archived, schools)).toMatchObject({
    summary: 'Student archived',
    details: ['Archived: No → Yes'],
  })
  expect(
    describeAuditEvent(
      {
        ...base,
        action: 'student.restored',
        before: { archived: true },
        after: { archived: false },
      },
      schools,
    ),
  ).toMatchObject({
    summary: 'Student restored',
    details: ['Archived: Yes → No'],
  })
  expect(describeAuditEvent(reviewed, schools)).toMatchObject({
    summary: 'Reviewed Week 4: Generate Product Cards with JavaScript',
    details: ['Understanding: Needs support', 'Deliverable: Not yet checked'],
  })
})

it('says a next step changed, after the other review changes, without any text', () => {
  const changed = (after: Record<string, unknown>) =>
    describeAuditEvent(
      {
        ...reviewed,
        before: {
          lessonId: 'week-4',
          understanding: 'developing',
          deliverables: {},
        },
        after: {
          lessonId: 'week-4',
          understanding: 'developing',
          deliverables: {},
          ...after,
        },
      },
      schools,
    ).details
  expect(changed({ nextStepChanged: true })).toEqual(['Next step updated'])
  expect(
    changed({ understanding: 'confident', nextStepChanged: true }),
  ).toEqual(['Understanding: Developing → Confident', 'Next step updated'])
  expect(changed({})).toEqual([])
  expect(changed({ nextStepChanged: 'Add a footer.' })).toEqual([])
})

it('labels a cleared understanding in history', () => {
  expect(
    describeAuditEvent(
      {
        ...reviewed,
        before: { lessonId: 'week-4', understanding: 'confident' },
        after: { lessonId: 'week-4', understanding: 'not_yet_assessed' },
      },
      schools,
    ).details,
  ).toEqual(['Understanding: Confident → Not yet assessed'])
})

it('shows a historical school ID when it has no loaded name', () => {
  expect(
    describeAuditEvent(
      {
        ...updated,
        before: { schoolId: 'closed-school' },
        after: { schoolId: 'school-maple' },
      },
      schools,
    ).details,
  ).toEqual(['School: closed-school → Maple Grove'])
})

it('keeps recent changes collapsed, then shows newest first in plain language', () => {
  const events = [
    created,
    updated,
    archived,
    reviewed,
    { ...updated, createdAt: '2026-12-12T15:36:00Z' },
    created,
  ]
  render(
    <ProgressTab
      studentId="avery"
      reviews={[]}
      audit={events}
      schools={schools}
      currentLessonId="week-4"
    />,
  )
  const button = screen.getByRole('button', { name: 'Recent changes (6)' })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  // Verify that aria-controls points to the actual hidden disclosure panel.
  const panel = document.getElementById(button.getAttribute('aria-controls')!)!
  expect(panel).not.toBeVisible()
  fireEvent.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'true')
  expect(panel).toBeVisible()
  expect(
    within(panel).getByText(
      'Reviewed Week 4: Generate Product Cards with JavaScript',
    ),
  ).toBeInTheDocument()
  expect(
    within(panel).getAllByText('Mentor: Priya Natarajan → Jordan Rivera'),
  ).toHaveLength(2)
  expect(panel.textContent).not.toMatch(/_|week-4/)
  expect(within(panel).getAllByRole('listitem')[0]).toHaveTextContent(
    'Student updated',
  )
})
