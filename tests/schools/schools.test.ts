/** @jest-environment node */
import { isSchoolIdFormat } from '../../src/server/http'

jest.mock('../../src/auth', () => ({ auth: jest.fn() }))

it('accepts school IDs by format, not by whether the school is known', () => {
  for (const id of [
    'school-maple',
    'nowhere',
    'Future_School-42',
    'a'.repeat(64),
  ]) {
    expect(isSchoolIdFormat(id)).toBe(true)
  }
  for (const value of [
    'all',
    'bad id!',
    'school\n',
    'a'.repeat(65),
    '',
    undefined,
    null,
    7,
  ]) {
    expect(isSchoolIdFormat(value)).toBe(false)
  }
})
