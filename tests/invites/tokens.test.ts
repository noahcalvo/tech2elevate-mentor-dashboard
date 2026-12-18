/** @jest-environment node */
import { createHash } from 'node:crypto'
import { createInviteToken, hashInviteToken } from '@/server/invites/tokens'

it('creates 43-character base64url tokens with distinct values', () => {
  const { token, hash } = createInviteToken()
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  expect(createInviteToken().token).not.toBe(token)
  expect(hash).toEqual(createHash('sha256').update(token).digest())
})

it('hashes deterministically and rejects malformed tokens', () => {
  const token = 'a'.repeat(43)
  expect(hashInviteToken(token)).toEqual(
    createHash('sha256').update(token).digest(),
  )
  for (const malformed of [
    token.slice(1),
    `${token}=`,
    `${token}\n`,
    `/${token.slice(1)}`,
  ]) {
    expect(hashInviteToken(malformed)).toBeNull()
  }
})
