import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { ViewerProvider } from '@/components/ViewerProvider'
import { PresentPage } from '../../src/features/present/PresentPage'
import { testClientViewer } from '../helpers/viewer'

let search = 'school=school-maple'
jest.mock('next/navigation', () => ({
  usePathname: () => '/present',
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ replace: jest.fn() }),
}))

const school = {
  id: 'school-maple',
  name: 'Maple Grove',
  currentLessonId: 'week-4',
}
const json = (value: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => value }) as Response

beforeEach(() => {
  search = 'school=school-maple'
  localStorage.clear()
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async (url) =>
      url === '/api/schools'
        ? json([school])
        : json({ configured: true, decks: [] }),
    )
})
afterEach(() => jest.restoreAllMocks())

async function openSettings() {
  render(
    <ViewerProvider
      viewer={{
        ...testClientViewer(),
        memberships: [{ schoolId: school.id, role: 'admin' }],
      }}
    >
      <PresentPage />
    </ViewerProvider>,
  )
  await screen.findByRole('heading', { name: /Week 4 —/ })
  fireEvent.click(screen.getByRole('button', { name: 'Class settings' }))
  return screen.getByRole('dialog', { name: 'Class settings · Maple Grove' })
}
function chooseWeek(dialog: HTMLElement, week: string) {
  fireEvent.change(
    within(dialog).getByLabelText('Active week for Maple Grove'),
    {
      target: { value: week },
    },
  )
}
function confirm(dialog: HTMLElement) {
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: 'Change active week for Maple Grove',
    }),
  )
}

it('shows the current and new week before confirming', async () => {
  const dialog = await openSettings()
  chooseWeek(dialog, 'week-5')
  expect(within(dialog).getByText('Current: Week 4')).toBeVisible()
  expect(within(dialog).getByText('New: Week 5')).toBeVisible()
  expect(
    within(dialog).getByText(
      'Changes This week and the default review week for everyone at Maple Grove. Saved reviews are not changed.',
    ),
  ).toBeVisible()
})

it('cannot confirm without a change', async () => {
  const dialog = await openSettings()
  expect(
    within(dialog).getByRole('button', {
      name: 'Change active week for Maple Grove',
    }),
  ).toBeDisabled()
})

it('sends the expected current week and updates the present page', async () => {
  jest.mocked(global.fetch).mockImplementation(async (url, init) => {
    if (init?.method === 'PUT') {
      return json({ ...school, currentLessonId: 'week-5' })
    }
    return url === '/api/schools'
      ? json([school])
      : json({ configured: true, decks: [] })
  })
  const dialog = await openSettings()
  chooseWeek(dialog, 'week-5')
  confirm(dialog)
  await waitFor(() =>
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/schools/school-maple/current-lesson',
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lessonId: 'week-5', expected: 'week-4' }),
      },
    ),
  )
  expect(await screen.findByRole('heading', { name: /Week 5 —/ })).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('keeps the selection and explains a conflicting change', async () => {
  let count = 0
  jest.mocked(global.fetch).mockImplementation(async (url, init) => {
    if (init?.method === 'PUT') return json({}, 409)
    if (url === '/api/schools') {
      return json([count++ ? { ...school, currentLessonId: 'week-6' } : school])
    }
    return json({ configured: true, decks: [] })
  })
  const dialog = await openSettings()
  chooseWeek(dialog, 'week-5')
  confirm(dialog)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    "Someone else changed Maple Grove's week to Week 6. Choose again if needed.",
  )
  expect(
    within(dialog).getByLabelText('Active week for Maple Grove'),
  ).toHaveValue('week-5')
  confirm(dialog)
  await waitFor(() =>
    expect(global.fetch).toHaveBeenLastCalledWith(
      '/api/schools/school-maple/current-lesson',
      expect.objectContaining({
        body: JSON.stringify({ lessonId: 'week-5', expected: 'week-6' }),
      }),
    ),
  )
})

it('keeps the selection when saving fails', async () => {
  jest.mocked(global.fetch).mockImplementation(async (url, init) => {
    if (init?.method === 'PUT') return json({}, 500)
    return url === '/api/schools'
      ? json([school])
      : json({ configured: true, decks: [] })
  })
  const dialog = await openSettings()
  chooseWeek(dialog, 'week-5')
  confirm(dialog)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Unable to change the week. Try again.',
  )
  expect(
    within(dialog).getByLabelText('Active week for Maple Grove'),
  ).toHaveValue('week-5')
})

it('has no next-week shortcut and stops at week 8', async () => {
  const dialog = await openSettings()
  expect(
    within(dialog).queryByRole('button', { name: /Move to Week/ }),
  ).toBeNull()
  expect(
    within(
      within(dialog).getByLabelText('Active week for Maple Grove'),
    ).getAllByRole('option'),
  ).toHaveLength(8)
})
