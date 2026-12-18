import { render, screen } from '@testing-library/react'

import '@testing-library/jest-dom'
import NotFoundPage from '@/app/not-found'

it('offers a way back to this week', () => {
  render(<NotFoundPage />)
  expect(
    screen.getByRole('heading', {
      level: 1,
      name: "We couldn't find that page",
    }),
  ).toBeInTheDocument()
  expect(
    screen.getByText(
      'The link may be out of date, or the page may have moved.',
    ),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('link', { name: 'Return to this week' }),
  ).toHaveAttribute('href', '/')
})
