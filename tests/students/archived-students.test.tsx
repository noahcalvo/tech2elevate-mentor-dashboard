import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { StudentList } from '@/features/students/StudentList'
import { buildRoster } from '@/features/students/roster'
import { sampleSchoolRows } from '../fixtures/sampleSchool'

let search = 'school=school-maple'
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  usePathname: () => '/students',
  useSearchParams: () => new URLSearchParams(search),
}))

const ok = (value: unknown) =>
  ({ ok: true, status: 200, json: async () => value }) as Response
const failed = (status: number) => ({ ok: false, status }) as Response
const schools = [
  ...sampleSchoolRows.schools,
  { id: 'school-lake', name: 'Lakeside', currentLessonId: 'week-2' },
]
const kai = {
  id: 'kai',
  name: 'Kai Example',
  mentorName: 'Jordan Rivera',
  schoolId: 'school-maple',
}
const noor = { ...kai, id: 'noor', name: 'Noor Example' }

let roster: typeof sampleSchoolRows
const listArchived = jest.fn<Promise<Response>, [string, RequestInit?]>()
const restore = jest.fn<Promise<Response>, [string, RequestInit?]>()

beforeEach(() => {
  search = 'school=school-maple'
  roster = sampleSchoolRows
  localStorage.clear()
  sessionStorage.clear()
  listArchived.mockReset()
  restore.mockReset()
  jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    if (url === '/api/schools') return ok(schools)
    if (url.startsWith('/api/students/archived')) return listArchived(url, init)
    if (url.endsWith('/restore')) return restore(url, init)
    return ok({ schools: roster.schools, students: buildRoster(roster) })
  })
})
afterEach(() => jest.restoreAllMocks())

function addToRoster(student: typeof kai) {
  roster = {
    ...sampleSchoolRows,
    students: [...sampleSchoolRows.students, student],
  }
}
async function openArchived() {
  render(<StudentList />)
  await screen.findByText('Avery Chen')
  const opener = screen.getByRole('button', { name: 'Archived students' })
  fireEvent.click(opener)
  return {
    opener,
    dialog: await screen.findByRole('dialog', { name: 'Archived students' }),
  }
}

it('lists archived students for the selected school, apart from the active list', async () => {
  listArchived.mockResolvedValue(ok([kai, noor]))
  const { dialog, opener } = await openArchived()
  expect(await within(dialog).findByText('Kai Example')).toBeInTheDocument()
  expect(within(dialog).getAllByRole('listitem')).toHaveLength(2)
  expect(listArchived).toHaveBeenCalledWith(
    '/api/students/archived?school=school-maple',
    { cache: 'no-store' },
  )
  expect(
    within(screen.getByRole('table')).queryByText('Kai Example'),
  ).not.toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(opener).toHaveFocus()
})

it('names each school when all schools are selected', async () => {
  search = 'school=all'
  listArchived.mockResolvedValue(ok([{ ...kai, schoolId: 'school-lake' }]))
  const { dialog } = await openArchived()
  expect(
    await within(dialog).findByText('Lakeside · Mentor: Jordan Rivera'),
  ).toBeInTheDocument()
  expect(listArchived).toHaveBeenCalledWith('/api/students/archived', {
    cache: 'no-store',
  })
})

it('restores a student, updates both lists and drops the old archive message', async () => {
  sessionStorage.setItem('t2e.students.flash', 'Kai Example was archived.')
  listArchived.mockResolvedValue(ok([kai, noor]))
  let finish: (value: Response) => void = () => {}
  restore.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  const { dialog } = await openArchived()
  const button = await within(dialog).findByRole('button', {
    name: 'Restore Kai Example',
  })
  fireEvent.click(button)
  expect(button).toBeDisabled()
  expect(
    within(dialog).getByRole('button', { name: 'Restore Noor Example' }),
  ).toBeDisabled()
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(dialog).toBeInTheDocument()

  addToRoster(kai)
  await act(async () => finish(ok(kai)))
  const message = within(dialog).getByText(
    'Kai Example was restored to the active list.',
  )
  expect(message).toHaveFocus()
  expect(
    within(dialog).queryByRole('button', { name: 'Restore Kai Example' }),
  ).not.toBeInTheDocument()
  expect(within(dialog).getByText('Noor Example')).toBeInTheDocument()
  expect(
    await within(screen.getByRole('table')).findByText('Kai Example'),
  ).toBeInTheDocument()
  expect(
    screen.queryByText('Kai Example was archived.'),
  ).not.toBeInTheDocument()
  expect(restore).toHaveBeenCalledWith('/api/students/kai/restore', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  })
})

it.each([
  [409, 'Kai Example was already restored, so nothing changed.'],
  [404, 'Kai Example is no longer available to restore.'],
])('explains a %s response and reloads both lists', async (status, message) => {
  listArchived
    .mockResolvedValueOnce(ok([kai, noor]))
    .mockResolvedValue(ok([noor]))
  restore.mockResolvedValue(failed(status))
  const { dialog } = await openArchived()
  addToRoster({ ...kai, id: 'new', name: 'Newly Listed' })
  fireEvent.click(
    await within(dialog).findByRole('button', {
      name: 'Restore Kai Example',
    }),
  )
  expect(await within(dialog).findByText(message)).toHaveFocus()
  expect(await within(dialog).findByText('Noor Example')).toBeInTheDocument()
  expect(
    within(dialog).queryByRole('button', { name: 'Restore Kai Example' }),
  ).not.toBeInTheDocument()
  expect(within(dialog).queryByText(/was restored to/)).not.toBeInTheDocument()
  expect(
    await within(screen.getByRole('table')).findByText('Newly Listed'),
  ).toBeInTheDocument()
})

it('keeps the student listed when restoring fails, so it can be tried again', async () => {
  listArchived.mockResolvedValue(ok([kai]))
  restore
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(ok(kai))
  const { dialog } = await openArchived()
  const name = 'Restore Kai Example'
  fireEvent.click(await within(dialog).findByRole('button', { name }))
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Unable to restore Kai Example. Check the connection and try again.',
  )
  fireEvent.click(within(dialog).getByRole('button', { name }))
  expect(
    await within(dialog).findByText('No archived students at Maple Grove.'),
  ).toBeInTheDocument()
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
})

it('shows loading, error with retry, and empty states', async () => {
  let finish: (value: Response) => void = () => {}
  listArchived
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    .mockResolvedValue(ok([]))
  const { dialog } = await openArchived()
  expect(
    within(dialog).getByText('Loading archived students…'),
  ).toBeInTheDocument()
  await act(async () => finish(failed(500)))
  expect(within(dialog).getByRole('alert')).toHaveTextContent(
    'Unable to load archived students. Check the connection and try again.',
  )
  fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }))
  await waitFor(() =>
    expect(
      within(dialog).getByText('No archived students at Maple Grove.'),
    ).toBeInTheDocument(),
  )
})
