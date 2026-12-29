import type { TextareaHTMLAttributes } from 'react'
import styles from './TextArea.module.css'
export function TextArea({
  className = '',
  rows = 3,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      rows={rows}
      className={`${styles.input} ${className}`}
    />
  )
}
