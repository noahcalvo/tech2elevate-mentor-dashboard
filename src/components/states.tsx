'use client'

import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import styles from './states.module.css'
import type { ReactNode } from 'react'

export function EmptyState({
  children,
  action,
}: {
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className={styles.empty}>
      {children}
      {action}
    </div>
  )
}

export function InlineError({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className={styles.error}>
      <p role="alert">{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function LoadingState({
  label,
  rows = 3,
}: {
  label: string
  rows?: number
}) {
  return (
    <div>
      <span className={styles.srOnly} role="status">
        {label}
      </span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton
          key={index}
          style={{ display: 'block', height: '40px', marginBottom: 8 }}
        />
      ))}
    </div>
  )
}
