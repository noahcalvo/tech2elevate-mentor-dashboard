import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { WorkStatus } from '../../src/components/status/WorkStatus'
import { UnderstandingStatus } from '../../src/components/status/UnderstandingStatus'
import { understandingOptions } from '../../src/features/curriculum/understanding'

it('labels work status with text and a shape', () => {
  render(<WorkStatus status="not_yet_complete" />)
  expect(screen.getByText('Not yet complete')).toBeInTheDocument()
  expect(screen.getByRole('presentation', { hidden: true })).toHaveAttribute(
    'aria-hidden',
    'true',
  )
})

it.each([null, 'not_yet_assessed'] as const)(
  'shows Not yet assessed when nothing is recorded: %s',
  (value) => {
    render(<UnderstandingStatus value={value} />)
    expect(screen.getByText('Not yet assessed')).toBeInTheDocument()
  },
)

it('gives every understanding label the same neutral style', () => {
  const classes = (
    [null, 'needs_support', 'developing', 'confident'] as const
  ).map((value) => {
    const { container, unmount } = render(<UnderstandingStatus value={value} />)
    const className = container.firstElementChild!.className
    unmount()
    return className
  })
  expect(new Set(classes).size).toBe(1)
})

it.each([
  ['needs_support', 'Needs support', 'Cannot yet explain without guidance.'],
  ['developing', 'Developing', 'Explains parts with prompts.'],
  ['confident', 'Confident', 'Can explain or apply independently.'],
] as const)('labels each understanding level: %s', (value, label, meaning) => {
  render(<UnderstandingStatus value={value} />)
  expect(screen.getByText(label)).toBeInTheDocument()
  expect(understandingOptions).toContainEqual({ value, label, meaning })
})
