'use client'

import NextLink from 'next/link'
import styles from './PageBreadcrumbs.module.css'

import type { MouseEvent } from 'react'

export type Crumb = {
  label: string
  href?: string
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void
}

export const PageBreadcrumbs = ({
  items,
  label = 'Breadcrumb',
}: {
  items: Crumb[]
  label?: string
}) => (
  <nav aria-label={label} className={styles.breadcrumbs}>
    <ol>
      {items.map((item, index) => (
        <li key={index}>
          {index > 0 && <span aria-hidden="true"> / </span>}
          {item.href && index < items.length - 1 ? (
            <NextLink href={item.href} onClickCapture={item.onNavigate}>
              {item.label}
            </NextLink>
          ) : (
            <span
              aria-current={index === items.length - 1 ? 'page' : undefined}
            >
              {item.label}
            </span>
          )}
        </li>
      ))}
    </ol>
  </nav>
)
