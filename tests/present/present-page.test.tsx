import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { ViewerProvider } from '@/components/ViewerProvider'
import { PresentPage } from '../../src/features/present/PresentPage'
import { loadPdf } from '../../src/features/decks/pdf'
import { DeckPreview } from '../../src/features/present/DeckPreview'
import { mockStoragePut } from '../decks/mock-storage-put'
import { testClientViewer } from '../helpers/viewer'

import type { PropsWithChildren } from 'react'

const mockReplace = jest.fn()
let mockSearch = 'school=school-maple'
jest.mock('next/navigation', () => ({
  usePathname: () => '/present',
  useSearchParams: () => new URLSearchParams(mockSearch),
  useRouter: () => ({ replace: mockReplace }),
}))
jest.mock('../../src/features/decks/pdf')
jest.mock('../../src/features/decks/checkDeckFile', () => ({
  checkDeckFile: async () => null,
}))

const deck = {
  id: 'deck-1',
  lessonId: 'week-4',
  instructorName: 'Jordan Rivera',
  name: 'Product cards.pdf',
  sizeBytes: 57000,
  uploadedAt: '2026-12-11T12:00:00Z',
  canRemove: true,
}
const json = (value: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => value }) as Response
let pool: Response
beforeEach(() => {
  mockSearch = 'school=school-maple'
  mockReplace.mockReset()
  localStorage.clear()
  pool = json({ configured: true, decks: [deck] })
  jest.mocked(loadPdf).mockRejectedValue(new Error('unavailable'))
  jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
    if (url === '/api/schools') {
      return json([
        { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
      ])
    }
    if (String(url).startsWith('/api/lessons/')) return pool
    return json({})
  })
})
afterEach(() => jest.restoreAllMocks())
const renderPresentPage = () =>
  render(<PresentPage />, {
    wrapper: ({ children }: PropsWithChildren) => (
      <ViewerProvider viewer={testClientViewer()}>{children}</ViewerProvider>
    ),
  })

it("opens on the school's active lesson and lists its shared decks", async () => {
  renderPresentPage()
  expect(
    await screen.findByRole('heading', {
      name: 'Week 4 — Generate Product Cards with JavaScript',
    }),
  ).toBeVisible()
  expect(
    screen.getByText('Slide decks are shared across schools for this lesson.'),
  ).toBeVisible()
  expect(
    await screen.findByRole('radio', { name: /Product cards.pdf/ }),
  ).toBeChecked()
  expect(
    within(screen.getByRole('region', { name: 'Deck preview' })).getByText(
      'Jordan Rivera',
    ),
  ).toBeVisible()
  expect(
    within(screen.getByRole('group', { name: 'Slide decks' })).getByText(
      /Jordan Rivera/,
    ),
  ).toBeVisible()
  expect(global.fetch).toHaveBeenCalledWith(
    '/api/lessons/week-4/decks',
    expect.anything(),
  )
})

it('hides Class settings from mentors', async () => {
  renderPresentPage()
  await screen.findByRole('heading', { name: /Week 4 —/ })
  expect(screen.queryByRole('button', { name: 'Class settings' })).toBeNull()
})

it("browses another lesson without changing the school's week", async () => {
  const { rerender } = renderPresentPage()
  await screen.findByRole('heading', {
    name: 'Week 4 — Generate Product Cards with JavaScript',
  })
  fireEvent.change(screen.getByLabelText('Choose lesson'), {
    target: { value: 'week-2' },
  })
  expect(mockReplace).toHaveBeenCalledWith(
    '/present?school=school-maple&lesson=week-2',
    { scroll: false },
  )
  mockSearch = 'school=school-maple&lesson=week-2'
  rerender(<PresentPage />)
  expect(
    screen.getByText("This is not Maple Grove's current week (Week 4)."),
  ).toBeVisible()
  await screen.findByRole('radio', { name: /Product cards.pdf/ })
  expect(
    jest
      .mocked(global.fetch)
      .mock.calls.some(([, init]) => init?.method === 'PUT'),
  ).toBe(false)
})

it('highlights a deck whose instructor matches the signed-in name', async () => {
  renderPresentPage()
  expect(await screen.findByText('Matches your name')).toBeVisible()
})

it('waits for the active lesson when the lesson parameter is invalid', async () => {
  mockSearch = 'school=school-maple&lesson=unknown'
  let resolveSchools!: (response: Response) => void
  jest.mocked(global.fetch).mockImplementation(async (url) => {
    if (url === '/api/schools') {
      return new Promise((resolve) => {
        resolveSchools = resolve
      })
    }
    return pool
  })
  renderPresentPage()
  expect(screen.queryByRole('heading', { name: /Week 1/ })).toBeNull()
  resolveSchools(
    json([
      { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
    ]),
  )
  expect(await screen.findByRole('heading', { name: /Week 4 —/ })).toBeVisible()
  expect(
    jest
      .mocked(global.fetch)
      .mock.calls.some(([url]) => url === '/api/lessons/week-1/decks'),
  ).toBe(false)
})

it.each([
  ['&lesson=week-4', 500, 4],
  ['', 500, 1],
  ['', 200, 1],
])(
  'keeps the deck picker usable when schools are unavailable (%s, HTTP %i)',
  async (search, status, week) => {
    mockSearch += search
    jest.mocked(fetch).mockImplementation(async (url) => {
      if (url === '/api/schools') return json({}, status)
      if (url === `/api/lessons/week-${week}/decks`) {
        return json({ configured: true, decks: [] })
      }
      return json({}, 404)
    })
    renderPresentPage()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "The school's current week couldn't be loaded.",
    )
    expect(
      await screen.findByText(`No decks for Week ${week} yet.`),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Add PDF deck' })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Class settings' }),
    ).not.toBeInTheDocument()
  },
)

it('selects the newest deck by default and offers Present in a new tab', async () => {
  renderPresentPage()
  const link = await screen.findByRole('link', {
    name: 'Present (opens in new tab)',
  })
  expect(link).toHaveAttribute('href', '/present/deck-1')
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
})

it('defaults to the newest deck again after browsing away and back', async () => {
  const older = { ...deck, id: 'older', name: 'Older.pdf' }
  jest.mocked(global.fetch).mockImplementation(async (url) => {
    if (url === '/api/schools') {
      return json([
        { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
      ])
    }
    return String(url).includes('week-2')
      ? json({ configured: true, decks: [] })
      : json({ configured: true, decks: [deck, older] })
  })
  const { rerender } = renderPresentPage()
  fireEvent.click(await screen.findByRole('radio', { name: /Older.pdf/ }))
  mockSearch = 'school=school-maple&lesson=week-2'
  rerender(<PresentPage />)
  await screen.findByText('No decks for Week 2 yet.')
  mockSearch = 'school=school-maple&lesson=week-4'
  rerender(<PresentPage />)
  expect(
    await screen.findByRole('radio', { name: /Product cards.pdf/ }),
  ).toBeChecked()
})

it('confirms removal naming the deck and its shared scope', async () => {
  renderPresentPage()
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'More actions for Product cards.pdf',
    }),
  )
  fireEvent.click(screen.getByRole('menuitem', { name: 'Remove deck' }))
  const dialog = screen.getByRole('dialog', {
    name: 'Remove "Product cards.pdf"?',
  })
  expect(
    within(dialog).getByText(
      "This removes Jordan Rivera's deck for every school. The file is kept.",
    ),
  ).toBeVisible()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(
    jest
      .mocked(global.fetch)
      .mock.calls.some(([, init]) => init?.method === 'DELETE'),
  ).toBe(false)
  fireEvent.click(
    screen.getByRole('button', { name: 'More actions for Product cards.pdf' }),
  )
  fireEvent.click(screen.getByRole('menuitem', { name: 'Remove deck' }))
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Remove deck',
    }),
  )
  await waitFor(() =>
    expect(global.fetch).toHaveBeenCalledWith('/api/decks/deck-1', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
    }),
  )
  expect(await screen.findByText('No decks for Week 4 yet.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Add PDF deck' })).toHaveFocus()
})

async function confirmRemoval(status: number) {
  const respond = jest.mocked(global.fetch).getMockImplementation()!
  jest
    .mocked(global.fetch)
    .mockImplementation(async (url, init) =>
      init?.method === 'DELETE' ? json({}, status) : respond(url, init),
    )
  renderPresentPage()
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'More actions for Product cards.pdf',
    }),
  )
  fireEvent.click(screen.getByRole('menuitem', { name: 'Remove deck' }))
  const dialog = screen.getByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Remove deck' }))
  return dialog
}

it('offers removal only for decks the server says the viewer can remove', async () => {
  // The instructor name matches the viewer, which must not imply ownership.
  const locked = { ...deck, id: 'deck-2', name: 'Locked.pdf', canRemove: false }
  pool = json({ configured: true, decks: [locked, deck] })
  renderPresentPage()
  expect(await screen.findByRole('radio', { name: /Locked.pdf/ })).toBeChecked()
  expect(
    screen.queryByRole('button', { name: 'More actions for Locked.pdf' }),
  ).toBeNull()
  expect(
    screen.getByRole('button', { name: 'More actions for Product cards.pdf' }),
  ).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'Present (opens in new tab)' }),
  ).toHaveAttribute('href', '/present/deck-2')
  expect(screen.getByRole('button', { name: 'Add PDF deck' })).toBeVisible()
})

it('explains a refused removal, keeps the deck and stops offering removal', async () => {
  const dialog = await confirmRemoval(403)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'Only the person who uploaded this deck or a program owner can remove it.',
  )
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('radio', { name: /Product cards.pdf/ })).toBeChecked()
  expect(
    screen.queryByRole('button', {
      name: 'More actions for Product cards.pdf',
    }),
  ).toBeNull()
  expect(screen.getByRole('button', { name: 'Add PDF deck' })).toHaveFocus()
})

it('drops a deck that someone else already removed', async () => {
  await confirmRemoval(404)
  expect(await screen.findByText('No decks for Week 4 yet.')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('keeps offering removal after a temporary failure', async () => {
  const dialog = await confirmRemoval(500)
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(
    'The deck could not be removed. Try again.',
  )
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(
    screen.getByRole('button', { name: 'More actions for Product cards.pdf' }),
  ).toHaveFocus()
})

it('returns focus to the deck actions trigger when removal is cancelled', async () => {
  renderPresentPage()
  const trigger = await screen.findByRole('button', {
    name: 'More actions for Product cards.pdf',
  })
  fireEvent.click(trigger)
  fireEvent.click(screen.getByRole('menuitem', { name: 'Remove deck' }))
  const dialog = screen.getByRole('dialog', {
    name: 'Remove "Product cards.pdf"?',
  })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(trigger).toHaveFocus()
})

it('shows a file summary when the preview cannot be rendered', async () => {
  renderPresentPage()
  expect(await screen.findByText('Preview unavailable')).toBeVisible()
  expect(
    within(screen.getByRole('region', { name: 'Deck preview' })).getByText(
      'Product cards.pdf · 57 KB',
    ),
  ).toBeVisible()
})

it('renders the first slide within a 16:9 preview and disposes the document', async () => {
  jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320)
  let finish!: () => void
  const renderPage = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  const destroy = jest.fn()
  jest.mocked(loadPdf).mockResolvedValue({
    numPages: 1,
    pageSize: jest.fn(),
    renderPage,
    destroy,
  })
  const { unmount } = renderPresentPage()
  await waitFor(() =>
    expect(renderPage).toHaveBeenCalledWith(1, expect.any(HTMLCanvasElement), {
      width: 320,
      height: 180,
    }),
  )
  expect(loadPdf).toHaveBeenCalledWith({ url: '/api/decks/deck-1/file' })
  const canvas = screen.getByLabelText('First slide of Product cards.pdf')
  expect(canvas).not.toHaveAttribute('data-rendered', 'true')
  await act(async () => finish())
  expect(canvas).toHaveAttribute('data-rendered', 'true')
  unmount()
  expect(destroy).toHaveBeenCalledTimes(1)
})

it('does not render into the same canvas concurrently during resize', async () => {
  jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320)
  let resize!: ResizeObserverCallback
  jest.spyOn(global, 'ResizeObserver').mockImplementation((callback) => {
    resize = callback
    return { observe() {}, unobserve() {}, disconnect() {} }
  })
  let finish!: () => void
  const renderPage = jest
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    .mockResolvedValue(undefined)
  jest.mocked(loadPdf).mockResolvedValue({
    numPages: 1,
    pageSize: jest.fn(),
    renderPage,
    destroy: jest.fn(),
  })
  const { unmount } = render(<DeckPreview deck={deck} />)
  await waitFor(() => expect(resize).toBeDefined())
  act(() => {
    resize([], {} as ResizeObserver)
    resize([], {} as ResizeObserver)
  })
  expect(renderPage).toHaveBeenCalledTimes(2)
  await act(async () => {
    finish()
  })
  unmount()
})

it('selects a newly uploaded deck', async () => {
  const uploaded = { ...deck, id: 'deck-2', name: 'New slides.pdf' }
  const put = mockStoragePut()
  jest.mocked(global.fetch).mockImplementation(async (url, init) => {
    if (url === '/api/schools') {
      return json([
        { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
      ])
    }
    if (
      url === '/api/lessons/week-4/decks/uploads' &&
      init?.method === 'POST'
    ) {
      return json({
        objectKey: 'decks/week-4/test.pdf',
        url: 'https://storage.example.test/new-slides',
        headers: { 'Content-Type': 'application/pdf' },
      })
    }
    if (url === '/api/lessons/week-4/decks' && init?.method === 'POST') {
      return json(uploaded, 201)
    }
    return pool
  })
  renderPresentPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Add PDF deck' }))
  fireEvent.change(screen.getByLabelText('PDF file'), {
    target: {
      files: [
        new File(['%PDF-1'], 'New slides.pdf', { type: 'application/pdf' }),
      ],
    },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Upload deck' }))
  await waitFor(() => expect(put.send).toHaveBeenCalled())
  act(() => put.finish(200))
  expect(
    await screen.findByRole('radio', { name: /New slides.pdf/ }),
  ).toBeChecked()
  expect(
    screen.getByRole('link', { name: /Present \(opens in new tab\)/ }),
  ).toHaveAttribute('href', '/present/deck-2')
})

it('distinguishes no decks, storage not configured and a load error', async () => {
  pool = json({ configured: true, decks: [] })
  const { unmount } = renderPresentPage()
  expect(await screen.findByText('No decks for Week 4 yet.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Add PDF deck' })).toBeVisible()
  expect(
    screen.queryByRole('link', { name: /Present \(opens in new tab\)/ }),
  ).toBeNull()
  unmount()
  pool = json({ configured: false, decks: [] })
  const utils = renderPresentPage()
  expect(
    await screen.findByText(
      "Slide decks aren't set up in this environment yet.",
    ),
  ).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Add PDF deck' })).toBeNull()
  expect(
    screen.queryByRole('link', { name: /Present \(opens in new tab\)/ }),
  ).toBeNull()
  utils.unmount()
  pool = json({}, 500)
  renderPresentPage()
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible()
})
