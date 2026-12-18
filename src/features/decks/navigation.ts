const NEXT_KEYS = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter']
const PREVIOUS_KEYS = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace']

/** The slide (1-based) a key press leads to, or null if the key does not navigate. */
export function slideAfterKey(
  current: number,
  key: string,
  total: number,
): number | null {
  const clamp = (slide: number) => Math.min(Math.max(slide, 1), total)
  if (NEXT_KEYS.includes(key)) return clamp(current + 1)
  if (PREVIOUS_KEYS.includes(key)) return clamp(current - 1)
  if (key === 'Home') return 1
  if (key === 'End') return total
  return null
}
