'use client'

import { Button } from '@/components/ui/Button'
import styles from './BetaNotice.module.css'
import { useId, useRef, useState } from 'react'

export const BETA_WARNING =
  'Do not enter real student information until the program and schools approve it. Admins and mentors can view and edit every student at their own schools.'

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
        Synthetic data only
      </Button>
      <div id={panelId} className={styles.panel} hidden={!open}>
        {BETA_WARNING}
      </div>
    </div>
  )
}
