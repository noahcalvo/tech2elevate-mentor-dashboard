-- A short, optional Next step on each lesson review. Nullable with no default,
-- so the version still running keeps working: its upsert sets only
-- deliverables and understanding and leaves next_step alone.
-- app_runtime needs no new grant: its table-level SELECT, INSERT and UPDATE on
-- lesson_reviews already cover the new column.
ALTER TABLE lesson_reviews
  ADD COLUMN next_step text
    CHECK (next_step IS NULL OR (char_length(next_step) <= 280 AND next_step ~ '\S'));
