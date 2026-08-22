BEGIN;

ALTER TABLE profiles ADD COLUMN self_description text;

CREATE TABLE language_proficiencies (
  language_proficiency_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  language_name text NOT NULL,
  overall_level text,
  listening_speaking_level text,
  reading_writing_level text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX language_proficiencies_user_idx ON language_proficiencies(user_id, archived_at);

CREATE TABLE awards (
  award_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  title text NOT NULL,
  issuer text,
  awarded_on date,
  description text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX awards_user_idx ON awards(user_id, archived_at);

COMMIT;
