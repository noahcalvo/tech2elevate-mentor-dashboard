CREATE TABLE invites (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  school_id text NOT NULL REFERENCES schools(id),
  role text NOT NULL CHECK (role IN ('admin', 'mentor')),
  token_hash bytea NOT NULL UNIQUE,
  created_by_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  accepted_by_user_id text REFERENCES users(id),
  cancelled_at timestamptz,
  cancelled_by_id text,
  CHECK (num_nonnulls(accepted_at, cancelled_at) <= 1)
);
CREATE INDEX invites_pending_school_idx ON invites (school_id)
  WHERE accepted_at IS NULL AND cancelled_at IS NULL;

ALTER TABLE audit_events
  ADD COLUMN invite_id text REFERENCES invites(id),
  DROP CONSTRAINT audit_events_check,
  ADD CONSTRAINT audit_events_check CHECK (num_nonnulls(student_id, school_id, subject_user_id, invite_id) >= 1);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
    GRANT SELECT, INSERT ON invites TO app_runtime;
    GRANT UPDATE (accepted_at, accepted_by_user_id, cancelled_at, cancelled_by_id) ON invites TO app_runtime;
  END IF;
END $$;
