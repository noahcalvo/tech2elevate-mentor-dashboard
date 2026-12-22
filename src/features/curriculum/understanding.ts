export type UnderstandingState =
  'not_yet_assessed' | 'needs_support' | 'developing' | 'confident'

/** Shown when nothing is recorded. It is an empty state, not a choice. */
export const notYetAssessedLabel = 'Not yet assessed'

export const understandingOptions: readonly {
  value: Exclude<UnderstandingState, 'not_yet_assessed'>
  label: string
  meaning: string
}[] = [
  {
    value: 'needs_support',
    label: 'Needs support',
    meaning: 'Cannot yet explain without guidance.',
  },
  {
    value: 'developing',
    label: 'Developing',
    meaning: 'Explains parts with prompts.',
  },
  {
    value: 'confident',
    label: 'Confident',
    meaning: 'Can explain or apply independently.',
  },
]

export function understandingLabel(value: UnderstandingState | null) {
  return (
    understandingOptions.find((option) => option.value === value)?.label ??
    notYetAssessedLabel
  )
}
