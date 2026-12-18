import { render, screen } from '@testing-library/react'

import '@testing-library/jest-dom'
import { AppFrame, isStageRoute } from '@/components/layout/AppFrame'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ViewerProvider } from '@/components/ViewerProvider'
import { testClientViewer } from '../helpers/viewer'

let mockPathname = '/'

jest.mock('@/app/sign-in/actions', () => ({ signOutAction: jest.fn() }))

jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}))

it('renders the workspace shell around normal pages', () => {
  mockPathname = '/curriculum'
  render(
    <ViewerProvider viewer={testClientViewer()}>
      <UnsavedChangesProvider>
        <AppFrame>
          <p>page body</p>
        </AppFrame>
      </UnsavedChangesProvider>
    </ViewerProvider>,
  )
  expect(
    screen.getByRole('navigation', { name: 'Primary Navigation' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('main')).toHaveTextContent('page body')
})

it('renders the stage without the shell', () => {
  mockPathname = '/present/deck-1'
  render(
    <AppFrame>
      <p>slides</p>
    </AppFrame>,
  )
  expect(
    screen.queryByRole('navigation', { name: 'Primary Navigation' }),
  ).not.toBeInTheDocument()
  expect(screen.queryByTestId('footer')).not.toBeInTheDocument()
  expect(screen.getByText('slides')).toBeInTheDocument()
})

it('treats only deck URLs as the stage', () => {
  expect(isStageRoute('/present')).toBe(false)
  expect(isStageRoute('/present/abc')).toBe(true)
  expect(isStageRoute('/present/abc/')).toBe(true)
  expect(isStageRoute('/present/abc/slides')).toBe(false)
  expect(isStageRoute('/presenter/abc')).toBe(false)
})
