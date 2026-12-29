import type { DeliverableState } from '@/features/curriculum/progress'
import type { UnderstandingState } from '@/features/curriculum/understanding'

export type Student = {
  id: string
  name: string
  mentorName: string
  schoolId: string
}
export type Review = {
  lessonId: string
  deliverables: Record<string, DeliverableState>
  understanding: UnderstandingState
  nextStep: string | null
}
export type Audit = {
  actorName: string
  action: string
  createdAt: string
  before: unknown
  after: unknown
}
export type Detail = { student: Student; reviews: Review[]; audit: Audit[] }
export type ReviewView = 'review' | 'progress' | 'record'
export type PanelProps = {
  detail: Detail
  lessonId: string
  refresh: () => Promise<Detail>
}

export const nextStepLimit = 280

// The browser and the server both store a Next step as one trimmed line, so a
// saved value always matches what the form shows after saving.
export function normalizeNextStep(value: string): string | null {
  return value.replace(/\s*[\r\n\u2028\u2029]+\s*/g, ' ').trim() || null
}
