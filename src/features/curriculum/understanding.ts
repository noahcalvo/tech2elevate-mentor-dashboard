import type { StatusTone } from '@/components/StatusLabel'

export type UnderstandingState =
  'not_yet_assessed' | 'needs_support' | 'developing' | 'confident'

export const understandingOptions: readonly {
  value: UnderstandingState
  label: string
  tone: StatusTone
  meaning: string
}[] = [
  {
    value: 'not_yet_assessed',
    label: 'Not yet assessed',
    tone: 'neutral',
    meaning: 'Not observed yet.',
  },
  {
    value: 'needs_support',
    label: 'Needs support',
    tone: 'attention',
    meaning: 'Cannot yet explain without guidance.',
  },
  {
    value: 'developing',
    label: 'Developing',
    tone: 'info',
    meaning: 'Explains parts with prompts.',
  },
  {
    value: 'confident',
    label: 'Confident',
    tone: 'positive',
    meaning: 'Can explain or apply independently.',
  },
]

export function understandingOption(value: UnderstandingState) {
  return (
    understandingOptions.find((option) => option.value === value) ??
    understandingOptions[0]
  )
}
