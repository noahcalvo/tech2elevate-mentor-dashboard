'use client'

import type { ReactNode } from 'react'
import { usePageHeadingRef } from './layout/useHeadingFocus'
import styles from './PageHeader.module.css'

type PageHeaderProps = {
  title: string
  description?: ReactNode
  context?: string
  action?: ReactNode
}

export const PageHeader = ({
  title,
  description,
  context,
  action,
}: PageHeaderProps) => {
  const headingRef = usePageHeadingRef()
  return (
    <header className={styles.header}>
      <div>
        {context && <p className={styles.context}>{context}</p>}
        <h1 ref={headingRef} tabIndex={-1}>
          {title}
        </h1>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {action && <div>{action}</div>}
    </header>
  )
}
