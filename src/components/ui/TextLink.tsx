import Link from 'next/link'
import type { ComponentProps } from 'react'
import styles from './TextLink.module.css'
export function TextLink({
  className = '',
  ...props
}: ComponentProps<typeof Link>) {
  return <Link {...props} className={`${styles.link} ${className}`} />
}
