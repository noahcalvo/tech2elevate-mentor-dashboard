import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { signIn } from '@/auth'
import { NoAccess } from '@/components/NoAccess'
import SignInPage from '../sign-in/page'

jest.mock('@/auth', () => ({ signIn: jest.fn() }))

it.each([
  ['configuration', 'Configuration'],
  ['OAuth sign-in', 'OAuthSignin'],
  ['unknown', 'UnknownError'],
])('shows the generic message for %s errors', async (_label, error) => {
  render(await SignInPage({ searchParams: Promise.resolve({ error }) }))

  expect(
    screen.getByText('An error occurred during authentication.'),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('heading', { name: 'Sign in to tech2elevate' }),
  ).toBeInTheDocument()
})

it('explains how to request access after an invitation refusal', async () => {
  render(
    await SignInPage({
      searchParams: Promise.resolve({ error: 'AccessDenied' }),
    }),
  )
  expect(screen.getByRole('alert')).toHaveTextContent(
    "Your GitHub account doesn't have access yet. Ask a school admin for an invite link.",
  )
})

it('tells signed-in users without access to ask for an invite link', () => {
  render(<NoAccess />)

  expect(
    screen.getByText('Ask a school admin for an invite link.'),
  ).toBeVisible()
})

it('offers GitHub sign-in to a signed-out visitor', async () => {
  render(await SignInPage({ searchParams: Promise.resolve({}) }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Sign in with GitHub' }))
  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith('github', { redirectTo: '/' }),
  )
})
