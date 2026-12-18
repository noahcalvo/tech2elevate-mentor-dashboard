import type { HTMLAttributes, ReactNode } from 'react'
import styles from './Panel.module.css'
type Props = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
}
export function Panel({
  title,
  description,
  actions,
  children,
  className = '',
  ...props
}: Props) {
  return (
    <section {...props} className={`${styles.panel} ${className}`}>
      {(title || description || actions) && (
        <header className={styles.header}>
          <div>
            {title && <h2 className={styles.title}>{title}</h2>}
            {description && <p className={styles.description}>{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}
