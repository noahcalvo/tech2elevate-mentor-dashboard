/** @jest-environment node */

import { renderToString } from 'react-dom/server'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { AddDeckDialog } from '@/features/decks/AddDeckDialog'
import { ClassSettingsDialog } from '@/features/present/ClassSettingsDialog'
import { StudentList } from '@/features/students/StudentList'

jest.mock('next/navigation', () => ({
  usePathname: () => '/students',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

it('server-renders page content inside UnsavedChangesProvider', () => {
  const html = renderToString(
    <UnsavedChangesProvider>
      <p>Page content</p>
    </UnsavedChangesProvider>,
  )

  expect(html).toBe('<p>Page content</p>')
})

it('server-renders a closed ConfirmDialog without dialog markup', () => {
  const html = renderToString(
    <ConfirmDialog
      isOpen={false}
      heading="Discard changes?"
      confirmLabel="Discard"
      onCancel={jest.fn()}
      onConfirm={jest.fn()}
    >
      Unsaved changes
    </ConfirmDialog>,
  )

  expect(html).toBe('')
})

it('server-renders the student list with the Add student dialog closed', () => {
  const html = renderToString(<StudentList />)

  expect(html).toContain('Add student')
  expect(html).not.toContain('Create a student record')
})

it('server-renders a closed AddDeckDialog without dialog markup', () => {
  const html = renderToString(
    <AddDeckDialog
      lessonId="week-1"
      isOpen={false}
      onClose={jest.fn()}
      onUploaded={jest.fn()}
    />,
  )

  expect(html).toBe('')
})

it('server-renders a closed ClassSettingsDialog without dialog markup', () => {
  const html = renderToString(
    <ClassSettingsDialog
      school={{
        id: 'school-maple',
        name: 'Maple Grove',
        currentLessonId: 'week-4',
      }}
      isOpen={false}
      onClose={jest.fn()}
      onChanged={jest.fn()}
    />,
  )

  expect(html).toBe('')
})
