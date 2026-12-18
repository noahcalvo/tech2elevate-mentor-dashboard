import { cloneElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import styles from './Field.module.css'
type ControlProps = {
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false'
}
type Props = {
  id: string
  label: ReactNode
  hint?: ReactNode
  error?: ReactNode
  children: ReactElement<ControlProps>
}
export function Field({ id, label, hint, error, children }: Props) {
  const describedBy =
    [
      children.props['aria-describedby'],
      hint && `${id}-hint`,
      error && `${id}-error`,
    ]
      .filter(Boolean)
      .join(' ') || undefined
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {cloneElement(children, {
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : children.props['aria-invalid'],
      })}
      {hint && (
        <div id={`${id}-hint`} className={styles.hint}>
          {hint}
        </div>
      )}
      {error && (
        <div id={`${id}-error`} className={styles.error}>
          {error}
        </div>
      )}
    </div>
  )
}
