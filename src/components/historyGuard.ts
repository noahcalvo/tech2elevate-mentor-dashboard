export type HistoryGuardOptions = {
  /** Whether leaving now would lose unsaved changes. */
  isDirty(): boolean
  /** Ask the user. Resolves `true` to leave, `false` to stay. */
  confirm(): Promise<boolean>
}

/**
 * Asks before browser Back or Forward leaves unsaved changes.
 *
 * The Next.js App Router can't block history traversal, so this uses the
 * Navigation API: it cancels the traversal and, if the user chooses to leave,
 * replays it. Browsers refuse to cancel some traversals, such as repeated Back
 * presses without a click or key press in between. Then the guard hides the
 * `popstate` event from the router (a capture listener on the window runs
 * first), steps back to the page and asks.
 *
 * Traversals to another document (out of the app, or to before a reload) are
 * left to the page's `beforeunload` prompt. Browsers without the Navigation
 * API are left unguarded. Returns a function that removes the guard.
 */
export function installHistoryGuard(
  win: Window,
  { isDirty, confirm }: HistoryGuardOptions,
): () => void {
  const navigation = (win as Partial<Pick<Window, 'navigation'>>).navigation
  if (!navigation?.currentEntry) return () => {}
  const nav = navigation
  const currentIndex = () => nav.currentEntry?.index ?? -1
  // The entry the page is showing. Traversals update it only once the router
  // has been allowed to see them.
  let index = currentIndex()
  // Let the next traversal through: the user chose to leave.
  let leaving = false
  // The guard's own step back, which the router must not see.
  let returning = false

  function onNavigate(event: NavigateEvent) {
    if (event.navigationType !== 'traverse' || leaving || returning) return
    if (!event.cancelable || !event.destination.sameDocument || !isDirty()) {
      return
    }
    event.preventDefault()
    const { key } = event.destination
    void confirm().then((allowed) => {
      if (!allowed) return
      leaving = true
      const result = nav.traverseTo(key)
      result.committed.catch(() => {
        leaving = false
      })
      result.finished.catch(() => {})
    })
  }

  function onEntryChange(event: NavigationCurrentEntryChangeEvent) {
    if (event.navigationType !== 'traverse') index = currentIndex()
  }

  function onPopState(event: PopStateEvent) {
    const current = currentIndex()
    if (returning) {
      returning = false
      if (current === index) {
        event.stopImmediatePropagation()
        return
      }
    }
    const delta = current - index
    if (leaving || delta === 0 || !isDirty()) {
      leaving = false
      index = current
      return
    }
    event.stopImmediatePropagation()
    returning = true
    win.history.go(-delta)
    void confirm().then((allowed) => {
      if (!allowed) return
      leaving = true
      win.history.go(delta)
    })
  }

  nav.addEventListener('navigate', onNavigate)
  nav.addEventListener('currententrychange', onEntryChange)
  win.addEventListener('popstate', onPopState, { capture: true })
  return () => {
    nav.removeEventListener('navigate', onNavigate)
    nav.removeEventListener('currententrychange', onEntryChange)
    win.removeEventListener('popstate', onPopState, { capture: true })
  }
}
