/** @jest-environment node */
import { S3Client } from '@aws-sdk/client-s3'
import { NodeHttpHandler } from '@smithy/node-http-handler'
import { createS3DeckFileStore } from '../../src/server/decks/s3Files'

jest.mock('@aws-sdk/client-s3', () => ({ S3Client: jest.fn() }))
jest.mock('@smithy/node-http-handler', () => ({ NodeHttpHandler: jest.fn() }))

it('uses a Node request handler with finite connection, request and idle socket timeouts', () => {
  createS3DeckFileStore({
    bucket: 'test-decks',
    endpoint: 'https://storage.example.test',
    region: 'auto',
    accessKeyId: 'test-access',
    secretAccessKey: 'test-secret',
  })

  const handler = jest.mocked(NodeHttpHandler)
  expect(handler).toHaveBeenCalledTimes(1)
  const options = handler.mock.calls[0][0]
  expect(options).toEqual(
    expect.objectContaining({ throwOnRequestTimeout: true }),
  )
  if (!options || typeof options === 'function')
    throw new Error('Expected handler options')
  for (const timeout of [
    options.connectionTimeout,
    options.requestTimeout,
    options.socketTimeout,
  ]) {
    expect(timeout).toBeGreaterThan(0)
    expect(timeout).toBeLessThan(30_000)
  }
  expect(S3Client).toHaveBeenCalledWith(
    expect.objectContaining({ requestHandler: handler.mock.instances[0] }),
  )
})
