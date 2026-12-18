'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/Button'
import '@fontsource-variable/inter/index.css'
import '../styles/tokens.css'
import '../styles/global.css'
import styles from './global-error.module.css'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className={styles.page}>
        <main>
          <h1>Something went wrong</h1>
          <p>An unexpected error occurred.</p>
          <Button onClick={reset}>Try again</Button>
        </main>
      </body>
    </html>
  )
}
