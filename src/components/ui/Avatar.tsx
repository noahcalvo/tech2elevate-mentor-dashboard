import { getInitials } from '@/components/initials'
import styles from './Avatar.module.css'
export function Avatar({ name }: { name: string }) {
  return (
    <span className={styles.avatar} role="img" aria-label={name}>
      {getInitials(name)}
    </span>
  )
}
