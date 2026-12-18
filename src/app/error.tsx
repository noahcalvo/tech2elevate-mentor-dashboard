'use client' // Error components must be Client Components

import { useEffect } from 'react'

import ErrorFallback from '@/components/ErrorFallback'

export default function ErrorComponent({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // Log the error to an error reporting service
    console.error(error)
  }, [error])

  return <ErrorFallback error={error} reset={reset} />
}
