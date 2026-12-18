import { render, screen } from '@testing-library/react'

import '@testing-library/jest-dom'
import Layout from '../(workspace)/layout'
import { mockViewer, testViewer } from '../../../tests/helpers/viewer'

jest.mock('@/server/auth', () =>
  jest.requireActual('../../../tests/helpers/viewer').viewerMock(),
)
jest.mock('@/app/sign-in/actions', () => ({ signOutAction: jest.fn() }))

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(() => '/'),
  useSearchParams: () => new URLSearchParams(),
  useRouter: jest.fn(() => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  })),
}))

describe('<Layout>{...}</Layout>', () => {
  it('renders the workspace without the old footer', async () => {
    mockViewer(testViewer())
    render(
      await Layout({
        children: <>hello world</>,
      }),
    )

    expect(screen.getByText('hello world')).toBeInTheDocument()
    expect(screen.queryByText(/Made with/)).not.toBeInTheDocument()
  })

  it('renders no access instead of protected content when the viewer has lost access', async () => {
    mockViewer(null)
    render(await Layout({ children: <p>Protected content</p> }))

    expect(
      screen.getByRole('heading', { name: /don't have access/ }),
    ).toBeVisible()
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
  })
})
