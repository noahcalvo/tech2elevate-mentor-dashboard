import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

import { Presenter } from '../../src/features/decks/Presenter'
import { loadPdf } from '../../src/features/decks/pdf'
import { AppFrame } from '../../src/components/layout/AppFrame'

jest.mock('next/navigation', () => ({ usePathname: () => '/present/deck-1' }))
jest.mock('@/app/sign-in/actions', () => ({ signOutAction: jest.fn() }))

jest.mock('../../src/features/decks/pdf')

const mockLoadPdf = jest.mocked(loadPdf)
const destroy = jest.fn()
const renderPage = jest.fn(async () => undefined)

const deck = {
  id: 'deck-1',
  lessonId: 'week-4',
  instructorName: 'Jordan Rivera',
  name: 'Week 4 slides',
  sizeBytes: 1000,
  uploadedAt: '2026-12-09T15:00:00.000Z',
}
const json = (value: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => value }) as Response

const renderPresenter = () => render(<Presenter deckId="deck-1" />)

const drawImage = jest.fn()

beforeEach(() => {
  drawImage.mockClear()
  jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  destroy.mockClear()
  renderPage.mockReset()
  renderPage.mockResolvedValue(undefined)
  mockLoadPdf.mockResolvedValue({
    numPages: 4,
    pageSize: async () => ({ width: 1600, height: 900 }),
    renderPage,
    destroy,
  })
  jest.spyOn(global, 'fetch').mockResolvedValue(json(deck))
})
afterEach(() => jest.restoreAllMocks())

describe('Presenter', () => {
  it('provides named controls and disables navigation at the ends', async () => {
    renderPresenter()
    const counter = await screen.findByText('Slide 1 of 4')
    expect(counter).toHaveAttribute('aria-live', 'polite')
    expect(
      screen.getByRole('button', { name: 'Previous slide' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeEnabled()
    const next = screen.getByRole('button', { name: 'Next slide' })
    fireEvent.click(next)
    expect(screen.getByText('Slide 2 of 4')).toBeVisible()
    fireEvent.keyDown(document, { key: 'End' })
    expect(next).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Previous slide' }))
    expect(screen.getByText('Slide 3 of 4')).toBeVisible()
    await waitFor(() => expect(drawImage).toHaveBeenCalledTimes(2))
  })

  it('exits to presentation setup for the deck lesson', async () => {
    renderPresenter()
    expect(await screen.findByRole('link', { name: 'Exit' })).toHaveAttribute(
      'href',
      '/present?lesson=week-4',
    )
  })

  it('fits the slide to the available stage area on resize', async () => {
    jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900)
    const height = jest
      .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
      .mockReturnValue(400)
    renderPresenter()
    await waitFor(() =>
      expect(renderPage).toHaveBeenCalledWith(1, expect.anything(), {
        width: 900,
        height: 400,
      }),
    )
    height.mockReturnValue(300)
    fireEvent.resize(window)
    await waitFor(() =>
      expect(renderPage).toHaveBeenCalledWith(1, expect.anything(), {
        width: 900,
        height: 300,
      }),
    )
    height.mockReturnValue(700)
    fireEvent(document, new Event('fullscreenchange'))
    await waitFor(() =>
      expect(renderPage).toHaveBeenCalledWith(1, expect.anything(), {
        width: 900,
        height: 700,
      }),
    )
  })

  it('shows no workspace or account information in the stage frame', async () => {
    render(
      <AppFrame>
        <Presenter deckId="deck-1" />
      </AppFrame>,
    )
    await screen.findByText('Slide 1 of 4')
    expect(
      screen.queryByRole('link', { name: 'Students' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Synthetic data only/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Jordan Rivera/)).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText(/avatar|account|profile|guest user/i),
    ).not.toBeInTheDocument()
  })

  it('shows the deck, its lesson and the first slide', async () => {
    renderPresenter()

    expect(
      await screen.findByRole('heading', { name: 'Week 4 slides' }),
    ).toBeVisible()
    expect(screen.getByText(/^Week 4:/)).toBeVisible()
    expect(await screen.findByText('Slide 1 of 4')).toBeVisible()
    expect(mockLoadPdf).toHaveBeenCalledWith({ url: '/api/decks/deck-1/file' })
    await waitFor(() =>
      expect(renderPage).toHaveBeenCalledWith(
        1,
        expect.anything(),
        expect.anything(),
      ),
    )
  })

  it('moves with the keyboard and stops at the last slide', async () => {
    renderPresenter()
    await screen.findByText('Slide 1 of 4')

    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(screen.getByText('Slide 2 of 4')).toBeVisible()
    fireEvent.keyDown(document, { key: 'End' })
    expect(screen.getByText('Slide 4 of 4')).toBeVisible()
    fireEvent.keyDown(document, { key: ' ' })
    expect(screen.getByText('Slide 4 of 4')).toBeVisible()
  })

  it('goes back when the left third of the stage is clicked, forward otherwise', async () => {
    renderPresenter()
    await screen.findByText('Slide 1 of 4')
    await waitFor(() => expect(drawImage).toHaveBeenCalled())
    const stage = screen.getByTestId('presenter-stage')
    stage.getBoundingClientRect = () =>
      ({ left: 0, width: 900, top: 0, height: 500 }) as DOMRect

    fireEvent.click(stage, { clientX: 600 })
    expect(screen.getByText('Slide 2 of 4')).toBeVisible()
    fireEvent.click(stage, { clientX: 100 })
    expect(screen.getByText('Slide 1 of 4')).toBeVisible()
    await waitFor(() => expect(drawImage).toHaveBeenCalledTimes(2))
  })

  it('enters full screen on the stage', async () => {
    renderPresenter()
    await screen.findByText('Slide 1 of 4')
    const requestFullscreen = jest.fn()
    screen.getByTestId('presenter-root').requestFullscreen = requestFullscreen

    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))

    expect(requestFullscreen).toHaveBeenCalled()
  })

  it('toggles full screen and restores keyboard navigation on exit', async () => {
    renderPresenter()
    await screen.findByText('Slide 1 of 4')
    const root = screen.getByTestId('presenter-root')
    let fullscreenElement: Element | null = null
    const originalElement = Object.getOwnPropertyDescriptor(
      document,
      'fullscreenElement',
    )
    const originalExit = Object.getOwnPropertyDescriptor(
      document,
      'exitFullscreen',
    )
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    })
    root.requestFullscreen = jest.fn(async () => {
      fullscreenElement = root
      fireEvent(document, new Event('fullscreenchange'))
    })
    const exitFullscreen = jest.fn(async () => {
      fullscreenElement = null
      fireEvent(document, new Event('fullscreenchange'))
    })
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreen,
    })

    try {
      fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
      const exit = screen.getByRole('button', { name: 'Exit full screen' })
      expect(screen.getByText(/Esc: exit full screen/)).toBeVisible()
      await waitFor(() => expect(root).toHaveFocus())
      exit.focus()
      exitFullscreen.mockRejectedValueOnce(new Error('denied'))
      fireEvent.click(exit)
      await waitFor(() => expect(exitFullscreen).toHaveBeenCalledTimes(1))
      expect(exit).toHaveFocus()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      fireEvent.click(exit)
      expect(exitFullscreen).toHaveBeenCalledTimes(2)
      expect(screen.getByRole('button', { name: 'Full screen' })).toBeVisible()
      expect(
        screen.queryByText(/Esc: exit full screen/),
      ).not.toBeInTheDocument()
      await waitFor(() => expect(root).toHaveFocus())
      drawImage.mockClear()
      fireEvent.keyDown(root, { key: 'ArrowRight' })
      expect(screen.getByText('Slide 2 of 4')).toBeVisible()
      await waitFor(() => expect(drawImage).toHaveBeenCalled())
    } finally {
      if (originalElement) {
        Object.defineProperty(document, 'fullscreenElement', originalElement)
      } else {
        Reflect.deleteProperty(document, 'fullscreenElement')
      }
      if (originalExit) {
        Object.defineProperty(document, 'exitFullscreen', originalExit)
      } else {
        Reflect.deleteProperty(document, 'exitFullscreen')
      }
    }
  })

  it('keeps keyboard navigation working after Full screen is clicked', async () => {
    renderPresenter()
    await screen.findByText('Slide 1 of 4')
    const stage = screen.getByTestId('presenter-root')
    stage.requestFullscreen = jest.fn(async () => undefined)
    const start = screen.getByRole('button', { name: 'Full screen' })
    start.focus()

    fireEvent.click(start)

    await waitFor(() => expect(stage).toHaveFocus())
    fireEvent.keyDown(stage, { key: 'ArrowRight' })
    expect(screen.getByText('Slide 2 of 4')).toBeVisible()
    await waitFor(() => expect(drawImage).toHaveBeenCalledTimes(2))
  })

  it('still moves focus to the stage when full screen is unavailable', async () => {
    renderPresenter()
    await screen.findByText('Slide 1 of 4')
    const stage = screen.getByTestId('presenter-root')
    stage.requestFullscreen = jest.fn(async () => {
      throw new Error('denied')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))

    await waitFor(() => expect(stage).toHaveFocus())
    expect(
      screen.getByText(
        "Full screen isn't available here. Use the arrow keys to move between slides.",
      ),
    ).toBeVisible()
    fireEvent.keyDown(stage, { key: 'ArrowRight' })
    expect(screen.getByText('Slide 2 of 4')).toBeVisible()
    await waitFor(() => expect(drawImage).toHaveBeenCalledTimes(2))
  })

  it('ignores keys while a link or button elsewhere has focus', async () => {
    renderPresenter()
    await screen.findByText('Slide 1 of 4')
    const start = screen.getByRole('button', { name: 'Full screen' })
    start.focus()

    fireEvent.keyDown(start, { key: 'ArrowRight' })

    expect(screen.getByText('Slide 1 of 4')).toBeVisible()
  })

  it('does not navigate while editing content', async () => {
    render(
      <>
        <Presenter deckId="deck-1" />
        <div contentEditable suppressContentEditableWarning aria-label="Notes">
          Notes
        </div>
      </>,
    )
    await screen.findByText('Slide 1 of 4')
    fireEvent.keyDown(screen.getByLabelText('Notes'), { key: 'ArrowRight' })
    expect(screen.getByText('Slide 1 of 4')).toBeVisible()
  })

  it('shows the counter and slide errors inside the stage so full screen keeps them', async () => {
    renderPage.mockImplementation(async (page: number) => {
      if (page === 2) throw new Error('render failed')
    })
    renderPresenter()
    expect(await screen.findByText('Slide 1 of 4')).toBeVisible()
    const stage = screen.getByTestId('presenter-root')
    expect(stage).toContainElement(screen.getByText('Slide 1 of 4'))

    fireEvent.keyDown(document, { key: 'ArrowRight' })

    expect(stage).toContainElement(await screen.findByRole('alert'))
  })

  it('releases the document and keyboard listener on unmount', async () => {
    const removeListener = jest.spyOn(document, 'removeEventListener')
    const { unmount } = renderPresenter()
    await screen.findByText('Slide 1 of 4')

    unmount()

    expect(destroy).toHaveBeenCalled()
    expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function))
  })

  it('offers a way back when the deck is unknown', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(json({}, 404))
    renderPresenter()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This deck could not be opened.',
    )
    expect(
      screen.getByRole('link', { name: 'Back to presentation setup' }),
    ).toHaveAttribute('href', '/present')
  })

  it('links back to setup for the lesson when the PDF cannot be read', async () => {
    mockLoadPdf.mockRejectedValue(new Error('bad pdf'))
    renderPresenter()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This deck could not be opened.',
    )
    expect(
      screen.getByRole('link', { name: 'Back to presentation setup' }),
    ).toHaveAttribute('href', '/present?lesson=week-4')
  })

  describe('slide rendering', () => {
    const rendered = (page: number) =>
      renderPage.mock.calls.filter((call) => (call as unknown[])[0] === page)

    it('clears the old deck and waits for the new deck’s slide to render', async () => {
      let finishLoading!: (response: Response) => void
      let finishRendering!: () => void
      const newDeck = { ...deck, id: 'deck-2', name: 'Replacement deck' }
      jest.mocked(fetch).mockImplementation((url) =>
        url === '/api/decks/deck-2'
          ? new Promise<Response>((resolve) => {
              finishLoading = resolve
            })
          : Promise.resolve(json(deck)),
      )
      mockLoadPdf.mockImplementation(async (source) => ({
        numPages: 1,
        pageSize: async () => ({ width: 1600, height: 900 }),
        renderPage:
          'url' in source && source.url === '/api/decks/deck-2/file'
            ? () =>
                new Promise<void>((resolve) => {
                  finishRendering = resolve
                })
            : renderPage,
        destroy,
      }))
      const { rerender } = renderPresenter()
      await screen.findByRole('heading', { name: 'Week 4 slides' })
      const oldCanvas = screen
        .getByTestId('presenter-stage')
        .querySelector('canvas')!
      await waitFor(() =>
        expect(oldCanvas).toHaveAttribute('data-rendered', 'true'),
      )

      rerender(<Presenter deckId={newDeck.id} />)
      expect(
        screen.queryByRole('heading', { name: 'Week 4 slides' }),
      ).not.toBeInTheDocument()
      expect(oldCanvas).not.toBeInTheDocument()

      await act(async () => finishLoading(json(newDeck)))
      expect(
        screen.getByRole('heading', { name: 'Replacement deck' }),
      ).toBeVisible()
      const newCanvas = screen
        .getByTestId('presenter-stage')
        .querySelector('canvas')!
      expect(newCanvas).not.toHaveAttribute('data-rendered', 'true')

      await act(async () => finishRendering())
      expect(newCanvas).toHaveAttribute('data-rendered', 'true')
    })

    it('signals only a completed render of the currently selected slide', async () => {
      let finishNext!: () => void
      renderPage.mockImplementation(async (page: number) => {
        if (page === 2)
          await new Promise<void>((resolve) => {
            finishNext = resolve
          })
      })
      renderPresenter()
      await screen.findByText('Slide 1 of 4')
      const canvas = screen
        .getByTestId('presenter-stage')
        .querySelector('canvas')!
      await waitFor(() =>
        expect(canvas).toHaveAttribute('data-rendered', 'true'),
      )

      fireEvent.click(screen.getByRole('button', { name: 'Next slide' }))
      expect(canvas).not.toHaveAttribute('data-rendered', 'true')
      finishNext()
      await waitFor(() =>
        expect(canvas).toHaveAttribute('data-rendered', 'true'),
      )
    })

    it('shows the pre-rendered next slide without rendering it again', async () => {
      renderPresenter()
      await screen.findByText('Slide 1 of 4')
      await waitFor(() => expect(rendered(2)).toHaveLength(1))
      const preRendered = (rendered(2)[0] as unknown[])[1]

      fireEvent.keyDown(document, { key: 'ArrowRight' })

      await waitFor(() =>
        expect(drawImage).toHaveBeenLastCalledWith(preRendered, 0, 0),
      )
      expect(rendered(2)).toHaveLength(1)
    })

    it('does not let an older render replace a newer slide', async () => {
      const resolvers: Record<number, () => void> = {}
      renderPage.mockImplementation(
        (page: number) =>
          new Promise<void>((resolve) => {
            resolvers[page] = resolve
          }),
      )
      renderPresenter()
      await screen.findByText('Slide 1 of 4')
      await waitFor(() => expect(rendered(1)).toHaveLength(1))
      fireEvent.keyDown(document, { key: 'End' })
      await waitFor(() => expect(rendered(4)).toHaveLength(1))

      resolvers[4]()
      await waitFor(() => expect(drawImage).toHaveBeenCalledTimes(1))
      const newest = drawImage.mock.calls[0][0]
      resolvers[1]()
      await Promise.resolve()
      await Promise.resolve()

      expect(drawImage).toHaveBeenCalledTimes(1)
      expect(drawImage).toHaveBeenCalledWith(newest, 0, 0)
    })

    it('says so when a slide cannot be rendered, and keeps navigating', async () => {
      renderPage.mockImplementation(async (page: number) => {
        if (page === 2) throw new Error('render failed')
      })
      renderPresenter()
      await screen.findByText('Slide 1 of 4')

      fireEvent.keyDown(document, { key: 'ArrowRight' })

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This slide could not be shown.',
      )
      fireEvent.keyDown(document, { key: 'ArrowRight' })
      expect(screen.getByText('Slide 3 of 4')).toBeVisible()
      await waitFor(() =>
        expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
      )
    })
  })
})
