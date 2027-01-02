BEGIN;

ALTER TABLE services ADD COLUMN IF NOT EXISTS archived_at timestamptz;

CREATE TABLE IF NOT EXISTS rate_limit_hits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket text NOT NULL,
  hit_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rate_hits_bucket_time ON rate_limit_hits (bucket, hit_at);
CREATE INDEX IF NOT EXISTS rate_hits_time ON rate_limit_hits (hit_at);

COMMIT;
