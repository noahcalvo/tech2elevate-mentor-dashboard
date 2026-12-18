export type StatusTone = 'neutral' | 'positive' | 'attention' | 'info'

type StatusLabelProps = {
  children: string
  tone?: StatusTone
}

// Color reinforces the text; it never carries meaning on its own.
export const StatusLabel = ({
  children,
  tone = 'neutral',
}: StatusLabelProps) => (
  <span className={`${styles.status} ${styles[tone]}`}>{children}</span>
)
import styles from './StatusLabel.module.css'
