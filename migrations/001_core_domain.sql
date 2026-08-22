BEGIN;

CREATE TYPE experience_type AS ENUM ('WORK','INTERNSHIP','PROJECT','CAMPUS','RESEARCH','VOLUNTEER','COMPETITION');
CREATE TYPE fact_type AS ENUM ('RESPONSIBILITY','ACHIEVEMENT','ACTION','OWNERSHIP','SCOPE','COLLABORATION','PROBLEM','SOLUTION');
CREATE TYPE skill_category AS ENUM ('FUNCTIONAL','TECHNICAL','TOOL','INDUSTRY','SOFT_SKILL','LANGUAGE');
CREATE TYPE evidence_type AS ENUM ('FACT','METRIC','PROJECT','SKILL');
CREATE TYPE verification_state AS ENUM ('UNVERIFIED','VERIFIED','REJECTED');
CREATE TYPE date_precision AS ENUM ('DAY','MONTH','YEAR','UNKNOWN');
CREATE TYPE record_source_type AS ENUM ('USER','RESUME_IMPORT','DOCUMENT_IMPORT','APPLICATION_IMPORT','SYSTEM');
CREATE TYPE artifact_freshness AS ENUM ('CURRENT','STALE','OUTDATED');
CREATE TYPE job_analysis_status AS ENUM ('NOT_STARTED','QUEUED','RUNNING','READY','FAILED');
CREATE TYPE requirement_category AS ENUM ('RESPONSIBILITY','MUST_HAVE','NICE_TO_HAVE');
CREATE TYPE requirement_priority AS ENUM ('CRITICAL','IMPORTANT','SUPPORTING');
CREATE TYPE match_strength AS ENUM ('STRONG','PARTIAL','UNSUPPORTED');
CREATE TYPE resume_status AS ENUM ('DRAFT','READY','EXPORTING','ARCHIVED');
CREATE TYPE resume_section_type AS ENUM ('PROFILE','EDUCATION','EXPERIENCE','SKILLS','CUSTOM');
CREATE TYPE change_type AS ENUM ('KEEP','REMOVE','REORDER','REWRITE','ADD_VERSION');
CREATE TYPE change_review_level AS ENUM ('SAFE','REVIEW_REQUIRED','BLOCKED');
CREATE TYPE change_decision AS ENUM ('PENDING','ACCEPTED','REJECTED','CORRECTED','REMOVED');
CREATE TYPE validation_status AS ENUM ('PENDING','PASSED','PASSED_WITH_WARNINGS','FAILED');
CREATE TYPE validation_issue_severity AS ENUM ('INFO','WARNING','ERROR','BLOCKING');
CREATE TYPE actor_type AS ENUM ('USER','AI','SYSTEM');
CREATE TYPE application_status AS ENUM ('DRAFT','READY','SUBMITTED','ASSESSMENT','INTERVIEW','OFFER','REJECTED','WITHDRAWN');
CREATE TYPE application_field_type AS ENUM ('TEXT','TEXTAREA','EMAIL','PHONE','NUMBER','DATE','SELECT','MULTISELECT','RADIO','CHECKBOX','FILE','HIDDEN','UNKNOWN');
CREATE TYPE field_mapping_level AS ENUM ('DIRECT','FORMATTED','GENERATED','UNMAPPED');
CREATE TYPE field_review_state AS ENUM ('AUTO_FILLABLE','VERIFY_REQUIRED','USER_INPUT_REQUIRED','CONFIRMED');
CREATE TYPE async_job_type AS ENUM ('JD_ANALYSIS','EXPERIENCE_MATCH','RESUME_TAILORING','EVIDENCE_VALIDATION','RESUME_EXPORT','DYNAMIC_ANSWER');
CREATE TYPE async_job_status AS ENUM ('QUEUED','RUNNING','SUCCEEDED','FAILED','CANCELLED');

CREATE TABLE users (
  user_id uuid PRIMARY KEY,
  auth_subject text NOT NULL UNIQUE,
  primary_email text NOT NULL,
  locale text NOT NULL DEFAULT 'en',
  timezone text NOT NULL DEFAULT 'UTC',
  status text NOT NULL CHECK (status IN ('ACTIVE','DISABLED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_primary_email_lower_uq ON users (lower(primary_email));

CREATE TABLE profiles (
  user_id uuid PRIMARY KEY REFERENCES users(user_id),
  first_name text NOT NULL,
  last_name text NOT NULL,
  preferred_name text,
  phone text,
  email text,
  location_text text,
  gender text,
  date_of_birth date,
  work_status text,
  highest_degree text,
  current_company text,
  id_type text,
  id_number_ciphertext bytea,
  linkedin_url text,
  github_url text,
  portfolio_url text,
  personal_website text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE job_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(user_id),
  current_salary_amount numeric(18,2),
  current_salary_currency char(3),
  expected_salary_amount numeric(18,2),
  expected_salary_currency char(3),
  expected_locations text[] NOT NULL DEFAULT '{}',
  target_roles text[] NOT NULL DEFAULT '{}',
  target_industries text[] NOT NULL DEFAULT '{}',
  employment_types text[] NOT NULL DEFAULT '{}',
  available_date date,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((current_salary_amount IS NULL) = (current_salary_currency IS NULL)),
  CHECK ((expected_salary_amount IS NULL) = (expected_salary_currency IS NULL))
);

CREATE TABLE educations (
  education_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  school text NOT NULL,
  degree text NOT NULL,
  major text,
  location_text text,
  start_date date,
  start_precision date_precision NOT NULL DEFAULT 'MONTH',
  end_date date,
  end_precision date_precision NOT NULL DEFAULT 'MONTH',
  is_current boolean NOT NULL DEFAULT false,
  gpa_value numeric(6,3),
  gpa_scale numeric(6,3),
  ranking_text text,
  courses text[] NOT NULL DEFAULT '{}',
  honors text[] NOT NULL DEFAULT '{}',
  source_type record_source_type NOT NULL DEFAULT 'USER',
  verification_state verification_state NOT NULL DEFAULT 'UNVERIFIED',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
);

CREATE TABLE experiences (
  experience_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  experience_type experience_type NOT NULL,
  organization text,
  position text NOT NULL,
  location_text text,
  start_date date,
  start_precision date_precision NOT NULL DEFAULT 'MONTH',
  end_date date,
  end_precision date_precision NOT NULL DEFAULT 'MONTH',
  is_current boolean NOT NULL DEFAULT false,
  summary text,
  source_type record_source_type NOT NULL DEFAULT 'USER',
  verification_state verification_state NOT NULL DEFAULT 'UNVERIFIED',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (experience_type = 'PROJECT' OR nullif(btrim(organization), '') IS NOT NULL),
  CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
);

CREATE TABLE facts (
  fact_id uuid PRIMARY KEY,
  experience_id uuid NOT NULL REFERENCES experiences(experience_id),
  fact_type fact_type NOT NULL,
  content text NOT NULL CHECK (length(btrim(content)) > 0),
  source_type record_source_type NOT NULL,
  source_locator text,
  verification_state verification_state NOT NULL DEFAULT 'UNVERIFIED',
  verified_at timestamptz,
  verified_by_user_id uuid REFERENCES users(user_id),
  supersedes_fact_id uuid REFERENCES facts(fact_id),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE metrics (
  metric_id uuid PRIMARY KEY,
  experience_id uuid NOT NULL REFERENCES experiences(experience_id),
  metric_name text NOT NULL,
  value_numeric numeric(24,6),
  value_text text,
  unit text NOT NULL,
  period_start date,
  period_end date,
  context text,
  source_type record_source_type NOT NULL,
  source_locator text,
  verification_state verification_state NOT NULL DEFAULT 'UNVERIFIED',
  verified_at timestamptz,
  verified_by_user_id uuid REFERENCES users(user_id),
  supersedes_metric_id uuid REFERENCES metrics(metric_id),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((value_numeric IS NULL) <> (value_text IS NULL)),
  CHECK (period_start IS NULL OR period_end IS NULL OR period_end >= period_start)
);

CREATE TABLE projects (
  project_id uuid PRIMARY KEY,
  experience_id uuid NOT NULL REFERENCES experiences(experience_id),
  name text NOT NULL,
  role text,
  start_date date,
  end_date date,
  description text,
  verification_state verification_state NOT NULL DEFAULT 'UNVERIFIED',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE skills (
  skill_id uuid PRIMARY KEY,
  canonical_name text NOT NULL,
  category skill_category NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX skills_canonical_name_lower_uq ON skills (lower(canonical_name));

CREATE TABLE experience_skills (
  experience_skill_id uuid PRIMARY KEY,
  experience_id uuid NOT NULL REFERENCES experiences(experience_id),
  skill_id uuid NOT NULL REFERENCES skills(skill_id),
  evidence_type evidence_type NOT NULL,
  evidence_id uuid NOT NULL,
  confidence numeric(5,4) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  verification_state verification_state NOT NULL DEFAULT 'UNVERIFIED',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (experience_id, skill_id, evidence_type, evidence_id)
);

CREATE TABLE project_facts (project_id uuid REFERENCES projects(project_id), fact_id uuid REFERENCES facts(fact_id), PRIMARY KEY(project_id, fact_id));
CREATE TABLE project_metrics (project_id uuid REFERENCES projects(project_id), metric_id uuid REFERENCES metrics(metric_id), PRIMARY KEY(project_id, metric_id));
CREATE TABLE project_skills (project_id uuid REFERENCES projects(project_id), skill_id uuid REFERENCES skills(skill_id), PRIMARY KEY(project_id, skill_id));

CREATE TABLE bullets (
  bullet_id uuid PRIMARY KEY,
  experience_id uuid NOT NULL REFERENCES experiences(experience_id),
  semantic_label text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE bullet_facts (bullet_id uuid REFERENCES bullets(bullet_id), fact_id uuid REFERENCES facts(fact_id), PRIMARY KEY(bullet_id, fact_id));
CREATE TABLE bullet_metrics (bullet_id uuid REFERENCES bullets(bullet_id), metric_id uuid REFERENCES metrics(metric_id), PRIMARY KEY(bullet_id, metric_id));
CREATE TABLE bullet_projects (bullet_id uuid REFERENCES bullets(bullet_id), project_id uuid REFERENCES projects(project_id), PRIMARY KEY(bullet_id, project_id));
CREATE TABLE bullet_skills (bullet_id uuid REFERENCES bullets(bullet_id), skill_id uuid REFERENCES skills(skill_id), PRIMARY KEY(bullet_id, skill_id));

CREATE TABLE career_data_revisions (
  career_data_revision_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  revision_no bigint NOT NULL CHECK (revision_no > 0),
  parent_revision_id uuid REFERENCES career_data_revisions(career_data_revision_id),
  change_summary text NOT NULL,
  changed_entity_type text NOT NULL,
  changed_entity_id uuid NOT NULL,
  actor_type actor_type NOT NULL,
  actor_user_id uuid REFERENCES users(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, revision_no)
);

CREATE TABLE jobs (
  job_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  canonical_url text,
  source_platform text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX jobs_canonical_url_active_uq ON jobs(user_id, canonical_url) WHERE canonical_url IS NOT NULL AND archived_at IS NULL;

CREATE TABLE job_revisions (
  job_revision_id uuid PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES jobs(job_id),
  revision_no integer NOT NULL CHECK (revision_no > 0),
  parent_revision_id uuid REFERENCES job_revisions(job_revision_id),
  company text NOT NULL,
  position text NOT NULL,
  location_text text,
  source_url text,
  jd_raw text NOT NULL,
  language text,
  content_hash text NOT NULL,
  created_by actor_type NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(job_id, revision_no),
  UNIQUE(job_id, content_hash)
);

CREATE TABLE async_jobs (
  async_job_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  job_type async_job_type NOT NULL,
  status async_job_status NOT NULL DEFAULT 'QUEUED',
  progress smallint NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  stage text,
  input_refs jsonb NOT NULL DEFAULT '{}',
  result_refs jsonb,
  error_code text,
  error_message_safe text,
  model_provider text,
  model_name text,
  model_run_id text,
  prompt_version text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE jd_analysis_revisions (
  jd_analysis_revision_id uuid PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES jobs(job_id),
  revision_no integer NOT NULL CHECK (revision_no > 0),
  parent_revision_id uuid REFERENCES jd_analysis_revisions(jd_analysis_revision_id),
  job_revision_id uuid NOT NULL REFERENCES job_revisions(job_revision_id),
  status job_analysis_status NOT NULL,
  freshness artifact_freshness NOT NULL DEFAULT 'CURRENT',
  summary text,
  seniority text,
  role_archetype text,
  industries text[] NOT NULL DEFAULT '{}',
  keywords text[] NOT NULL DEFAULT '{}',
  ai_run_id uuid REFERENCES async_jobs(async_job_id),
  created_by actor_type NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(job_id, revision_no)
);

CREATE TABLE jd_priority_dimensions (
  dimension_id uuid PRIMARY KEY,
  jd_analysis_revision_id uuid NOT NULL REFERENCES jd_analysis_revisions(jd_analysis_revision_id),
  dimension text NOT NULL,
  weight numeric(5,4) NOT NULL CHECK (weight BETWEEN 0 AND 1),
  display_order integer NOT NULL CHECK (display_order >= 0),
  UNIQUE(jd_analysis_revision_id, display_order)
);

CREATE TABLE job_requirements (
  requirement_id uuid PRIMARY KEY,
  jd_analysis_revision_id uuid NOT NULL REFERENCES jd_analysis_revisions(jd_analysis_revision_id),
  category requirement_category NOT NULL,
  priority requirement_priority NOT NULL,
  text text NOT NULL,
  normalized_label text,
  weight numeric(5,4) NOT NULL CHECK (weight BETWEEN 0 AND 1),
  skills text[] NOT NULL DEFAULT '{}',
  tools text[] NOT NULL DEFAULT '{}',
  source_span_start integer CHECK (source_span_start >= 0),
  source_span_end integer CHECK (source_span_end >= 0),
  display_order integer NOT NULL CHECK (display_order >= 0),
  UNIQUE(jd_analysis_revision_id, display_order),
  CHECK (source_span_start IS NULL OR source_span_end IS NULL OR source_span_end >= source_span_start)
);

CREATE TABLE resumes (
  resume_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  name text NOT NULL,
  language text NOT NULL,
  target_role text,
  target_job_id uuid REFERENCES jobs(job_id),
  template_id text NOT NULL,
  status resume_status NOT NULL DEFAULT 'DRAFT',
  current_revision_id uuid,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE resume_revisions (
  resume_revision_id uuid PRIMARY KEY,
  resume_id uuid NOT NULL REFERENCES resumes(resume_id),
  revision_no integer NOT NULL CHECK (revision_no > 0),
  parent_revision_id uuid REFERENCES resume_revisions(resume_revision_id),
  source_proposal_revision_id uuid,
  job_revision_id uuid REFERENCES job_revisions(job_revision_id),
  jd_analysis_revision_id uuid REFERENCES jd_analysis_revisions(jd_analysis_revision_id),
  resume_match_revision_id uuid,
  career_data_revision_id uuid NOT NULL REFERENCES career_data_revisions(career_data_revision_id),
  freshness artifact_freshness NOT NULL DEFAULT 'CURRENT',
  actor_type actor_type NOT NULL,
  actor_user_id uuid REFERENCES users(user_id),
  change_summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(resume_id, revision_no)
);
ALTER TABLE resumes ADD CONSTRAINT resumes_current_revision_fk FOREIGN KEY(current_revision_id) REFERENCES resume_revisions(resume_revision_id);

CREATE TABLE bullet_versions (
  bullet_version_id uuid PRIMARY KEY,
  bullet_id uuid NOT NULL REFERENCES bullets(bullet_id),
  revision_no integer NOT NULL CHECK (revision_no > 0),
  parent_bullet_version_id uuid REFERENCES bullet_versions(bullet_version_id),
  text text NOT NULL CHECK (length(btrim(text)) > 0),
  language text NOT NULL,
  target_role text,
  target_function text,
  target_job_revision_id uuid REFERENCES job_revisions(job_revision_id),
  keywords text[] NOT NULL DEFAULT '{}',
  created_by actor_type NOT NULL,
  created_by_user_id uuid REFERENCES users(user_id),
  ai_run_id uuid REFERENCES async_jobs(async_job_id),
  verification_status validation_status NOT NULL DEFAULT 'PENDING',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(bullet_id, revision_no)
);

CREATE TABLE bullet_version_evidence (
  bullet_version_id uuid NOT NULL REFERENCES bullet_versions(bullet_version_id),
  evidence_type evidence_type NOT NULL,
  evidence_id uuid NOT NULL,
  evidence_revision_or_hash text NOT NULL,
  claim_span_start integer,
  claim_span_end integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(bullet_version_id, evidence_type, evidence_id)
);

CREATE TABLE resume_revision_sections (
  resume_section_id uuid PRIMARY KEY,
  resume_revision_id uuid NOT NULL REFERENCES resume_revisions(resume_revision_id),
  section_type resume_section_type NOT NULL,
  title text NOT NULL,
  display_order integer NOT NULL CHECK (display_order >= 0),
  visible boolean NOT NULL DEFAULT true,
  style_overrides jsonb NOT NULL DEFAULT '{}',
  UNIQUE(resume_revision_id, display_order)
);
CREATE TABLE resume_revision_items (
  resume_item_id uuid PRIMARY KEY,
  resume_section_id uuid NOT NULL REFERENCES resume_revision_sections(resume_section_id),
  source_type text NOT NULL CHECK (source_type IN ('PROFILE','EDUCATION','EXPERIENCE','CUSTOM')),
  source_id uuid,
  display_order integer NOT NULL CHECK (display_order >= 0),
  visible boolean NOT NULL DEFAULT true,
  display_fields jsonb NOT NULL DEFAULT '{}',
  UNIQUE(resume_section_id, display_order)
);
CREATE TABLE resume_revision_bullets (
  resume_revision_bullet_id uuid PRIMARY KEY,
  resume_item_id uuid NOT NULL REFERENCES resume_revision_items(resume_item_id),
  bullet_id uuid NOT NULL REFERENCES bullets(bullet_id),
  bullet_version_id uuid NOT NULL REFERENCES bullet_versions(bullet_version_id),
  display_order integer NOT NULL CHECK (display_order >= 0),
  visible boolean NOT NULL DEFAULT true,
  UNIQUE(resume_item_id, display_order),
  UNIQUE(resume_item_id, bullet_id)
);

CREATE TABLE resume_match_revisions (
  resume_match_revision_id uuid PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES jobs(job_id),
  revision_no integer NOT NULL CHECK (revision_no > 0),
  parent_revision_id uuid REFERENCES resume_match_revisions(resume_match_revision_id),
  jd_analysis_revision_id uuid NOT NULL REFERENCES jd_analysis_revisions(jd_analysis_revision_id),
  career_data_revision_id uuid NOT NULL REFERENCES career_data_revisions(career_data_revision_id),
  evaluated_resume_revision_id uuid REFERENCES resume_revisions(resume_revision_id),
  freshness artifact_freshness NOT NULL DEFAULT 'CURRENT',
  evidence_coverage numeric(5,4) NOT NULL CHECK (evidence_coverage BETWEEN 0 AND 1),
  evidence_strength numeric(5,4) NOT NULL CHECK (evidence_strength BETWEEN 0 AND 1),
  resume_alignment numeric(5,4) CHECK (resume_alignment BETWEEN 0 AND 1),
  warnings text[] NOT NULL DEFAULT '{}',
  ai_run_id uuid REFERENCES async_jobs(async_job_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(job_id, revision_no)
);
ALTER TABLE resume_revisions ADD CONSTRAINT resume_revisions_match_fk FOREIGN KEY(resume_match_revision_id) REFERENCES resume_match_revisions(resume_match_revision_id);

CREATE TABLE requirement_matches (
  requirement_match_id uuid PRIMARY KEY,
  resume_match_revision_id uuid NOT NULL REFERENCES resume_match_revisions(resume_match_revision_id),
  requirement_id uuid NOT NULL REFERENCES job_requirements(requirement_id),
  strength match_strength NOT NULL,
  score numeric(5,4) NOT NULL CHECK (score BETWEEN 0 AND 1),
  explanation text NOT NULL,
  warnings text[] NOT NULL DEFAULT '{}',
  UNIQUE(resume_match_revision_id, requirement_id)
);
CREATE TABLE requirement_match_evidence (
  requirement_match_id uuid NOT NULL REFERENCES requirement_matches(requirement_match_id),
  evidence_type evidence_type NOT NULL,
  evidence_id uuid NOT NULL,
  evidence_revision_or_hash text NOT NULL,
  rank integer NOT NULL CHECK (rank >= 0),
  contribution_score numeric(5,4) NOT NULL CHECK (contribution_score BETWEEN 0 AND 1),
  PRIMARY KEY(requirement_match_id, evidence_type, evidence_id)
);

CREATE TABLE tailoring_runs (
  tailoring_run_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  resume_id uuid NOT NULL REFERENCES resumes(resume_id),
  base_resume_revision_id uuid NOT NULL REFERENCES resume_revisions(resume_revision_id),
  job_revision_id uuid NOT NULL REFERENCES job_revisions(job_revision_id),
  jd_analysis_revision_id uuid NOT NULL REFERENCES jd_analysis_revisions(jd_analysis_revision_id),
  resume_match_revision_id uuid NOT NULL REFERENCES resume_match_revisions(resume_match_revision_id),
  career_data_revision_id uuid NOT NULL REFERENCES career_data_revisions(career_data_revision_id),
  preferences jsonb NOT NULL DEFAULT '{}',
  async_job_id uuid REFERENCES async_jobs(async_job_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE tailoring_proposal_revisions (
  tailoring_proposal_revision_id uuid PRIMARY KEY,
  tailoring_run_id uuid NOT NULL REFERENCES tailoring_runs(tailoring_run_id),
  revision_no integer NOT NULL CHECK (revision_no > 0),
  parent_revision_id uuid REFERENCES tailoring_proposal_revisions(tailoring_proposal_revision_id),
  freshness artifact_freshness NOT NULL DEFAULT 'CURRENT',
  warnings text[] NOT NULL DEFAULT '{}',
  validation_output jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tailoring_run_id, revision_no)
);
ALTER TABLE resume_revisions ADD CONSTRAINT resume_revisions_proposal_fk FOREIGN KEY(source_proposal_revision_id) REFERENCES tailoring_proposal_revisions(tailoring_proposal_revision_id);

CREATE TABLE tailoring_changes (
  tailoring_change_id uuid PRIMARY KEY,
  tailoring_proposal_revision_id uuid NOT NULL REFERENCES tailoring_proposal_revisions(tailoring_proposal_revision_id),
  change_type change_type NOT NULL,
  review_level change_review_level NOT NULL,
  target_type text NOT NULL CHECK (target_type IN ('SECTION','ITEM','BULLET')),
  target_id uuid,
  original_payload jsonb,
  proposed_payload jsonb NOT NULL,
  reason text NOT NULL,
  verification_status validation_status NOT NULL,
  display_order integer NOT NULL CHECK (display_order >= 0),
  UNIQUE(tailoring_proposal_revision_id, display_order),
  CHECK (review_level <> 'BLOCKED' OR verification_status = 'FAILED'),
  CHECK (review_level <> 'SAFE' OR verification_status <> 'FAILED')
);
CREATE TABLE tailoring_change_requirements (
  tailoring_change_id uuid REFERENCES tailoring_changes(tailoring_change_id),
  requirement_id uuid REFERENCES job_requirements(requirement_id),
  PRIMARY KEY(tailoring_change_id, requirement_id)
);
CREATE TABLE tailoring_change_evidence (
  tailoring_change_id uuid REFERENCES tailoring_changes(tailoring_change_id),
  evidence_type evidence_type NOT NULL,
  evidence_id uuid NOT NULL,
  evidence_revision_or_hash text NOT NULL,
  PRIMARY KEY(tailoring_change_id, evidence_type, evidence_id)
);
CREATE TABLE tailoring_change_decisions (
  decision_id uuid PRIMARY KEY,
  tailoring_change_id uuid NOT NULL REFERENCES tailoring_changes(tailoring_change_id),
  decision change_decision NOT NULL,
  decided_by_user_id uuid NOT NULL REFERENCES users(user_id),
  result_resume_revision_id uuid REFERENCES resume_revisions(resume_revision_id),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION prevent_blocked_change_acceptance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.decision = 'ACCEPTED' AND EXISTS (
    SELECT 1 FROM tailoring_changes c
    WHERE c.tailoring_change_id = NEW.tailoring_change_id AND c.review_level = 'BLOCKED'
  ) THEN
    RAISE EXCEPTION 'BLOCKED tailoring change cannot be accepted';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tailoring_decision_blocked_guard BEFORE INSERT ON tailoring_change_decisions
FOR EACH ROW EXECUTE FUNCTION prevent_blocked_change_acceptance();

CREATE TABLE resume_validations (
  resume_validation_id uuid PRIMARY KEY,
  resume_revision_id uuid NOT NULL REFERENCES resume_revisions(resume_revision_id),
  status validation_status NOT NULL,
  unsupported_claim_count integer NOT NULL DEFAULT 0 CHECK (unsupported_claim_count >= 0),
  needs_review_count integer NOT NULL DEFAULT 0 CHECK (needs_review_count >= 0),
  estimated_pages integer CHECK (estimated_pages > 0),
  has_overflow boolean NOT NULL DEFAULT false,
  validator_version text NOT NULL,
  async_job_id uuid REFERENCES async_jobs(async_job_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE resume_validation_issues (
  validation_issue_id uuid PRIMARY KEY,
  resume_validation_id uuid NOT NULL REFERENCES resume_validations(resume_validation_id),
  code text NOT NULL,
  severity validation_issue_severity NOT NULL,
  message text NOT NULL,
  target_type text,
  target_id uuid,
  evidence_type evidence_type,
  evidence_id uuid,
  acknowledged_at timestamptz,
  acknowledged_by_user_id uuid REFERENCES users(user_id)
);
CREATE TABLE resume_exports (
  resume_export_id uuid PRIMARY KEY,
  resume_revision_id uuid NOT NULL REFERENCES resume_revisions(resume_revision_id),
  resume_validation_id uuid NOT NULL REFERENCES resume_validations(resume_validation_id),
  format text NOT NULL CHECK (format = 'PDF'),
  storage_key text,
  content_hash text,
  async_job_id uuid NOT NULL REFERENCES async_jobs(async_job_id),
  created_by_user_id uuid NOT NULL REFERENCES users(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE applications (
  application_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  job_id uuid NOT NULL REFERENCES jobs(job_id),
  job_revision_id uuid NOT NULL REFERENCES job_revisions(job_revision_id),
  resume_id uuid REFERENCES resumes(resume_id),
  resume_revision_id uuid REFERENCES resume_revisions(resume_revision_id),
  platform text,
  status application_status NOT NULL DEFAULT 'DRAFT',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  submitted_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE application_fields (
  application_field_id uuid PRIMARY KEY,
  application_id uuid NOT NULL REFERENCES applications(application_id),
  page_url text NOT NULL,
  dom_fingerprint text NOT NULL,
  label text,
  field_type application_field_type NOT NULL,
  semantic_type text,
  is_required boolean NOT NULL DEFAULT false,
  options jsonb NOT NULL DEFAULT '[]',
  mapping_level field_mapping_level NOT NULL DEFAULT 'UNMAPPED',
  mapped_source_type text,
  mapped_source_id uuid,
  confidence numeric(5,4) CHECK (confidence BETWEEN 0 AND 1),
  proposed_value_ciphertext bytea,
  review_state field_review_state NOT NULL DEFAULT 'USER_INPUT_REQUIRED',
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(application_id, page_url, dom_fingerprint)
);
CREATE TABLE dynamic_answer_revisions (
  dynamic_answer_revision_id uuid PRIMARY KEY,
  application_field_id uuid NOT NULL REFERENCES application_fields(application_field_id),
  revision_no integer NOT NULL CHECK (revision_no > 0),
  parent_revision_id uuid REFERENCES dynamic_answer_revisions(dynamic_answer_revision_id),
  question text NOT NULL,
  question_type text,
  answer text NOT NULL,
  job_revision_id uuid NOT NULL REFERENCES job_revisions(job_revision_id),
  career_data_revision_id uuid NOT NULL REFERENCES career_data_revisions(career_data_revision_id),
  freshness artifact_freshness NOT NULL DEFAULT 'CURRENT',
  created_by actor_type NOT NULL,
  user_edited boolean NOT NULL DEFAULT false,
  ai_run_id uuid REFERENCES async_jobs(async_job_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(application_field_id, revision_no)
);
CREATE TABLE dynamic_answer_evidence (
  dynamic_answer_revision_id uuid REFERENCES dynamic_answer_revisions(dynamic_answer_revision_id),
  evidence_type evidence_type NOT NULL,
  evidence_id uuid NOT NULL,
  evidence_revision_or_hash text NOT NULL,
  PRIMARY KEY(dynamic_answer_revision_id, evidence_type, evidence_id)
);

CREATE TABLE artifact_dependencies (
  dependency_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  upstream_type text NOT NULL,
  upstream_revision_id uuid NOT NULL,
  downstream_type text NOT NULL,
  downstream_revision_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(upstream_type, upstream_revision_id, downstream_type, downstream_revision_id)
);
CREATE TABLE audit_events (
  audit_event_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id),
  actor_type actor_type NOT NULL,
  actor_user_id uuid REFERENCES users(user_id),
  event_type text NOT NULL,
  resource_type text NOT NULL,
  resource_id uuid NOT NULL,
  resource_revision_id uuid,
  reason text,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE outbox_events (
  outbox_event_id uuid PRIMARY KEY,
  aggregate_type text NOT NULL,
  aggregate_id uuid NOT NULL,
  event_type text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text
);

CREATE INDEX experiences_user_idx ON experiences(user_id, experience_type, archived_at);
CREATE INDEX facts_experience_idx ON facts(experience_id, verification_state, archived_at);
CREATE INDEX metrics_experience_idx ON metrics(experience_id, verification_state, archived_at);
CREATE INDEX bullet_versions_latest_idx ON bullet_versions(bullet_id, revision_no DESC);
CREATE INDEX job_revisions_latest_idx ON job_revisions(job_id, revision_no DESC);
CREATE INDEX jd_analysis_current_idx ON jd_analysis_revisions(job_id, freshness, revision_no DESC);
CREATE INDEX job_requirements_priority_idx ON job_requirements(jd_analysis_revision_id, priority, display_order);
CREATE INDEX resume_match_current_idx ON resume_match_revisions(job_id, freshness, revision_no DESC);
CREATE INDEX resumes_user_idx ON resumes(user_id, status, archived_at, updated_at DESC);
CREATE INDEX resume_revisions_current_idx ON resume_revisions(resume_id, freshness, revision_no DESC);
CREATE INDEX tailoring_changes_review_idx ON tailoring_changes(tailoring_proposal_revision_id, review_level, display_order);
CREATE INDEX applications_user_idx ON applications(user_id, status, updated_at DESC);
CREATE INDEX async_jobs_user_idx ON async_jobs(user_id, status, created_at DESC);
CREATE INDEX audit_events_resource_idx ON audit_events(user_id, resource_type, resource_id, created_at DESC);
CREATE INDEX artifact_dependencies_upstream_idx ON artifact_dependencies(upstream_type, upstream_revision_id);
CREATE INDEX artifact_dependencies_downstream_idx ON artifact_dependencies(downstream_type, downstream_revision_id);
CREATE INDEX outbox_pending_idx ON outbox_events(created_at) WHERE processed_at IS NULL;

COMMIT;
