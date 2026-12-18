import { fireEvent, render, screen } from '@testing-library/react'

import '@testing-library/jest-dom'
import ErrorFallback from '../ErrorFallback'

const error = Object.assign(new Error('Synthetic error'), {
  digest: 'synthetic-digest',
  stack: 'synthetic stack trace',
})

describe('<ErrorFallback/>', () => {
  afterEach(() => jest.restoreAllMocks())

  it('explains the error and offers Try again and a way back', () => {
    const reset = jest.fn()
    render(<ErrorFallback error={error} reset={reset} />)

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Something went wrong on this page',
      }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reset).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole('link', { name: 'Return to this week' }),
    ).toHaveAttribute('href', '/')
    expect(screen.queryByText(/synthetic stack trace/)).not.toBeInTheDocument()
    expect(screen.queryByText(/synthetic-digest/)).not.toBeInTheDocument()
  })

  it('shows diagnostic details in development', () => {
    jest.replaceProperty(process.env, 'NODE_ENV', 'development')
    render(<ErrorFallback error={error} reset={jest.fn()} />)
    expect(screen.getByText(/synthetic stack trace/)).toBeInTheDocument()
    expect(screen.getByText(/synthetic-digest/)).toBeInTheDocument()
  })
})
