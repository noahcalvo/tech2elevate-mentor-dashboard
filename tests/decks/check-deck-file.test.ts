import { checkDeckFile } from '../../src/features/decks/checkDeckFile'
import { loadPdf } from '../../src/features/decks/pdf'

jest.mock('../../src/features/decks/pdf')

const mockLoadPdf = jest.mocked(loadPdf)
const pdf = (...sizes: Array<[number, number]>) =>
  ({
    numPages: sizes.length,
    pageSize: async (page: number) => ({
      width: sizes[page - 1][0],
      height: sizes[page - 1][1],
    }),
    renderPage: jest.fn(),
    destroy: jest.fn(),
  }) as Awaited<ReturnType<typeof loadPdf>>
const pdfFile = () =>
  new File(['%PDF-1'], 'slides.pdf', { type: 'application/pdf' })

beforeEach(() => mockLoadPdf.mockClear())

it('accepts a widescreen PDF and releases it', async () => {
  const opened = pdf([1600, 900])
  mockLoadPdf.mockResolvedValue(opened)

  expect(await checkDeckFile(pdfFile())).toBeNull()
  expect(opened.destroy).toHaveBeenCalled()
})

it('rejects a file that is not a PDF', async () => {
  const text = new File(['hi'], 'notes.txt', { type: 'text/plain' })

  expect(await checkDeckFile(text)).toBe('Choose a PDF file.')
  expect(mockLoadPdf).not.toHaveBeenCalled()
})

it('rejects a file over 50 MB', async () => {
  const big = pdfFile()
  Object.defineProperty(big, 'size', { value: 52428801 })

  expect(await checkDeckFile(big)).toBe('This file is larger than 50 MB.')
})

it('rejects a PDF that cannot be opened', async () => {
  mockLoadPdf.mockRejectedValue(new Error('bad'))

  expect(await checkDeckFile(pdfFile())).toBe(
    'This PDF could not be opened. Export it again and try again.',
  )
})
