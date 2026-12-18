import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

const NO_SUCH_KEY =
  '<?xml version="1.0" encoding="UTF-8"?><Error><Code>NoSuchKey</Code><Message>missing</Message></Error>'

export type FakeS3Server = { endpoint: string; close(): Promise<void> }

// Minimal path-style S3 stand-in. It does not verify signatures or checksums.
export async function startFakeS3Server({
  allowOrigin,
}: { allowOrigin?: string } = {}): Promise<FakeS3Server> {
  const objects = new Map<string, Buffer>()
  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const path = decodeURIComponent(url.pathname)
    if (allowOrigin && req.headers.origin === allowOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowOrigin)
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') {
      res
        .writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, PUT, HEAD',
          'Access-Control-Allow-Headers': 'content-type, range',
        })
        .end()
      return
    }
    if (req.method === 'PUT') {
      const chunks: Buffer[] = []
      req.on('data', (chunk: Buffer) => chunks.push(chunk))
      req.on('end', () => {
        objects.set(path, Buffer.concat(chunks))
        res.writeHead(200, { ETag: '"fake"' }).end()
      })
      return
    }
    if (req.method === 'DELETE') {
      objects.delete(path)
      res.writeHead(204).end()
      return
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      const body = objects.get(path)
      if (!body) {
        res
          .writeHead(404, { 'Content-Type': 'application/xml' })
          .end(NO_SUCH_KEY)
        return
      }
      const headers = {
        'Content-Type':
          url.searchParams.get('response-content-type') ??
          'application/octet-stream',
        'Content-Length': body.length,
        'Cache-Control':
          url.searchParams.get('response-cache-control') ?? 'public',
      }
      const range =
        req.method === 'GET' && /^bytes=0-(\d+)$/.exec(req.headers.range ?? '')
      if (range) {
        if (body.length === 0) {
          res.writeHead(416, { 'Content-Range': 'bytes */0' }).end()
          return
        }
        const end = Math.min(Number(range[1]), body.length - 1)
        res
          .writeHead(206, {
            ...headers,
            'Content-Range': `bytes 0-${end}/${body.length}`,
            'Content-Length': end + 1,
          })
          .end(body.subarray(0, end + 1))
        return
      }
      res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body)
      return
    }
    res.writeHead(405).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    endpoint: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections()
        server.close((error) => (error ? reject(error) : resolve()))
      }),
  }
}
