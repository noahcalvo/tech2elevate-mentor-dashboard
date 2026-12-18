import styles from './ProgressBar.module.css'
export function ProgressBar({
  value,
  max = 100,
  label,
}: {
  value: number
  max?: number
  label: string
}) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100
  const safeValue = Number.isFinite(value)
    ? Math.min(safeMax, Math.max(0, value))
    : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={safeValue}
      className={styles.bar}
    >
      <span
        className={styles.fill}
        style={{ width: `${(safeValue / safeMax) * 100}%` }}
      />
    </div>
  )
}
