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
