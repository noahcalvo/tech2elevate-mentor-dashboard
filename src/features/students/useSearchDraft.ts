import { useEffect, useState } from 'react'

export function useSearchDraft(query: string) {
  const [state, setState] = useState({
    value: query,
    urlQ: query,
    pending: [] as string[],
  })
  if (state.urlQ !== query) {
    const index = state.pending.indexOf(query)
    setState({
      value: index === -1 ? query : state.value,
      urlQ: query,
      pending: index === -1 ? [] : state.pending.slice(index + 1),
    })
  }
  useEffect(() => {
    function onHistoryNavigation() {
      setState((current) => ({ ...current, pending: [] }))
    }
    window.addEventListener('popstate', onHistoryNavigation)
    return () => window.removeEventListener('popstate', onHistoryNavigation)
  }, [])
  return [state, setState] as const
}
