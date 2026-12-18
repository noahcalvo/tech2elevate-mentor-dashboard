import { StatusLabel } from '@/components/StatusLabel'
import { understandingOption } from '@/features/curriculum/understanding'
import type { UnderstandingState } from '@/features/curriculum/understanding'

export function UnderstandingStatus({
  value,
}: {
  value: UnderstandingState | null
}) {
  if (value === null) return <StatusLabel>Not reviewed</StatusLabel>
  const option = understandingOption(value)
  return <StatusLabel tone="neutral">{option.label}</StatusLabel>
}
