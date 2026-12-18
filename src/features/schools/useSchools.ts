'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import type { School } from '@/server/storage/schools'

export async function fetchSchools(signal?: AbortSignal): Promise<School[]> {
  const response = await fetch('/api/schools', { cache: 'no-store', signal })
  if (!response.ok) throw new Error('Unable to load schools')
  const data: unknown = await response.json()
  if (!Array.isArray(data)) throw new Error('Expected a list of schools')
  return data
}

export function useSchools() {
  const [schools, setSchools] = useState<School[] | null>(null)
  const [error, setError] = useState(false)
  const inFlight = useRef<AbortController | null>(null)

  const reload = useCallback(async (): Promise<School[] | null> => {
    inFlight.current?.abort()
    const request = new AbortController()
    inFlight.current = request
    setError(false)
    setSchools(null)
    try {
      const data = await fetchSchools(request.signal)
      if (request.signal.aborted) return null
      setSchools(data)
      return data
    } catch {
      if (!request.signal.aborted) {
        setSchools(null)
        setError(true)
      }
      return null
    }
  }, [])

  useEffect(() => {
    void reload()
    return () => inFlight.current?.abort()
  }, [reload])

  return { schools, error, reload }
}
