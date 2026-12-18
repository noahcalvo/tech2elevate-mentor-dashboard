import { uploadDeck } from '../../src/features/decks/upload'
import { mockStoragePut } from './mock-storage-put'

const labels = { name: 'Intro slides', instructorName: 'Mentor A' }
const file = new File(['%PDF-'], 'demo.pdf', { type: 'application/pdf' })
const grant = {
  url: 'https://storage.example.test/deck',
  objectKey: 'decks/week-3/test.pdf',
  headers: { 'Content-Type': 'application/pdf' },
}
const deck = {
  ...labels,
  id: 'deck-1',
  lessonId: 'week-3',
  sizeBytes: 5,
  uploadedAt: '2026-12-09T15:00:00.000Z',
}
const json = (body: unknown) =>
  ({ ok: true, json: async () => body }) as Response
const startUpload = (onProgress = jest.fn()) =>
  uploadDeck('week-3', file, labels, onProgress)

afterEach(() => jest.restoreAllMocks())

it('sends only JSON to the API and PUTs the file to the signed URL before finalizing', async () => {
  const fetchMock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(json(grant))
    .mockResolvedValueOnce(json(deck))
  const put = mockStoragePut()
  const onProgress = jest.fn()
  const result = startUpload(onProgress)
  await put.sent
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock).toHaveBeenNthCalledWith(
    1,
    '/api/lessons/week-3/decks/uploads',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...labels, sizeBytes: 5 }),
      signal: expect.any(AbortSignal),
    },
  )
  expect(put.open).toHaveBeenCalledWith('PUT', grant.url)
  expect(put.setRequestHeader).toHaveBeenCalledWith(
    'Content-Type',
    'application/pdf',
  )
  expect(put.send).toHaveBeenCalledWith(file)
  put.progress(2, 5)
  expect(onProgress).toHaveBeenCalledWith(0.4)
  put.finish(200)
  await expect(result).resolves.toEqual(deck)
  expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/lessons/week-3/decks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...labels, objectKey: grant.objectKey }),
    signal: expect.any(AbortSignal),
  })
})

it('reports a storage PUT error without finalizing', async () => {
  const fetchMock = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(json(grant))
  const put = mockStoragePut()
  const failure = expect(startUpload()).rejects.toThrow('Upload grant expired')
  await put.sent
  put.finish(
    403,
    '<Error><Code>AccessDenied</Code><Message>Upload grant expired</Message></Error>',
  )
  await failure
  expect(fetchMock).toHaveBeenCalledTimes(1)
})
