import type { ReactNode } from 'react'
import styles from './SectionHeader.module.css'

type SectionHeaderProps = {
  title: string
  id?: string
  description?: ReactNode
  action?: ReactNode
}

export const SectionHeader = ({
  title,
  id,
  description,
  action,
}: SectionHeaderProps) => (
  <div className={styles.header}>
    <div>
      <h2 id={id}>{title}</h2>
      {description && <p>{description}</p>}
    </div>
    {action}
  </div>
)
