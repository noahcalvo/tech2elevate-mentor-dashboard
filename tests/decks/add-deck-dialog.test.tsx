import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

import { ViewerProvider } from '@/components/ViewerProvider'
import { AddDeckDialog } from '../../src/features/decks/AddDeckDialog'
import { loadPdf } from '../../src/features/decks/pdf'
import { testClientViewer } from '../helpers/viewer'
import { mockStoragePut } from './mock-storage-put'

import type { PropsWithChildren } from 'react'

jest.mock('../../src/features/decks/pdf')

const mockLoadPdf = jest.mocked(loadPdf)
const pdfWithPages = (...sizes: Array<[number, number]>) =>
  ({
    numPages: sizes.length,
    pageSize: async (page: number) => ({
      width: sizes[page - 1][0],
      height: sizes[page - 1][1],
    }),
    renderPage: jest.fn(),
    destroy: jest.fn(),
  }) as Awaited<ReturnType<typeof loadPdf>>

const deck = {
  id: 'deck-1',
  lessonId: 'week-3',
  instructorName: 'Mentor A',
  name: 'week-3 slides',
  sizeBytes: 5,
  uploadedAt: '2026-12-09T15:00:00.000Z',
}
const response = (status: number, body: unknown = {}) =>
  ({ ok: status < 400, status, json: async () => body }) as Response
const grant = response(200, {
  objectKey: 'decks/week-3/test.pdf',
  url: 'https://storage.example.test/deck',
  headers: { 'Content-Type': 'application/pdf' },
})

const file = () =>
  new File(['%PDF-1'], 'week-3 slides.pdf', { type: 'application/pdf' })

function setup() {
  const onUploaded = jest.fn()
  const onClose = jest.fn()
  const dialog = (isOpen: boolean) => (
    <AddDeckDialog
      lessonId="week-3"
      isOpen={isOpen}
      onClose={onClose}
      onUploaded={onUploaded}
    />
  )
  const { rerender } = render(dialog(true), {
    wrapper: ({ children }: PropsWithChildren) => (
      <ViewerProvider viewer={testClientViewer('Mentor A')}>
        {children}
      </ViewerProvider>
    ),
  })
  return {
    onUploaded,
    onClose,
    setOpen: (isOpen: boolean) => rerender(dialog(isOpen)),
  }
}
const choose = (picked: File) =>
  fireEvent.change(screen.getByLabelText('PDF file'), {
    target: { files: [picked] },
  })
const submit = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Upload deck' }))

beforeEach(() => mockLoadPdf.mockResolvedValue(pdfWithPages([1600, 900])))
afterEach(() => jest.restoreAllMocks())

describe('AddDeckDialog', () => {
  it('shows the lesson, the file rules and the signed-in instructor', () => {
    setup()

    expect(
      screen.getByRole('dialog', { name: 'Add a slide deck' }),
    ).toBeVisible()
    expect(screen.getByLabelText('Week')).toHaveValue('week-3')
    expect(
      screen.getByText(
        'PDF only, widescreen (16:9), up to 50 MB. Export from PowerPoint, Google Slides or Keynote.',
      ),
    ).toBeVisible()
    expect(screen.getByLabelText('Instructor name')).toHaveValue('Mentor A')
  })

  it('names the deck after the chosen file', async () => {
    setup()
    choose(file())

    await waitFor(() =>
      expect(screen.getByLabelText('Deck name')).toHaveValue('week-3 slides'),
    )
  })

  it('uploads a dropped PDF to the week chosen in the dialog', async () => {
    const put = mockStoragePut()
    const uploadFetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(grant)
      .mockResolvedValueOnce(response(201, { ...deck, lessonId: 'week-4' }))
    const { onUploaded } = setup()
    fireEvent.change(screen.getByLabelText('Week'), {
      target: { value: 'week-4' },
    })
    fireEvent.drop(screen.getByRole('group', { name: 'PDF drop zone' }), {
      dataTransfer: { files: [file()] },
    })
    submit()
    await waitFor(() => expect(put.send).toHaveBeenCalled())
    expect(uploadFetch).toHaveBeenCalledWith(
      '/api/lessons/week-4/decks/uploads',
      expect.anything(),
    )
    act(() => put.finish(200))
    await waitFor(() =>
      expect(onUploaded).toHaveBeenCalledWith(
        expect.objectContaining({ lessonId: 'week-4' }),
      ),
    )
  })

  it('requires an instructor name before sending anything', async () => {
    const fetchMock = jest.spyOn(global, 'fetch')
    setup()
    choose(file())
    fireEvent.change(screen.getByLabelText('Instructor name'), {
      target: { value: '  ' },
    })
    submit()

    expect(await screen.findByText('Enter the instructor name.')).toBeVisible()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects a 4:3 PDF without uploading', async () => {
    mockLoadPdf.mockResolvedValue(pdfWithPages([1600, 900], [1200, 900]))
    const fetchMock = jest.spyOn(global, 'fetch')
    setup()
    choose(file())
    submit()

    expect(
      await screen.findByText(
        'Every slide must be widescreen (16:9). Export the deck as a widescreen PDF.',
      ),
    ).toBeVisible()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows progress, then the new deck', async () => {
    const put = mockStoragePut()
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(grant)
      .mockResolvedValueOnce(response(201, deck))
    const { onUploaded } = setup()
    choose(file())
    submit()

    await waitFor(() => expect(put.send).toHaveBeenCalled())
    act(() => put.progress(2, 4))
    expect(screen.getByRole('progressbar')).toHaveValue(0.5)
    expect(onUploaded).not.toHaveBeenCalled()
    act(() => put.finish(200))
    await waitFor(() => expect(onUploaded).toHaveBeenCalledWith(deck))
  })

  it('shows a PUT timeout and re-enables cancel and retry', async () => {
    const put = mockStoragePut()
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValueOnce(grant)
    const { onUploaded, onClose } = setup()
    choose(file())
    submit()
    await waitFor(() => expect(put.send).toHaveBeenCalled())
    expect(put.deadlineMs).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()

    act(() => put.expire())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /upload timed out/i,
    )
    expect(screen.getByRole('button', { name: 'Upload deck' })).toBeEnabled()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(onUploaded).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('keeps the file and labels and shows the error when finalize fails', async () => {
    const put = mockStoragePut()
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(grant)
      .mockResolvedValueOnce(
        response(400, { error: 'The stored deck is invalid.' }),
      )
    const { onUploaded } = setup()
    const picked = file()
    choose(picked)
    fireEvent.change(screen.getByLabelText('Deck name'), {
      target: { value: 'Demo slides' },
    })
    fireEvent.change(screen.getByLabelText('Instructor name'), {
      target: { value: 'Mentor B' },
    })
    submit()
    await waitFor(() => expect(put.send).toHaveBeenCalled())
    act(() => put.finish(200))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The stored deck is invalid.',
    )
    expect(screen.getByLabelText<HTMLInputElement>('PDF file').files?.[0]).toBe(
      picked,
    )
    expect(screen.getByLabelText('Deck name')).toHaveValue('Demo slides')
    expect(screen.getByLabelText('Instructor name')).toHaveValue('Mentor B')
    expect(onUploaded).not.toHaveBeenCalled()
  })

  it.each([
    [413, 'This file is too large to upload.'],
    [401, 'Your session has ended. Sign in again to upload a deck.'],
    [503, "Slide decks aren't set up in this environment yet."],
  ])(
    'keeps the dialog open and explains a %i from the server',
    async (status, message) => {
      jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(response(status, { error: message }))
      const { onUploaded } = setup()
      choose(file())
      submit()

      expect(await screen.findByText(message)).toBeVisible()
      expect(onUploaded).not.toHaveBeenCalled()
    },
  )

  it('keeps the dialog open with a general message on other failures', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(response(500))
    setup()
    choose(file())
    submit()

    expect(
      await screen.findByText(
        'The deck could not be uploaded. Check the file and try again.',
      ),
    ).toBeVisible()
  })

  it('shows the general message, not browser text, when the network fails', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new TypeError('Failed to fetch'))
    setup()
    choose(file())
    submit()

    expect(
      await screen.findByText(
        'The deck could not be uploaded. Check the file and try again.',
      ),
    ).toBeVisible()
    expect(screen.queryByText('Failed to fetch')).toBeNull()
  })

  it('asks for a PDF when the chosen file is not one or none is chosen', async () => {
    const fetchMock = jest.spyOn(global, 'fetch')
    setup()
    submit()
    expect(await screen.findByText('Choose a PDF file.')).toBeVisible()

    choose(new File(['hi'], 'notes.txt', { type: 'text/plain' }))
    expect(screen.queryByText('Choose a PDF file.')).toBeNull()
    submit()
    expect(await screen.findByText('Choose a PDF file.')).toBeVisible()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('cannot be closed while an upload is in progress', async () => {
    const put = mockStoragePut()
    let finish: (value: Response) => void = () => {}
    jest
      .spyOn(global, 'fetch')
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          finish = resolve
        }),
      )
      .mockResolvedValueOnce(response(201, deck))
    const { onClose, onUploaded } = setup()
    choose(file())
    submit()

    const cancel = await screen.findByRole('button', { name: 'Cancel' })
    await waitFor(() => expect(cancel).toBeDisabled())
    fireEvent.click(cancel)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeVisible()

    finish(grant)
    await waitFor(() => expect(put.send).toHaveBeenCalled())
    act(() => put.finish(200))
    await waitFor(() => expect(onUploaded).toHaveBeenCalled())
  })

  it('starts empty again when reopened', async () => {
    const { setOpen } = setup()
    choose(file())
    fireEvent.change(screen.getByLabelText('Instructor name'), {
      target: { value: 'Mentor B' },
    })
    await waitFor(() =>
      expect(screen.getByLabelText('Deck name')).toHaveValue('week-3 slides'),
    )

    setOpen(false)
    setOpen(true)

    expect(screen.getByLabelText('Instructor name')).toHaveValue('Mentor A')
    expect(screen.getByLabelText('Deck name')).toHaveValue('')
  })
})
