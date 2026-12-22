import { StatusLabel } from '@/components/StatusLabel'
import { understandingLabel } from '@/features/curriculum/understanding'
import type { UnderstandingState } from '@/features/curriculum/understanding'

export function UnderstandingStatus({
  value,
}: {
  value: UnderstandingState | null
}) {
  return <StatusLabel tone="neutral">{understandingLabel(value)}</StatusLabel>
}
