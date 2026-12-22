import type { Actor } from './actor'
import type { Queryable } from './database'

export async function recordAudit(
  q: Queryable,
  actor: Actor,
  subject: {
    studentId?: string
    schoolId?: string
    subjectUserId?: string
    inviteId?: string
    deckId?: string
  },
  action: string,
  before: unknown,
  after: unknown,
): Promise<void> {
  await q.query(
    `INSERT INTO audit_events
       (actor_id, actor_name, student_id, school_id, subject_user_id, invite_id, deck_id, action, before_value, after_value)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)`,
    [
      actor.id,
      actor.name,
      subject.studentId ?? null,
      subject.schoolId ?? null,
      subject.subjectUserId ?? null,
      subject.inviteId ?? null,
      subject.deckId ?? null,
      action,
      before == null ? null : JSON.stringify(before),
      JSON.stringify(after),
    ],
  )
}
