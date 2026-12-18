import type { HTMLAttributes } from 'react'
import styles from './Skeleton.module.css'
export function Skeleton({
  className = '',
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      {...props}
      aria-hidden="true"
      className={`${styles.skeleton} ${className}`}
    />
  )
}
