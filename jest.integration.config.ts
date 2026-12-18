import nextJest from 'next/jest.js'

import type { Config } from 'jest'

if (!process.env.TEST_DATABASE_URL?.trim()) {
  throw new Error(
    'TEST_DATABASE_URL is required for PostgreSQL integration tests',
  )
}

const createJestConfig = nextJest({ dir: './' })

const config: Config = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/src/setupTests.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  modulePathIgnorePatterns: ['<rootDir>/.agent-tmp/', '<rootDir>/.next/'],
  testMatch: ['<rootDir>/tests/storage/**/*.integration.test.ts'],
}

export default createJestConfig(config)
