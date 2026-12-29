'use client'

import { useRouter } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { installHistoryGuard } from '@/components/historyGuard'

import type { MouseEvent, ReactNode } from 'react'

type UnsavedChangesRegistry = {
  report: (source: string, dirty: boolean) => void
  hasUnsavedChanges: () => boolean
  confirmLeave: (opener?: HTMLElement) => Promise<boolean>
  navigate: (href: string) => void
}

const UnsavedChangesContext = createContext<UnsavedChangesRegistry | null>(null)

export const leaveWithoutSavingMessage =
  'Leave without saving your review changes?'

/**
 * Lets pages with drafts (for example a student review) guard navigation that
 * lives outside the page, such as the side navigation, header logo and the
 * browser's Back and Forward buttons.
 */
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const sources = useRef(new Set<string>())
  const pending = useRef<((allowed: boolean) => void) | null>(null)
  const returnFocusRef = useRef<HTMLElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const finish = useCallback((allowed: boolean) => {
    const resolve = pending.current
    pending.current = null
    setIsOpen(false)
    resolve?.(allowed)
  }, [])
  useEffect(
    () => () => {
      pending.current?.(false)
      pending.current = null
    },
    [],
  )
  const confirmLeave = useCallback((opener?: HTMLElement) => {
    if (pending.current) return Promise.resolve(false)
    returnFocusRef.current = opener ?? null
    return new Promise<boolean>((resolve) => {
      pending.current = resolve
      setIsOpen(true)
    })
  }, [])
  // Without an opener, the dialog returns focus to wherever it was.
  useEffect(
    () =>
      installHistoryGuard(window, {
        isDirty: () => sources.current.size > 0,
        confirm: () => confirmLeave(),
      }),
    [confirmLeave],
  )
  const value = useMemo<UnsavedChangesRegistry>(
    () => ({
      report(source, dirty) {
        if (dirty) sources.current.add(source)
        else sources.current.delete(source)
      },
      hasUnsavedChanges: () => sources.current.size > 0,
      confirmLeave,
      navigate: (href) => router.push(href),
    }),
    [router, confirmLeave],
  )
  return (
    <UnsavedChangesContext.Provider value={value}>
      {children}
      <ConfirmDialog
        isOpen={isOpen}
        returnFocusRef={returnFocusRef}
        heading="Discard unsaved changes?"
        confirmLabel="Discard changes"
        cancelLabel="Stay"
        tone="destructive"
        onConfirm={() => finish(true)}
        onCancel={() => finish(false)}
      >
        Your changes have not been saved. If you leave now, they will be lost.
      </ConfirmDialog>
    </UnsavedChangesContext.Provider>
  )
}

/** Ask before leaving a dirty page or in-page draft. */
export function useConfirmLeave(localDirty = false) {
  const registry = useContext(UnsavedChangesContext)
  return useCallback(
    (opener?: HTMLElement) => {
      if (!localDirty && !registry?.hasUnsavedChanges()) {
        return Promise.resolve(true)
      }
      return registry
        ? registry.confirmLeave(opener)
        : Promise.resolve(window.confirm(leaveWithoutSavingMessage))
    },
    [registry, localDirty],
  )
}

/** Report whether the calling component currently holds unsaved changes. */
export function useReportUnsavedChanges(dirty: boolean) {
  const registry = useContext(UnsavedChangesContext)
  const source = useId()
  useEffect(() => {
    registry?.report(source, dirty)
    return () => registry?.report(source, false)
  }, [registry, source, dirty])
}

/**
 * Returns a click-capture handler for links that asks before leaving unsaved
 * changes. `localDirty` covers callers rendered without the provider.
 */
export function useLeaveGuard(localDirty = false) {
  const registry = useContext(UnsavedChangesContext)
  return useCallback(
    (event: MouseEvent<HTMLElement>) => {
      const target = event.target
      const anchor =
        target instanceof Element ? target.closest('a[href]') : null
      const href = anchor?.getAttribute('href')
      if (!href || !(anchor instanceof HTMLElement)) return
      const dirty = localDirty || Boolean(registry?.hasUnsavedChanges())
      if (!dirty) return
      // Outside the provider, preserve the synchronous native confirmation.
      if (!registry && window.confirm(leaveWithoutSavingMessage)) return
      event.preventDefault()
      event.stopPropagation()
      if (!registry) return
      void registry.confirmLeave(anchor).then((allowed) => {
        if (allowed) registry.navigate(href)
      })
    },
    [registry, localDirty],
  )
}
