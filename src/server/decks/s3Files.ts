import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { NodeHttpHandler } from '@smithy/node-http-handler'

import {
  DECK_CONTENT_TYPE,
  DECK_DOWNLOAD_CACHE_CONTROL,
  DECK_URL_TTL_SECONDS,
  type DeckFileStore,
} from './files'

// A storage connection should establish quickly so a dead endpoint fails fast.
const S3_CONNECTION_TIMEOUT_MS = 2_000
// Finalization only reads headers or a few bytes, or deletes one object.
const S3_REQUEST_TIMEOUT_MS = 5_000

export type S3DeckStorageConfig = {
  bucket: string
  endpoint: string
  region: string
  accessKeyId: string
  secretAccessKey: string
}

function isMissingObject(error: unknown): boolean {
  const failure = error as {
    name?: string
    $metadata?: { httpStatusCode?: number }
  }
  return (
    failure.name === 'NoSuchKey' || failure.$metadata?.httpStatusCode === 404
  )
}

export function createS3DeckFileStore(
  config: S3DeckStorageConfig,
): DeckFileStore {
  // The browser supplies the PUT body; there is no body to checksum at signing time.
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    requestHandler: new NodeHttpHandler({
      connectionTimeout: S3_CONNECTION_TIMEOUT_MS,
      requestTimeout: S3_REQUEST_TIMEOUT_MS,
      socketTimeout: S3_REQUEST_TIMEOUT_MS,
      throwOnRequestTimeout: true,
    }),
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  const object = (key: string) => ({ Bucket: config.bucket, Key: key })

  return {
    async createUploadUrl(key, sizeBytes) {
      const url = await getSignedUrl(
        client,
        new PutObjectCommand({
          ...object(key),
          ContentType: DECK_CONTENT_TYPE,
          ContentLength: sizeBytes,
        }),
        {
          expiresIn: DECK_URL_TTL_SECONDS,
          signableHeaders: new Set(['content-type']),
        },
      )
      return { url, headers: { 'Content-Type': DECK_CONTENT_TYPE } }
    },
    async createDownloadUrl(key) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          ...object(key),
          ResponseContentType: DECK_CONTENT_TYPE,
          ResponseCacheControl: DECK_DOWNLOAD_CACHE_CONTROL,
        }),
        { expiresIn: DECK_URL_TTL_SECONDS },
      )
    },
    async head(key) {
      try {
        const { ContentLength } = await client.send(
          new HeadObjectCommand(object(key)),
        )
        if (ContentLength === undefined)
          throw new Error('Missing deck content length')
        return { sizeBytes: ContentLength }
      } catch (error) {
        if (isMissingObject(error)) return null
        throw error
      }
    },
    async readStart(key, length) {
      try {
        const result = await client.send(
          new GetObjectCommand({
            ...object(key),
            Range: `bytes=0-${length - 1}`,
          }),
        )
        return (await result.Body?.transformToByteArray()) ?? null
      } catch (error) {
        if (isMissingObject(error)) return null
        throw error
      }
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand(object(key)))
    },
  }
}
