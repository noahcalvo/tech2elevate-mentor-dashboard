CREATE TABLE schools (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  current_lesson_id text NOT NULL DEFAULT 'week-1',
  current_lesson_updated_by_id text,
  current_lesson_updated_by_name text,
  current_lesson_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX schools_name_lower_idx ON schools (lower(name));

CREATE TABLE students (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  mentor_name text NOT NULL CHECK (length(trim(mentor_name)) > 0),
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  school_id text NOT NULL REFERENCES schools(id)
);
CREATE TABLE lesson_reviews (
  student_id text NOT NULL REFERENCES students(id),
  lesson_id text NOT NULL,
  deliverables jsonb NOT NULL CHECK (jsonb_typeof(deliverables) = 'object'),
  understanding text NOT NULL CHECK (understanding IN ('not_yet_assessed', 'needs_support', 'developing', 'confident')),
  PRIMARY KEY (student_id, lesson_id)
);
CREATE TABLE decks (
  id text PRIMARY KEY,
  lesson_id text NOT NULL,
  instructor_name text NOT NULL CHECK (length(trim(instructor_name)) BETWEEN 1 AND 120),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  object_key text NOT NULL UNIQUE,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  uploaded_by_id text NOT NULL,
  uploaded_by_name text NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  removed_by_id text,
  removed_by_name text
);
CREATE INDEX decks_lesson_uploaded_idx ON decks (lesson_id, uploaded_at DESC);

CREATE TABLE users (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  github_id bigint NOT NULL UNIQUE CHECK (github_id > 0),
  github_login text NOT NULL,
  display_name text,
  last_sign_in_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE school_memberships (
  user_id text NOT NULL REFERENCES users(id),
  school_id text NOT NULL REFERENCES schools(id),
  role text NOT NULL CHECK (role IN ('admin', 'mentor')),
  added_by_id text NOT NULL,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, school_id)
);
CREATE INDEX school_memberships_school_role_idx ON school_memberships (school_id, role);

CREATE TABLE audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id text NOT NULL CHECK (length(trim(actor_id)) > 0),
  actor_name text NOT NULL CHECK (length(trim(actor_name)) > 0),
  student_id text REFERENCES students(id),
  school_id text REFERENCES schools(id),
  subject_user_id text REFERENCES users(id),
  action text NOT NULL,
  before_value jsonb,
  after_value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(student_id, school_id, subject_user_id) >= 1)
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON students, lesson_reviews TO app_runtime;
    GRANT SELECT, INSERT ON schools TO app_runtime;
    GRANT UPDATE (current_lesson_id, current_lesson_updated_by_id, current_lesson_updated_by_name, current_lesson_updated_at) ON schools TO app_runtime;
    GRANT SELECT, INSERT ON decks TO app_runtime;
    GRANT UPDATE (removed_at, removed_by_id, removed_by_name) ON decks TO app_runtime;
    GRANT SELECT, INSERT ON users TO app_runtime;
    GRANT UPDATE (github_login, display_name, last_sign_in_at, updated_at) ON users TO app_runtime;
    GRANT SELECT, INSERT, DELETE ON school_memberships TO app_runtime;
    GRANT UPDATE (role) ON school_memberships TO app_runtime;
    GRANT SELECT, INSERT ON audit_events TO app_runtime;
  END IF;
END $$;
