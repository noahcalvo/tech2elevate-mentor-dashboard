import { test as base } from '@playwright/test'

import { accounts } from './seed-data'
import { mintSessionCookie } from './session'

export { expect } from '@playwright/test'

export const test = base.extend<{
  signInAs(role: keyof typeof accounts): Promise<void>
}>({
  signInAs: async ({ context }, provide) => {
    await provide(async (role) => {
      await context.addCookies([await mintSessionCookie(accounts[role])])
    })
  },
})
