import { getInitials } from '@/components/initials'
import styles from './Avatar.module.css'
export function Avatar({
  name,
  decorative = false,
}: {
  name: string
  /** Hide the initials where the name is written beside them. */
  decorative?: boolean
}) {
  const initials = getInitials(name)
  // Beside the written name, the initials are a picture. Drawing them with CSS
  // keeps them out of a control's text, which its accessible name must contain.
  if (decorative)
    return (
      <span className={styles.avatar} data-initials={initials} aria-hidden />
    )
  return (
    <span className={styles.avatar} role="img" aria-label={name}>
      {initials}
    </span>
  )
}
