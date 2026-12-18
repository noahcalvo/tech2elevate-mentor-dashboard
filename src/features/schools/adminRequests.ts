'use client'

import { useEffect, useState } from 'react'

type ListResult<Row> =
  | { kind: 'loading' }
  | { kind: 'denied' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rows: Row[] }

async function errorMessage(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null)
  if (
    body &&
    typeof body === 'object' &&
    'error' in body &&
    typeof body.error === 'string'
  ) {
    return body.error
  }
  return fallback
}

export function useAdminList<Row>(path: string, fallback: string) {
  const [result, setResult] = useState<ListResult<Row>>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    async function load() {
      try {
        const response = await fetch(path, {
          cache: 'no-store',
          signal: request.signal,
        })
        if (request.signal.aborted) return
        if (response.status === 403 || response.status === 404) {
          setResult({ kind: 'denied' })
          return
        }
        if (!response.ok)
          throw new Error(await errorMessage(response, fallback))
        const rows: Row[] = await response.json()
        if (!request.signal.aborted) setResult({ kind: 'ready', rows })
      } catch (error) {
        if (!request.signal.aborted)
          setResult({
            kind: 'error',
            message: error instanceof Error ? error.message : fallback,
          })
      }
    }
    void load()
    return () => request.abort()
  }, [path, fallback, attempt])

  return {
    result,
    retry() {
      setResult({ kind: 'loading' })
      setAttempt((value) => value + 1)
    },
    update(transform: (rows: Row[]) => Row[]) {
      setResult((current) =>
        current.kind === 'ready'
          ? { kind: 'ready', rows: transform(current.rows) }
          : current,
      )
    },
    deny() {
      setResult({ kind: 'denied' })
    },
  }
}

export async function changeSchoolData(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  fallback: string,
  data?: Record<string, string>,
) {
  const response = await fetch(path, {
    method,
    ...(data && {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    }),
  }).catch(() => {
    throw new Error(fallback)
  })
  if (!response.ok) throw new Error(await errorMessage(response, fallback))
  return response
}
