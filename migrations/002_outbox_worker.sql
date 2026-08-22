BEGIN;

ALTER TABLE outbox_events
  ADD COLUMN locked_at timestamptz,
  ADD COLUMN locked_by text,
  ADD COLUMN next_attempt_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN dead_lettered_at timestamptz;

DROP INDEX outbox_pending_idx;
CREATE INDEX outbox_pending_idx
  ON outbox_events(event_type, next_attempt_at, created_at)
  WHERE processed_at IS NULL AND dead_lettered_at IS NULL;

COMMIT;
