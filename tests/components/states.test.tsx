import { fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import {
  EmptyState,
  InlineError,
  LoadingState,
} from '../../src/components/states'

it('shows a retry button only when a retry handler is given', () => {
  const retry = jest.fn()
  const { rerender } = render(<InlineError message="Failed" />)
  expect(screen.getByRole('alert')).toHaveTextContent('Failed')
  expect(
    screen.queryByRole('button', { name: 'Try again' }),
  ).not.toBeInTheDocument()
  rerender(<InlineError message="Failed" onRetry={retry} />)
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(retry).toHaveBeenCalledTimes(1)
})

it('announces the loading label to screen readers', () => {
  render(<LoadingState label="Loading students" rows={2} />)
  expect(screen.getByRole('status')).toHaveTextContent('Loading students')
})

it('shows empty content and optional action', () => {
  render(<EmptyState action={<button>Add</button>}>No students</EmptyState>)
  expect(screen.getByText('No students')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
})
