-- app_runtime needs no new grant: its table-level SELECT and INSERT on
-- audit_events already cover the new column.
ALTER TABLE audit_events
  ADD COLUMN deck_id text REFERENCES decks(id),
  DROP CONSTRAINT audit_events_check,
  ADD CONSTRAINT audit_events_check CHECK (num_nonnulls(student_id, school_id, subject_user_id, invite_id, deck_id) >= 1);
