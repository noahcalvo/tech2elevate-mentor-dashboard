import Link from 'next/link'
import type { ComponentProps } from 'react'
import type { ButtonSize, ButtonVariant } from './Button'
import styles from './Button.module.css'
import own from './ButtonLink.module.css'

type Props = ComponentProps<typeof Link> & {
  variant?: ButtonVariant
  size?: ButtonSize
}
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: Props) {
  return (
    <Link
      {...props}
      className={`${styles.button} ${styles[variant]} ${styles[size]} ${own.link} ${className}`}
    />
  )
}
