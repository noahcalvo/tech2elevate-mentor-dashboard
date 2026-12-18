'use client'
import { useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import styles from './Dialog.module.css'
type Props = {
  open: boolean
  onClose: () => void
  title: string
  footer?: ReactNode
  children?: ReactNode
  returnFocusRef?: RefObject<HTMLElement | null>
  className?: string
}
export function Dialog({
  open,
  onClose,
  title,
  footer,
  children,
  returnFocusRef,
  className,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    if (!open) return undefined
    const dialog = ref.current
    if (!dialog) return undefined
    // Safari may not focus clicked buttons; pass returnFocusRef for those triggers.
    const opener =
      returnFocusRef?.current ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null)
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
      // The caller can intentionally redirect focus if closing removes the opener.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const target = returnFocusRef?.current ?? opener
      if (target?.isConnected) target.focus()
    }
  }, [open, returnFocusRef])
  if (!open) return null
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={onClose}
      className={className ? `${styles.dialog} ${className}` : styles.dialog}
    >
      <h2 id={id} className={styles.title}>
        {title}
      </h2>
      <div>{children}</div>
      {footer && <footer className={styles.footer}>{footer}</footer>}
    </dialog>
  )
}
