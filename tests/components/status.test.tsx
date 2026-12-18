import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { WorkStatus } from '../../src/components/status/WorkStatus'
import { UnderstandingStatus } from '../../src/components/status/UnderstandingStatus'
import { understandingOption } from '../../src/features/curriculum/understanding'

it('labels work status with text and a shape', () => {
  render(<WorkStatus status="not_yet_complete" />)
  expect(screen.getByText('Not yet complete')).toBeInTheDocument()
  expect(screen.getByRole('presentation', { hidden: true })).toHaveAttribute(
    'aria-hidden',
    'true',
  )
})

it('shows Not reviewed when there is no review', () => {
  render(<UnderstandingStatus value={null} />)
  expect(screen.getByText('Not reviewed')).toBeInTheDocument()
})

it.each([
  ['not_yet_assessed', 'Not yet assessed', 'Not observed yet.'],
  ['needs_support', 'Needs support', 'Cannot yet explain without guidance.'],
  ['developing', 'Developing', 'Explains parts with prompts.'],
  ['confident', 'Confident', 'Can explain or apply independently.'],
] as const)('labels each understanding level: %s', (value, label, meaning) => {
  render(<UnderstandingStatus value={value} />)
  expect(screen.getByText(label)).toBeInTheDocument()
  expect(understandingOption(value).meaning).toBe(meaning)
})
