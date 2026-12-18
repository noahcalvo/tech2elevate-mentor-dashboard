import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:3100'

// Run `pnpm build` before `pnpm e2e` or `pnpm e2e:screens`.
// CI: E2E_DATABASE_URL must point to a disposable PostgreSQL database; setup
// creates a per-run schema. Local: omit it to use fresh in-memory PGlite.
export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  use: { baseURL, trace: 'retain-on-failure' },
  // Keep the two specs serial against the single-connection local database.
  workers: 1,
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
      // Project web servers start after globalSetup exports the run's env.
      webServer: {
        // Use the package bin to avoid pnpm starting a detached child process.
        command: 'node_modules/.bin/next start --hostname 127.0.0.1 --port 3100',
        url: `${baseURL}/sign-in`,
        reuseExistingServer: false,
      },
    },
  ],
})
