BEGIN;

CREATE TABLE resume_imports (
  resume_import_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  resume_id uuid NOT NULL REFERENCES resumes(resume_id),
  resume_revision_id uuid NOT NULL REFERENCES resume_revisions(resume_revision_id),
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type = 'application/pdf'),
  file_size integer NOT NULL CHECK (file_size > 0),
  content_hash text NOT NULL,
  original_pdf bytea NOT NULL,
  extracted_text text NOT NULL,
  parser_version text NOT NULL,
  parse_warnings text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX resume_imports_user_idx ON resume_imports(user_id, created_at DESC);

COMMIT;
