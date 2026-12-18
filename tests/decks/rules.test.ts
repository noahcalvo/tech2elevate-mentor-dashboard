import {
  deckLabel,
  deckNameFromFile,
  isPdfSignature,
  isWidescreen,
} from '../../src/features/decks/rules'

const bytes = (text: string) => new TextEncoder().encode(text)

it('accepts 16:9 pages within 2% and rejects others', () => {
  expect(isWidescreen(1920, 1080)).toBe(true)
  expect(isWidescreen(1000, 570)).toBe(true)
  expect(isWidescreen(1024, 768)).toBe(false)
  expect(isWidescreen(1000, 540)).toBe(false)
})

it('names a deck after its file without the last extension', () => {
  expect(deckNameFromFile('Week 3 v2.final.pdf')).toBe('Week 3 v2.final')
})

it('recognizes the PDF signature', () => {
  expect(isPdfSignature(bytes('%PDF-1.7 rest'))).toBe(true)
  expect(isPdfSignature(bytes('PK\u0003\u0004'))).toBe(false)
})

it('trims labels and rejects empty, long or non-string values', () => {
  expect(deckLabel('  Sam P. ')).toBe('Sam P.')
  expect(deckLabel('')).toBeNull()
  expect(deckLabel('a'.repeat(121))).toBeNull()
  expect(deckLabel('a'.repeat(120))).toBe('a'.repeat(120))
  expect(deckLabel(5)).toBeNull()
})
