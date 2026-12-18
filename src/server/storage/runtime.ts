import { createDeckStore } from './decks'
import { createInviteStore } from './invites'
import { createMembershipStore } from './memberships'
import { createPostgresDatabase } from './postgres'
import { createSchoolStore } from './schools'
import { createStudentStore } from './students'
import { createUserStore } from './users'

import type { Database } from './database'

let database: Database | undefined
let studentStore: ReturnType<typeof createStudentStore> | undefined
let deckStore: ReturnType<typeof createDeckStore> | undefined
let schoolStore: ReturnType<typeof createSchoolStore> | undefined
let userStore: ReturnType<typeof createUserStore> | undefined
let membershipStore: ReturnType<typeof createMembershipStore> | undefined
let inviteStore: ReturnType<typeof createInviteStore> | undefined

export function getDatabase() {
  if (!database) {
    const url = process.env.DATABASE_URL
    if (!url?.trim()) throw new Error('DATABASE_URL is required')
    if (process.env.NODE_ENV === 'production') {
      let parsed: URL
      try {
        parsed = new URL(url)
      } catch {
        throw new Error('DATABASE_URL must use verified TLS')
      }
      const modes = parsed.searchParams.getAll('sslmode')
      const verifiedTls = modes.length === 1 && modes[0] === 'verify-full'
      const loopbackWithoutTls =
        ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) &&
        // Only exempt URLs without a separate connection target parameter.
        !parsed.searchParams.has('host') &&
        !parsed.searchParams.has('hostaddr') &&
        (modes.length === 0 || (modes.length === 1 && modes[0] === 'disable'))
      if (
        !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
        (!verifiedTls && !loopbackWithoutTls)
      ) {
        throw new Error('DATABASE_URL must use verified TLS')
      }
    }
    database = createPostgresDatabase(url)
  }
  return database
}

export function getStudentStore() {
  studentStore ??= createStudentStore(getDatabase())
  return studentStore
}

export function getSchoolStore() {
  schoolStore ??= createSchoolStore(getDatabase())
  return schoolStore
}

export function getDeckStore() {
  deckStore ??= createDeckStore(getDatabase())
  return deckStore
}

export function getUserStore() {
  userStore ??= createUserStore(getDatabase())
  return userStore
}

export function getMembershipStore() {
  membershipStore ??= createMembershipStore(getDatabase())
  return membershipStore
}

export function getInviteStore() {
  inviteStore ??= createInviteStore(getDatabase())
  return inviteStore
}
