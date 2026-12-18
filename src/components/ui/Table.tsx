import type { ReactNode, TableHTMLAttributes } from 'react'
import styles from './Table.module.css'
type Props = TableHTMLAttributes<HTMLTableElement> & {
  caption: ReactNode
  stickyFirstColumn?: boolean
  stickyHeader?: boolean
  scrollRegionLabel?: string
  scrollClassName?: string
}
export function Table({
  caption,
  stickyFirstColumn = false,
  stickyHeader = false,
  scrollRegionLabel,
  scrollClassName = '',
  children,
  className = '',
  ...props
}: Props) {
  return (
    <div
      className={`${styles.scroll} ${scrollClassName}`}
      role={scrollRegionLabel ? 'region' : undefined}
      aria-label={scrollRegionLabel}
      tabIndex={scrollRegionLabel ? 0 : undefined}
    >
      <table
        {...props}
        className={`${styles.table} ${stickyFirstColumn ? styles.stickyColumn : ''} ${stickyHeader ? styles.stickyHeader : ''} ${className}`}
      >
        <caption>{caption}</caption>
        {children}
      </table>
    </div>
  )
}
