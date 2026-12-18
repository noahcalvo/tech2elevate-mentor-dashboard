import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'

import { StudentForm } from '../../src/features/students/StudentForm'
import { sampleSchoolRows } from '../fixtures/sampleSchool'

const schools = [
  { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-2' },
  ...sampleSchoolRows.schools,
  { id: 'test-school', name: 'Test school', currentLessonId: 'week-1' },
]

it('preselects a default school without treating the form as an edit', async () => {
  const save = jest.fn().mockResolvedValue(undefined)
  render(
    <StudentForm
      schools={schools}
      defaultSchoolId="school-maple"
      onSave={save}
      onLoadLatest={jest.fn()}
    />,
  )
  expect(screen.getByLabelText('School')).toHaveValue('school-maple')
  fireEvent.change(screen.getByLabelText('Student name'), {
    target: { value: 'Avery Chen' },
  })
  fireEvent.change(screen.getByLabelText('Assigned mentor'), {
    target: { value: 'Jordan Rivera' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith({
      name: 'Avery Chen',
      mentorName: 'Jordan Rivera',
      schoolId: 'school-maple',
    }),
  )
})

it('submits the names entered by the mentor', async () => {
  const save = jest.fn().mockResolvedValue(undefined)
  render(<StudentForm schools={schools} onSave={save} />)

  fireEvent.change(screen.getByLabelText('Student name'), {
    target: { value: '  Test Student  ' },
  })
  fireEvent.change(screen.getByLabelText('Assigned mentor'), {
    target: { value: '  Test Mentor  ' },
  })
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'school-maple' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))

  await waitFor(() =>
    expect(save).toHaveBeenCalledWith({
      name: 'Test Student',
      mentorName: 'Test Mentor',
      schoolId: 'school-maple',
    }),
  )
})

it('offers each school after a blank choice and requires one', async () => {
  const save = jest.fn().mockResolvedValue(undefined)
  render(<StudentForm schools={schools} onSave={save} />)

  const school = screen.getByRole('combobox', { name: 'School' })
  expect(
    within(school)
      .getAllByRole('option')
      .map((option) => [option.textContent, option.getAttribute('value')]),
  ).toEqual([
    ['Choose a school', ''],
    ['Lakeside', 'school-lake'],
    ['Maple Grove', 'school-maple'],
    ['Test school', 'test-school'],
  ])

  fireEvent.change(screen.getByLabelText('Student name'), {
    target: { value: 'Test Student' },
  })
  fireEvent.change(screen.getByLabelText('Assigned mentor'), {
    target: { value: 'Test Mentor' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Choose a school.')
  expect(save).not.toHaveBeenCalled()
})

it('sends the saved school as the expected value when editing', async () => {
  const save = jest.fn().mockResolvedValue(undefined)
  render(
    <StudentForm
      schools={schools}
      initialName="Test Student"
      initialMentorName="Test Mentor"
      initialSchoolId="school-lake"
      onSave={save}
      onLoadLatest={jest.fn()}
    />,
  )

  expect(screen.getByLabelText('School')).toHaveValue('school-lake')
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'test-school' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))

  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      {
        name: 'Test Student',
        mentorName: 'Test Mentor',
        schoolId: 'test-school',
      },
      {
        name: 'Test Student',
        mentorName: 'Test Mentor',
        schoolId: 'school-lake',
      },
    ),
  )
})

it('keeps entered names and reports a failed save', async () => {
  const save = jest.fn().mockRejectedValue(new Error('unavailable'))
  render(
    <StudentForm
      schools={schools}
      initialName="Test Student"
      initialMentorName="Test Mentor"
      initialSchoolId="school-maple"
      onSave={save}
    />,
  )

  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'could not be saved',
  )
  expect(screen.getByLabelText('Student name')).toHaveValue('Test Student')
  expect(screen.getByLabelText('Assigned mentor')).toHaveValue('Test Mentor')
})

it('does not save names consisting only of whitespace', async () => {
  const save = jest.fn().mockResolvedValue(undefined)
  render(<StudentForm schools={schools} onSave={save} />)

  fireEvent.change(screen.getByLabelText('Student name'), {
    target: { value: '   ' },
  })
  fireEvent.change(screen.getByLabelText('Assigned mentor'), {
    target: { value: 'Test Mentor' },
  })
  fireEvent.change(screen.getByLabelText('School'), {
    target: { value: 'school-maple' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter a student and mentor name',
  )
  expect(save).not.toHaveBeenCalled()
})

it('prevents edits and repeat submissions while a save is in flight', async () => {
  let finish: () => void = () => {}
  const save = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  render(
    <StudentForm
      schools={schools}
      initialName="Test Student"
      initialMentorName="Test Mentor"
      initialSchoolId="school-maple"
      onSave={save}
    />,
  )

  fireEvent.click(screen.getByRole('button', { name: 'Save student' }))
  expect(screen.getByLabelText('Student name')).toBeDisabled()
  expect(screen.getByLabelText('Assigned mentor')).toBeDisabled()
  expect(screen.getByLabelText('School')).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  finish()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save student' })).toBeEnabled(),
  )
  expect(save).toHaveBeenCalledTimes(1)
})
