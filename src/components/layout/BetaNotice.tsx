'use client'

import { Button } from '@/components/ui/Button'
import styles from './BetaNotice.module.css'
import { useId, useRef, useState } from 'react'

export const BETA_WARNING =
  'Anyone who can sign in and reach the app may view and edit every student; mentor-specific access controls have not been added. Use synthetic data only and do not enter real student information.'

export function BetaNotice() {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  return (
    <div
      className={styles.notice}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation()
          setOpen(false)
          buttonRef.current?.focus()
        }
      }}
    >
      <Button
        ref={buttonRef}
        variant="quiet"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        Synthetic data only — access controls not ready
      </Button>
      <div id={panelId} className={styles.panel} hidden={!open}>
        {BETA_WARNING}
      </div>
    </div>
  )
}
