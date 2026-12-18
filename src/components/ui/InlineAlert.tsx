import type { ReactNode } from 'react'
import styles from './InlineAlert.module.css'
export function InlineAlert({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error'
  children: ReactNode
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={`${styles.alert} ${styles[tone]}`}
    >
      {children}
    </div>
  )
}
