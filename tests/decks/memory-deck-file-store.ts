export function createMemoryDeckFileStore() {
  const files = new Map<string, Uint8Array<ArrayBuffer>>()
  const urlFor = (key: string) =>
    `https://memory.example.test/${encodeURIComponent(key)}`
  return {
    async createUploadUrl(key: string, _sizeBytes: number) {
      return {
        url: urlFor(key),
        headers: { 'Content-Type': 'application/pdf' },
      }
    },
    async createDownloadUrl(key: string) {
      return urlFor(key)
    },
    async head(key: string) {
      const body = files.get(key)
      return body ? { sizeBytes: body.length } : null
    },
    async readStart(key: string, length: number) {
      return files.get(key)?.slice(0, length) ?? null
    },
    async delete(key: string) {
      files.delete(key)
    },
    async request(url: string, init?: RequestInit) {
      const request = new Request(url, init)
      const key = decodeURIComponent(new URL(url).pathname.slice(1))
      if (request.method === 'PUT') {
        files.set(key, new Uint8Array(await request.arrayBuffer()))
        return new Response(null, { status: 204 })
      }
      const body = files.get(key)
      return body
        ? new Response(body, {
            headers: {
              'Content-Type': 'application/pdf',
              'Cache-Control': 'private, no-store',
            },
          })
        : new Response(null, { status: 404 })
    },
  }
}
