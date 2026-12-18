import { parseProgramOwnerIds } from '@/server/programOwners'

it('parses a comma list with spaces', () => {
  expect(parseProgramOwnerIds(' 1, 22 ')).toEqual(new Set([1, 22]))
})

it('treats empty as no owners', () => {
  for (const value of [undefined, '', '  ']) {
    expect(parseProgramOwnerIds(value)).toEqual(new Set())
  }
})

it('rejects non-numeric, zero, negative and fractional ids', () => {
  for (const value of ['abc', '0', '-1', '1.5', '9007199254740992', '1,,2']) {
    expect(() => parseProgramOwnerIds(value)).toThrow(
      'PROGRAM_OWNER_GITHUB_IDS is invalid',
    )
  }
})
