BEGIN;

ALTER TABLE async_jobs
  ADD COLUMN attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  ADD COLUMN max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  ADD COLUMN next_attempt_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN locked_at timestamptz,
  ADD COLUMN locked_by text,
  ADD COLUMN dead_lettered_at timestamptz;

CREATE INDEX async_jobs_claim_idx
  ON async_jobs(status, next_attempt_at, created_at)
  WHERE status IN ('QUEUED','RUNNING') AND dead_lettered_at IS NULL;

COMMIT;
