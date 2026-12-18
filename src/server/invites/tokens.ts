import { createHash, randomBytes } from 'node:crypto'

function digest(token: string): Buffer {
  return createHash('sha256').update(token).digest()
}

export function createInviteToken(): { token: string; hash: Buffer } {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: digest(token) }
}

export function isInviteToken(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)
}

export function hashInviteToken(token: string): Buffer | null {
  return isInviteToken(token) ? digest(token) : null
}
