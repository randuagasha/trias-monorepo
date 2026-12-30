-- Run once on existing deployments before deploying the new API.
BEGIN;
CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  webhook_hash text CONSTRAINT projects_webhook_hash_unique UNIQUE
);
INSERT INTO projects (id, name) VALUES ('00000000-0000-4000-8000-000000000001', 'TRIASE');
CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL CONSTRAINT invitations_project_id_projects_id_fk REFERENCES projects(id),
  email text NOT NULL,
  token_hash text NOT NULL CONSTRAINT invitations_token_hash_unique UNIQUE,
  expires_at timestamptz NOT NULL,
  CONSTRAINT invitations_project_id_email_unique UNIQUE(project_id, email)
);
ALTER TABLE users ADD COLUMN project_id uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL
  CONSTRAINT users_project_id_projects_id_fk REFERENCES projects(id);
ALTER TABLE services ADD COLUMN project_id uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL
  CONSTRAINT services_project_id_projects_id_fk REFERENCES projects(id);
ALTER TABLE incidents ADD COLUMN project_id uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL
  CONSTRAINT incidents_project_id_projects_id_fk REFERENCES projects(id);
ALTER TABLE status_updates ADD COLUMN project_id uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL
  CONSTRAINT status_updates_project_id_projects_id_fk REFERENCES projects(id);
ALTER TABLE audit_logs ADD COLUMN project_id uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL
  CONSTRAINT audit_logs_project_id_projects_id_fk REFERENCES projects(id);
ALTER TABLE runbooks ADD COLUMN project_id uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL
  CONSTRAINT runbooks_project_id_projects_id_fk REFERENCES projects(id);
ALTER TABLE services ADD CONSTRAINT services_project_id_slug_unique UNIQUE(project_id, slug);
ALTER TABLE services DROP CONSTRAINT services_slug_unique;
COMMIT;
