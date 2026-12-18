'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { ReactElement, ReactNode, RefObject } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { InlineAlert } from '@/components/ui/InlineAlert'
import styles from './AdminPages.module.css'

export function AdminFormDialog({
  title,
  submitLabel = title,
  children,
  onSubmit,
  onClose,
  returnFocusRef,
}: {
  title: string
  submitLabel?: string
  children: ReactNode
  onSubmit(data: FormData): Promise<void | ReactElement>
  onClose(): void
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const formId = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ReactElement | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (result) resultRef.current?.focus()
  }, [result])

  async function submit(data: FormData) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const content = await onSubmit(data)
      if (content) setResult(content)
      else onClose()
    } catch (problem) {
      setError(
        problem instanceof Error
          ? problem.message
          : 'Unable to save. Try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      title={title}
      className={styles.dialog}
      returnFocusRef={returnFocusRef}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        result ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form={formId} loading={busy}>
              {submitLabel}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div
          ref={resultRef}
          tabIndex={-1}
          role="group"
          aria-label="Invite link created"
          className={styles.result}
        >
          {result}
        </div>
      ) : (
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault()
            void submit(new FormData(event.currentTarget))
          }}
        >
          <fieldset disabled={busy} className={styles.form}>
            {children}
          </fieldset>
          {error && <InlineAlert tone="error">{error}</InlineAlert>}
        </form>
      )}
    </Dialog>
  )
}
