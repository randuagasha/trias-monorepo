-- Additive upgrade for deployments that already have projects.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE IF NOT EXISTS password_resets (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  requested_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_project_action_time ON audit_logs(project_id, action, created_at);
CREATE INDEX IF NOT EXISTS audit_project_actor_time ON audit_logs(project_id, actor_role, created_at);
COMMIT;
