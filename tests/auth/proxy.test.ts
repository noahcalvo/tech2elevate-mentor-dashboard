/** @jest-environment node */
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'

import { config } from '../../src/proxy'

jest.mock('../../src/auth', () => ({ auth: jest.fn() }))

it('protects the home page while leaving the sign-in flow reachable', () => {
  expect(unstable_doesMiddlewareMatch({ config, url: '/' })).toBe(true)
  expect(unstable_doesMiddlewareMatch({ config, url: '/sign-in' })).toBe(false)
  expect(
    unstable_doesMiddlewareMatch({ config, url: '/api/auth/signin' }),
  ).toBe(false)
})

it('leaves invite pages and the session-checking acceptance handler reachable', () => {
  for (const url of [
    '/invite/sample-token',
    '/invite/accept',
    '/invite/invalid',
  ]) {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false)
  }
})

it('keeps the invite root and nested invite paths protected', () => {
  for (const url of ['/invite', '/invite/a/b', '/invite/accept/nested']) {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true)
  }
})
