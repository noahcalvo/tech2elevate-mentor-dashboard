'use client'
import { useEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import styles from './ConfirmDialog.module.css'

export type ConfirmDialogProps = {
  isOpen: boolean
  heading: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'default' | 'destructive'
  isBusy?: boolean
  error?: string
  onConfirm(): void
  onCancel(): void
  returnFocusRef?: RefObject<HTMLElement | null>
}
function CancelButton({
  label,
  busy,
  onCancel,
}: {
  label: string
  busy: boolean
  onCancel(): void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const timer = window.setTimeout(() => ref.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <Button ref={ref} variant="secondary" disabled={busy} onClick={onCancel}>
      {label}
    </Button>
  )
}
export function ConfirmDialog({
  isOpen,
  heading,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'default',
  isBusy = false,
  error,
  onConfirm,
  onCancel,
  returnFocusRef,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={isOpen}
      title={heading}
      returnFocusRef={returnFocusRef}
      onClose={() => {
        if (!isBusy) onCancel()
      }}
      footer={
        <>
          <CancelButton label={cancelLabel} busy={isBusy} onCancel={onCancel} />
          <Button
            variant={tone === 'destructive' ? 'danger' : 'primary'}
            disabled={isBusy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className={styles.content}>
        {children}
        {error && <p role="alert">{error}</p>}
      </div>
    </Dialog>
  )
}
