'use client'

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react'

type HeadingFocus = {
  /** Track the page's heading. Returns a cleanup for when it is removed. */
  register(heading: HTMLElement): () => void
  /** Request focus for the new page's heading, or drop an earlier request. */
  pathnameChanged(wantsHeading: boolean): void
  /** Focus the heading if it was requested and the user hasn't moved on. */
  settle(): void
}

export const HeadingFocusContext = createContext<HeadingFocus | null>(null)

function createHeadingFocus(): HeadingFocus {
  let current: HTMLElement | null = null
  // `from` is where focus may still be if the user hasn't moved it themselves.
  let request: { from: Element | null; blocked: boolean } | null = null

  function settle() {
    if (!request || !current || request.blocked) return
    const active = document.activeElement
    const userMoved =
      active && active !== document.body && active !== request.from
    request = null
    // The router owns scrolling, including restoring it on Back.
    if (!userMoved) current.focus({ preventScroll: true })
  }

  /** Nothing behind an open modal dialog can take focus, so wait for it. */
  function requestFocus() {
    const dialog = document.querySelector('dialog[open]')
    const latest = { from: document.activeElement, blocked: dialog !== null }
    request = latest
    // By the time this event fires, the dialog has returned focus to its opener.
    dialog?.addEventListener(
      'close',
      () => {
        if (request !== latest) return
        requestFocus()
        settle()
      },
      { once: true },
    )
  }

  return {
    register(heading) {
      current = heading
      return () => {
        if (current === heading) current = null
        // A page can swap its loading heading for the final one. Follow it
        // only if the old heading still had focus.
        if (document.activeElement === heading)
          request = { from: null, blocked: false }
      }
    },
    pathnameChanged(wantsHeading) {
      if (wantsHeading) requestFocus()
      else request = null
    },
    settle,
  }
}

/**
 * Moves focus to the page heading after a client-side pathname change. Call it
 * from a layout that stays mounted, and provide the result to its pages.
 */
export function useHeadingFocusOnNavigation(
  pathname: string,
  hasPageHeader: boolean,
) {
  const headingFocus = useMemo(() => createHeadingFocus(), [])
  const previous = useRef(pathname)

  // Decide in a layout effect so that every heading settles afterwards.
  useLayoutEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    headingFocus.pathnameChanged(hasPageHeader && !window.location.hash)
  }, [headingFocus, pathname, hasPageHeader])
  useEffect(() => headingFocus.settle(), [headingFocus, pathname])

  return headingFocus
}

/** Returns the ref for a page's `h1`. */
export function usePageHeadingRef() {
  const headingFocus = useContext(HeadingFocusContext)
  const ref = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(
    () => (ref.current ? headingFocus?.register(ref.current) : undefined),
    [headingFocus],
  )
  useEffect(() => headingFocus?.settle(), [headingFocus])

  return ref
}
