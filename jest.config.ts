// Next.js Jest configuration docs:
// https://nextjs.org/docs/app/building-your-application/testing/jest

import nextJest from 'next/jest.js'

import type { Config } from 'jest'

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files
  // in your test environment
  dir: './',
})

const config: Config = {
  coverageProvider: 'v8',
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/src/setupTests.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  modulePathIgnorePatterns: ['<rootDir>/.agent-tmp/', '<rootDir>/.next/'],
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/.agent-tmp/',
    '<rootDir>/tests/migrations/',
    '<rootDir>/tests/e2e/',
    '\\.integration\\.test\\.ts$',
    '\\.pglite\\.test\\.ts$',
  ],
}

// createJestConfig is exported this way to ensure that next/jest can load the
// Next.js config which is async
export default createJestConfig(config)
