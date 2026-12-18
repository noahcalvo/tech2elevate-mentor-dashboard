export const MAX_DECK_BYTES = 52428800
export const MAX_DECK_LABEL_LENGTH = 120
export const WIDESCREEN_TOLERANCE = 0.02

const WIDESCREEN_RATIO = 16 / 9
const PDF_SIGNATURE = '%PDF-'

export function isWidescreen(width: number, height: number) {
  return (
    Math.abs(width / height - WIDESCREEN_RATIO) / WIDESCREEN_RATIO <=
    WIDESCREEN_TOLERANCE
  )
}

export function deckNameFromFile(fileName: string) {
  const dot = fileName.lastIndexOf('.')
  const base = dot > 0 ? fileName.slice(0, dot) : fileName
  return base.trim().slice(0, MAX_DECK_LABEL_LENGTH)
}

export function isPdfSignature(bytes: Uint8Array) {
  return (
    bytes.length >= PDF_SIGNATURE.length &&
    [...PDF_SIGNATURE].every(
      (char, index) => bytes[index] === char.charCodeAt(0),
    )
  )
}

export function deckLabel(value: unknown) {
  if (typeof value !== 'string') return null
  const label = value.trim()
  return label.length >= 1 && label.length <= MAX_DECK_LABEL_LENGTH
    ? label
    : null
}
