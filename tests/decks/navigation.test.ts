import { slideAfterKey } from '../../src/features/decks/navigation'

describe('slideAfterKey', () => {
  it.each([
    [1, 'ArrowRight', 3, 2],
    [3, ' ', 3, 3],
    [2, 'PageUp', 3, 1],
    [1, 'ArrowLeft', 3, 1],
    [2, 'End', 5, 5],
    [4, 'Home', 5, 1],
  ])(
    'from slide %i, %j on %i slides goes to %i',
    (current, key, total, expected) => {
      expect(slideAfterKey(current, key, total)).toBe(expected)
    },
  )

  it('ignores keys that do not navigate', () => {
    expect(slideAfterKey(2, 'a', 3)).toBeNull()
  })
})
