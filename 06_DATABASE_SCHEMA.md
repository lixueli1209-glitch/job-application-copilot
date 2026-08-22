# Job Application Copilot — Field-level Database Schema V0.1

Status: Draft for schema review  
Database target: PostgreSQL 16+  
Scope: Domain Model only; no business implementation  
Sources: Product Context, PRD, Data Model, Product Decisions D001–D022

## 1. Design invariants

1. Career Database is the factual Source of Truth.
2. FACT, METRIC, PROJECT, and evidenced SKILL are never derived from Resume text.
3. BULLET represents meaning; BULLET_VERSION represents expression.
4. Persisted derived artifacts are immutable revisions.
5. Every derived artifact records exact upstream revision IDs.
6. Upstream changes mark dependent artifacts `STALE`; they do not delete history.
7. AI changes use `SAFE`, `REVIEW_REQUIRED`, or `BLOCKED` review levels.
8. Unsupported active claims prevent final export; truthful gaps do not.
9. Application submission remains a manual user action in MVP.
10. User-owned rows are tenant-isolated by `user_id` directly or through an immutable parent.

## 2. Database conventions

| Concern | Convention |
|---|---|
| Primary keys | `uuid`, generated with `gen_random_uuid()` |
| Timestamps | `timestamptz`, stored in UTC |
| Dates | `date`; partial dates use separate precision enum |
| Mutable version | `integer version`, starts at 1 and increments on update |
| Immutable revision | Stable entity ID plus unique `(entity_id, revision_no)` |
| Flexible structured output | `jsonb`, only where schema varies by AI/provider or form platform |
| Ordered collections | `display_order integer`, zero-based and unique within parent where required |
| Soft removal | `archived_at`; factual or audited records are not hard-deleted through product flows |
| Normalized text | `citext` for case-insensitive email; controlled canonical names for skills |
| Money | `numeric(18,2)` plus ISO 4217 currency code |
| Percent/score | `numeric(5,4)` internally (`0..1`); UI may display `0..100` |
| Evidence provenance | Explicit join rows, never IDs embedded only in unvalidated free-form JSON |

All tables include `created_at timestamptz not null default now()` unless explicitly unnecessary. Mutable tables also include `updated_at timestamptz not null default now()`.

## 3. Enums

### 3.1 Career data

```text
experience_type:
  WORK | INTERNSHIP | PROJECT | CAMPUS | RESEARCH | VOLUNTEER | COMPETITION

fact_type:
  RESPONSIBILITY | ACHIEVEMENT | ACTION | OWNERSHIP | SCOPE |
  COLLABORATION | PROBLEM | SOLUTION

skill_category:
  FUNCTIONAL | TECHNICAL | TOOL | INDUSTRY | SOFT_SKILL | LANGUAGE

evidence_type:
  FACT | METRIC | PROJECT | SKILL

verification_state:
  UNVERIFIED | VERIFIED | REJECTED

date_precision:
  DAY | MONTH | YEAR | UNKNOWN

record_source_type:
  USER | RESUME_IMPORT | DOCUMENT_IMPORT | APPLICATION_IMPORT | SYSTEM
```

### 3.2 Jobs and matching

```text
artifact_freshness:
  CURRENT | STALE | OUTDATED

job_analysis_status:
  NOT_STARTED | QUEUED | RUNNING | READY | FAILED

requirement_category:
  RESPONSIBILITY | MUST_HAVE | NICE_TO_HAVE

requirement_priority:
  CRITICAL | IMPORTANT | SUPPORTING

match_strength:
  STRONG | PARTIAL | UNSUPPORTED
```

`STALE` means at least one direct upstream revision changed. `OUTDATED` means the artifact is historical or superseded even if its original upstream set still exists. Both remain readable.

### 3.3 Resume and AI changes

```text
resume_status:
  DRAFT | READY | EXPORTING | ARCHIVED

resume_section_type:
  PROFILE | EDUCATION | EXPERIENCE | SKILLS | CUSTOM

change_type:
  KEEP | REMOVE | REORDER | REWRITE | ADD_VERSION

change_review_level:
  SAFE | REVIEW_REQUIRED | BLOCKED

change_decision:
  PENDING | ACCEPTED | REJECTED | CORRECTED | REMOVED

validation_status:
  PENDING | PASSED | PASSED_WITH_WARNINGS | FAILED

validation_issue_severity:
  INFO | WARNING | ERROR | BLOCKING

actor_type:
  USER | AI | SYSTEM
```

### 3.4 Application and runtime

```text
application_status:
  DRAFT | READY | SUBMITTED | ASSESSMENT | INTERVIEW |
  OFFER | REJECTED | WITHDRAWN

application_field_type:
  TEXT | TEXTAREA | EMAIL | PHONE | NUMBER | DATE | SELECT |
  MULTISELECT | RADIO | CHECKBOX | FILE | HIDDEN | UNKNOWN

field_mapping_level:
  DIRECT | FORMATTED | GENERATED | UNMAPPED

field_review_state:
  AUTO_FILLABLE | VERIFY_REQUIRED | USER_INPUT_REQUIRED | CONFIRMED

async_job_type:
  JD_ANALYSIS | EXPERIENCE_MATCH | RESUME_TAILORING |
  EVIDENCE_VALIDATION | RESUME_EXPORT | DYNAMIC_ANSWER

async_job_status:
  QUEUED | RUNNING | SUCCEEDED | FAILED | CANCELLED
```

## 4. Identity and profile

### 4.1 `users`

| Column | Type | Constraints / meaning |
|---|---|---|
| `user_id` | uuid | PK |
| `auth_subject` | text | not null, unique; external auth identity |
| `primary_email` | citext | not null, unique |
| `locale` | text | not null default `'en'` |
| `timezone` | text | not null default `'UTC'` |
| `status` | text | not null; `ACTIVE` or `DISABLED` |
| `created_at` | timestamptz | not null |
| `updated_at` | timestamptz | not null |

### 4.2 `profiles`

One current mutable profile per user. Profile edits produce a Career Data Revision event.

| Column | Type | Constraints / meaning |
|---|---|---|
| `user_id` | uuid | PK, FK → `users.user_id` |
| `first_name` | text | not null |
| `last_name` | text | not null |
| `preferred_name` | text | nullable |
| `phone` | text | nullable; normalized E.164 when possible |
| `email` | citext | nullable |
| `location_text` | text | nullable |
| `gender` | text | nullable, sensitive |
| `date_of_birth` | date | nullable, sensitive |
| `work_status` | text | nullable |
| `highest_degree` | text | nullable; cached display value, not FK |
| `current_company` | text | nullable; cached display value |
| `id_type` | text | nullable, sensitive |
| `id_number_ciphertext` | bytea | nullable, encrypted outside DB column semantics |
| `linkedin_url` | text | nullable |
| `github_url` | text | nullable |
| `portfolio_url` | text | nullable |
| `personal_website` | text | nullable |
| `version` | integer | not null default 1, check `> 0` |
| `updated_at` | timestamptz | not null |

Sensitive fields require explicit confirmation before autofill and must not be present in logs or analytics.

### 4.3 `job_preferences`

| Column | Type | Constraints / meaning |
|---|---|---|
| `user_id` | uuid | PK, FK → users |
| `current_salary_amount` | numeric(18,2) | nullable |
| `current_salary_currency` | char(3) | nullable |
| `expected_salary_amount` | numeric(18,2) | nullable |
| `expected_salary_currency` | char(3) | nullable |
| `expected_locations` | text[] | not null default `{}` |
| `target_roles` | text[] | not null default `{}` |
| `target_industries` | text[] | not null default `{}` |
| `employment_types` | text[] | not null default `{}` |
| `available_date` | date | nullable |
| `version` | integer | not null default 1 |
| `updated_at` | timestamptz | not null |

### 4.4 `educations`

| Column | Type | Constraints / meaning |
|---|---|---|
| `education_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `school` | text | not null |
| `degree` | text | not null |
| `major` | text | nullable |
| `location_text` | text | nullable |
| `start_date` | date | nullable |
| `start_precision` | date_precision | not null default `MONTH` |
| `end_date` | date | nullable |
| `end_precision` | date_precision | not null default `MONTH` |
| `is_current` | boolean | not null default false |
| `gpa_value` | numeric(6,3) | nullable |
| `gpa_scale` | numeric(6,3) | nullable |
| `ranking_text` | text | nullable |
| `courses` | text[] | not null default `{}` |
| `honors` | text[] | not null default `{}` |
| `source_type` | record_source_type | not null default `USER` |
| `verification_state` | verification_state | not null default `UNVERIFIED` |
| `version` | integer | not null default 1 |
| `archived_at` | timestamptz | nullable |

Checks: end date is not earlier than start date; `is_current=true` permits null end date.

## 5. Career evidence model

### 5.1 `experiences`

| Column | Type | Constraints / meaning |
|---|---|---|
| `experience_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `experience_type` | experience_type | not null |
| `organization` | text | nullable only for standalone PROJECT |
| `position` | text | not null |
| `location_text` | text | nullable |
| `start_date` | date | nullable |
| `start_precision` | date_precision | not null default `MONTH` |
| `end_date` | date | nullable |
| `end_precision` | date_precision | not null default `MONTH` |
| `is_current` | boolean | not null default false |
| `summary` | text | nullable; factual overview, not resume wording |
| `source_type` | record_source_type | not null default `USER` |
| `verification_state` | verification_state | not null default `UNVERIFIED` |
| `version` | integer | not null default 1 |
| `archived_at` | timestamptz | nullable |
| `created_at` | timestamptz | not null |
| `updated_at` | timestamptz | not null |

Index: `(user_id, archived_at, start_date desc)`.

### 5.2 `facts`

FACT rows are immutable after verification. Corrections create a new row and supersede the old row.

| Column | Type | Constraints / meaning |
|---|---|---|
| `fact_id` | uuid | PK |
| `experience_id` | uuid | not null, FK → experiences |
| `fact_type` | fact_type | not null |
| `content` | text | not null, check nonblank |
| `source_type` | record_source_type | not null |
| `source_locator` | text | nullable; document/page/user note reference |
| `verification_state` | verification_state | not null default `UNVERIFIED` |
| `verified_at` | timestamptz | nullable |
| `verified_by_user_id` | uuid | nullable, FK → users |
| `supersedes_fact_id` | uuid | nullable, FK → facts |
| `archived_at` | timestamptz | nullable |
| `created_at` | timestamptz | not null |

Constraint: a verified fact cannot be updated in place except to set `archived_at` through an audited supersession flow.

### 5.3 `metrics`

| Column | Type | Constraints / meaning |
|---|---|---|
| `metric_id` | uuid | PK |
| `experience_id` | uuid | not null, FK → experiences |
| `metric_name` | text | not null |
| `value_numeric` | numeric(24,6) | nullable |
| `value_text` | text | nullable |
| `unit` | text | not null; e.g. `%`, `USD`, `users` |
| `period_start` | date | nullable |
| `period_end` | date | nullable |
| `context` | text | nullable |
| `source_type` | record_source_type | not null |
| `source_locator` | text | nullable |
| `verification_state` | verification_state | not null default `UNVERIFIED` |
| `verified_at` | timestamptz | nullable |
| `verified_by_user_id` | uuid | nullable, FK → users |
| `supersedes_metric_id` | uuid | nullable, FK → metrics |
| `archived_at` | timestamptz | nullable |
| `created_at` | timestamptz | not null |

Check: exactly one of `value_numeric` and `value_text` is non-null. Verified metrics are immutable and corrected through supersession.

### 5.4 `projects`

| Column | Type | Constraints / meaning |
|---|---|---|
| `project_id` | uuid | PK |
| `experience_id` | uuid | not null, FK → experiences |
| `name` | text | not null |
| `role` | text | nullable |
| `start_date` | date | nullable |
| `end_date` | date | nullable |
| `description` | text | nullable |
| `verification_state` | verification_state | not null default `UNVERIFIED` |
| `version` | integer | not null default 1 |
| `archived_at` | timestamptz | nullable |

### 5.5 `skills`

Canonical catalog, shared across users.

| Column | Type | Constraints / meaning |
|---|---|---|
| `skill_id` | uuid | PK |
| `canonical_name` | citext | not null, unique |
| `category` | skill_category | not null |
| `aliases` | text[] | not null default `{}` |
| `is_active` | boolean | not null default true |

### 5.6 `experience_skills`

| Column | Type | Constraints / meaning |
|---|---|---|
| `experience_skill_id` | uuid | PK |
| `experience_id` | uuid | not null, FK → experiences |
| `skill_id` | uuid | not null, FK → skills |
| `evidence_type` | evidence_type | not null |
| `evidence_id` | uuid | not null; polymorphic target validated by service/trigger |
| `confidence` | numeric(5,4) | not null, check `0..1` |
| `verification_state` | verification_state | not null default `UNVERIFIED` |
| `created_at` | timestamptz | not null |

Unique: `(experience_id, skill_id, evidence_type, evidence_id)`.

### 5.7 Project evidence joins

`project_facts(project_id FK, fact_id FK, PK(project_id, fact_id))`  
`project_metrics(project_id FK, metric_id FK, PK(project_id, metric_id))`  
`project_skills(project_id FK, skill_id FK, PK(project_id, skill_id))`

All referenced evidence must belong to the same Experience as the Project.

## 6. Bullet and expression model

### 6.1 `bullets`

| Column | Type | Constraints / meaning |
|---|---|---|
| `bullet_id` | uuid | PK |
| `experience_id` | uuid | not null, FK → experiences |
| `semantic_label` | text | nullable; stable meaning hint, not rendered text |
| `archived_at` | timestamptz | nullable |
| `created_at` | timestamptz | not null |

### 6.2 Bullet evidence joins

`bullet_facts(bullet_id FK, fact_id FK, PK(bullet_id, fact_id))`  
`bullet_metrics(bullet_id FK, metric_id FK, PK(bullet_id, metric_id))`  
`bullet_projects(bullet_id FK, project_id FK, PK(bullet_id, project_id))`  
`bullet_skills(bullet_id FK, skill_id FK, PK(bullet_id, skill_id))`

Evidence must be user-owned and traceable to the Bullet's Experience. Cross-experience references are rejected in MVP.

### 6.3 `bullet_versions`

Immutable expressions. Editing creates a new row.

| Column | Type | Constraints / meaning |
|---|---|---|
| `bullet_version_id` | uuid | PK |
| `bullet_id` | uuid | not null, FK → bullets |
| `revision_no` | integer | not null, check `> 0` |
| `parent_bullet_version_id` | uuid | nullable, FK → bullet_versions |
| `text` | text | not null, check nonblank |
| `language` | text | not null |
| `target_role` | text | nullable |
| `target_function` | text | nullable |
| `target_job_revision_id` | uuid | nullable, FK → job_revisions |
| `keywords` | text[] | not null default `{}` |
| `created_by` | actor_type | not null |
| `created_by_user_id` | uuid | nullable, FK → users |
| `ai_run_id` | uuid | nullable, FK → async_jobs |
| `verification_status` | validation_status | not null default `PENDING` |
| `created_at` | timestamptz | not null |

Unique: `(bullet_id, revision_no)`. No update or delete product operation is permitted.

### 6.4 Bullet Version evidence snapshot

To preserve historical provenance even if an evidence record is later superseded:

`bullet_version_evidence`

| Column | Type | Constraints / meaning |
|---|---|---|
| `bullet_version_id` | uuid | FK → bullet_versions |
| `evidence_type` | evidence_type | not null |
| `evidence_id` | uuid | not null |
| `evidence_revision_or_hash` | text | not null |
| `claim_span_start` | integer | nullable |
| `claim_span_end` | integer | nullable |
| `created_at` | timestamptz | not null |

PK: `(bullet_version_id, evidence_type, evidence_id)`.

## 7. Career Data revision

### 7.1 `career_data_revisions`

Represents the user Career Database state relevant to derived AI artifacts.

| Column | Type | Constraints / meaning |
|---|---|---|
| `career_data_revision_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `revision_no` | bigint | not null |
| `parent_revision_id` | uuid | nullable, FK → career_data_revisions |
| `change_summary` | text | not null |
| `changed_entity_type` | text | not null |
| `changed_entity_id` | uuid | not null |
| `actor_type` | actor_type | not null |
| `actor_user_id` | uuid | nullable, FK → users |
| `created_at` | timestamptz | not null |

Unique: `(user_id, revision_no)`. This is a monotonic dependency token and audit record, not a full database snapshot. Historical entities/revisions provide the underlying provenance.

## 8. Job and JD analysis

### 8.1 `jobs`

Stable job identity.

| Column | Type | Constraints / meaning |
|---|---|---|
| `job_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `canonical_url` | text | nullable |
| `source_platform` | text | nullable |
| `archived_at` | timestamptz | nullable |
| `created_at` | timestamptz | not null |

Partial unique index: `(user_id, canonical_url)` where canonical URL is not null and job is not archived.

### 8.2 `job_revisions`

Immutable captured JD state.

| Column | Type | Constraints / meaning |
|---|---|---|
| `job_revision_id` | uuid | PK |
| `job_id` | uuid | not null, FK → jobs |
| `revision_no` | integer | not null |
| `parent_revision_id` | uuid | nullable, FK → job_revisions |
| `company` | text | not null |
| `position` | text | not null |
| `location_text` | text | nullable |
| `source_url` | text | nullable |
| `jd_raw` | text | not null |
| `language` | text | nullable |
| `content_hash` | text | not null |
| `created_by` | actor_type | not null |
| `created_at` | timestamptz | not null |

Unique: `(job_id, revision_no)`. Unique optional `(job_id, content_hash)` prevents identical revisions.

### 8.3 `jd_analysis_revisions`

| Column | Type | Constraints / meaning |
|---|---|---|
| `jd_analysis_revision_id` | uuid | PK |
| `job_id` | uuid | not null, FK → jobs |
| `revision_no` | integer | not null |
| `parent_revision_id` | uuid | nullable, FK → jd_analysis_revisions |
| `job_revision_id` | uuid | not null, FK → job_revisions |
| `status` | job_analysis_status | not null |
| `freshness` | artifact_freshness | not null default `CURRENT` |
| `summary` | text | nullable |
| `seniority` | text | nullable |
| `role_archetype` | text | nullable |
| `industries` | text[] | not null default `{}` |
| `keywords` | text[] | not null default `{}` |
| `ai_run_id` | uuid | nullable, FK → async_jobs |
| `created_by` | actor_type | not null |
| `created_at` | timestamptz | not null |

Unique: `(job_id, revision_no)`.

### 8.4 `jd_priority_dimensions`

| Column | Type | Constraints / meaning |
|---|---|---|
| `dimension_id` | uuid | PK |
| `jd_analysis_revision_id` | uuid | not null, FK |
| `dimension` | text | not null |
| `weight` | numeric(5,4) | not null, check `0..1` |
| `display_order` | integer | not null |

Unique: `(jd_analysis_revision_id, display_order)`. Weights total 1.0, enforced with deferred validation/service transaction.

### 8.5 `job_requirements`

Immutable within an analysis revision.

| Column | Type | Constraints / meaning |
|---|---|---|
| `requirement_id` | uuid | PK |
| `jd_analysis_revision_id` | uuid | not null, FK |
| `category` | requirement_category | not null |
| `priority` | requirement_priority | not null |
| `text` | text | not null |
| `normalized_label` | text | nullable |
| `weight` | numeric(5,4) | not null, check `0..1` |
| `skills` | text[] | not null default `{}` |
| `tools` | text[] | not null default `{}` |
| `source_span_start` | integer | nullable |
| `source_span_end` | integer | nullable |
| `display_order` | integer | not null |

Unique: `(jd_analysis_revision_id, display_order)`. Requirement weights total 1.0 per analysis revision.

## 9. Resume match

### 9.1 `resume_match_revisions`

Despite the name, this artifact matches JD requirements to the Career Database and may optionally evaluate a resume revision.

| Column | Type | Constraints / meaning |
|---|---|---|
| `resume_match_revision_id` | uuid | PK |
| `job_id` | uuid | not null, FK → jobs |
| `revision_no` | integer | not null |
| `parent_revision_id` | uuid | nullable, FK → resume_match_revisions |
| `jd_analysis_revision_id` | uuid | not null, FK |
| `career_data_revision_id` | uuid | not null, FK |
| `evaluated_resume_revision_id` | uuid | nullable, FK → resume_revisions |
| `freshness` | artifact_freshness | not null default `CURRENT` |
| `evidence_coverage` | numeric(5,4) | not null, check `0..1` |
| `evidence_strength` | numeric(5,4) | not null, check `0..1` |
| `resume_alignment` | numeric(5,4) | nullable, check `0..1` |
| `warnings` | text[] | not null default `{}` |
| `ai_run_id` | uuid | nullable, FK → async_jobs |
| `created_at` | timestamptz | not null |

Unique: `(job_id, revision_no)`.

Evidence Coverage formula:

```text
sum(requirement.weight where requirement has valid supporting evidence)
/ sum(all requirement.weight)
```

Evidence Strength and Resume Alignment are separate outputs and must not affect this formula.

### 9.2 `requirement_matches`

| Column | Type | Constraints / meaning |
|---|---|---|
| `requirement_match_id` | uuid | PK |
| `resume_match_revision_id` | uuid | not null, FK |
| `requirement_id` | uuid | not null, FK → job_requirements |
| `strength` | match_strength | not null |
| `score` | numeric(5,4) | not null, check `0..1` |
| `explanation` | text | not null |
| `warnings` | text[] | not null default `{}` |

Unique: `(resume_match_revision_id, requirement_id)`.

### 9.3 `requirement_match_evidence`

| Column | Type | Constraints / meaning |
|---|---|---|
| `requirement_match_id` | uuid | FK → requirement_matches |
| `evidence_type` | evidence_type | not null |
| `evidence_id` | uuid | not null |
| `evidence_revision_or_hash` | text | not null |
| `rank` | integer | not null |
| `contribution_score` | numeric(5,4) | not null, check `0..1` |

PK: `(requirement_match_id, evidence_type, evidence_id)`.

## 10. Resume composition and revisions

### 10.1 `resumes`

Stable resume identity.

| Column | Type | Constraints / meaning |
|---|---|---|
| `resume_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `name` | text | not null |
| `language` | text | not null |
| `target_role` | text | nullable |
| `target_job_id` | uuid | nullable, FK → jobs |
| `template_id` | text | not null |
| `status` | resume_status | not null default `DRAFT` |
| `current_revision_id` | uuid | nullable; FK added after resume_revisions table |
| `archived_at` | timestamptz | nullable |
| `created_at` | timestamptz | not null |
| `updated_at` | timestamptz | not null |

### 10.2 `resume_revisions`

Immutable snapshot of one resume composition.

| Column | Type | Constraints / meaning |
|---|---|---|
| `resume_revision_id` | uuid | PK |
| `resume_id` | uuid | not null, FK → resumes |
| `revision_no` | integer | not null |
| `parent_revision_id` | uuid | nullable, FK → resume_revisions |
| `source_proposal_revision_id` | uuid | nullable, FK → tailoring_proposal_revisions |
| `job_revision_id` | uuid | nullable, FK → job_revisions |
| `jd_analysis_revision_id` | uuid | nullable, FK |
| `resume_match_revision_id` | uuid | nullable, FK |
| `career_data_revision_id` | uuid | not null, FK |
| `freshness` | artifact_freshness | not null default `CURRENT` |
| `actor_type` | actor_type | not null |
| `actor_user_id` | uuid | nullable, FK → users |
| `change_summary` | text | nullable |
| `created_at` | timestamptz | not null |

Unique: `(resume_id, revision_no)`. Rows are never updated or deleted except a controlled freshness transition from CURRENT to STALE/OUTDATED.

### 10.3 `resume_revision_sections`

| Column | Type | Constraints / meaning |
|---|---|---|
| `resume_section_id` | uuid | PK |
| `resume_revision_id` | uuid | not null, FK |
| `section_type` | resume_section_type | not null |
| `title` | text | not null |
| `display_order` | integer | not null |
| `visible` | boolean | not null default true |
| `style_overrides` | jsonb | not null default `{}` |

Unique: `(resume_revision_id, display_order)`.

### 10.4 `resume_revision_items`

| Column | Type | Constraints / meaning |
|---|---|---|
| `resume_item_id` | uuid | PK |
| `resume_section_id` | uuid | not null, FK |
| `source_type` | text | not null; PROFILE, EDUCATION, EXPERIENCE, CUSTOM |
| `source_id` | uuid | nullable; prohibited from pointing across users |
| `display_order` | integer | not null |
| `visible` | boolean | not null default true |
| `display_fields` | jsonb | not null default `{}`; revision snapshot |

Unique: `(resume_section_id, display_order)`.

### 10.5 `resume_revision_bullets`

| Column | Type | Constraints / meaning |
|---|---|---|
| `resume_revision_bullet_id` | uuid | PK |
| `resume_item_id` | uuid | not null, FK |
| `bullet_id` | uuid | not null, FK → bullets |
| `bullet_version_id` | uuid | not null, FK → bullet_versions |
| `display_order` | integer | not null |
| `visible` | boolean | not null default true |

Unique: `(resume_item_id, display_order)` and `(resume_item_id, bullet_id)`.

## 11. Tailoring runs and proposals

### 11.1 `tailoring_runs`

| Column | Type | Constraints / meaning |
|---|---|---|
| `tailoring_run_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `resume_id` | uuid | not null, FK → resumes |
| `base_resume_revision_id` | uuid | not null, FK → resume_revisions |
| `job_revision_id` | uuid | not null, FK |
| `jd_analysis_revision_id` | uuid | not null, FK |
| `resume_match_revision_id` | uuid | not null, FK |
| `career_data_revision_id` | uuid | not null, FK |
| `preferences` | jsonb | not null default `{}` |
| `async_job_id` | uuid | nullable, FK → async_jobs |
| `created_at` | timestamptz | not null |

### 11.2 `tailoring_proposal_revisions`

Immutable proposal output.

| Column | Type | Constraints / meaning |
|---|---|---|
| `tailoring_proposal_revision_id` | uuid | PK |
| `tailoring_run_id` | uuid | not null, FK |
| `revision_no` | integer | not null |
| `parent_revision_id` | uuid | nullable, FK → tailoring_proposal_revisions |
| `freshness` | artifact_freshness | not null default `CURRENT` |
| `warnings` | text[] | not null default `{}` |
| `created_at` | timestamptz | not null |

Unique: `(tailoring_run_id, revision_no)`.

### 11.3 `tailoring_changes`

| Column | Type | Constraints / meaning |
|---|---|---|
| `tailoring_change_id` | uuid | PK |
| `tailoring_proposal_revision_id` | uuid | not null, FK |
| `change_type` | change_type | not null |
| `review_level` | change_review_level | not null |
| `target_type` | text | not null; SECTION, ITEM, BULLET |
| `target_id` | uuid | nullable for ADD_VERSION |
| `original_payload` | jsonb | nullable |
| `proposed_payload` | jsonb | not null |
| `reason` | text | not null |
| `verification_status` | validation_status | not null |
| `display_order` | integer | not null |

Constraint: `review_level=BLOCKED` when verification failed because of unsupported evidence. `SAFE` requires semantic equivalence and no material-claim delta.

### 11.4 `tailoring_change_requirements`

`(tailoring_change_id FK, requirement_id FK, PK(tailoring_change_id, requirement_id))`

### 11.5 `tailoring_change_evidence`

`(tailoring_change_id FK, evidence_type, evidence_id, evidence_revision_or_hash, PK(tailoring_change_id, evidence_type, evidence_id))`

### 11.6 `tailoring_change_decisions`

Append-only decisions.

| Column | Type | Constraints / meaning |
|---|---|---|
| `decision_id` | uuid | PK |
| `tailoring_change_id` | uuid | not null, FK |
| `decision` | change_decision | not null |
| `decided_by_user_id` | uuid | not null, FK → users |
| `result_resume_revision_id` | uuid | nullable, FK → resume_revisions |
| `note` | text | nullable |
| `created_at` | timestamptz | not null |

Rules:

- `SAFE`: individual or batch ACCEPTED decision allowed.
- `REVIEW_REQUIRED`: only individual ACCEPTED decision allowed.
- `BLOCKED`: ACCEPTED is prohibited by constraint/service invariant.
- A later decision does not erase an earlier decision; effective state is the latest valid decision.

## 12. Validation and export

### 12.1 `resume_validations`

| Column | Type | Constraints / meaning |
|---|---|---|
| `resume_validation_id` | uuid | PK |
| `resume_revision_id` | uuid | not null, FK |
| `status` | validation_status | not null |
| `unsupported_claim_count` | integer | not null default 0 |
| `needs_review_count` | integer | not null default 0 |
| `estimated_pages` | integer | nullable |
| `has_overflow` | boolean | not null default false |
| `validator_version` | text | not null |
| `async_job_id` | uuid | nullable, FK → async_jobs |
| `created_at` | timestamptz | not null |

### 12.2 `resume_validation_issues`

| Column | Type | Constraints / meaning |
|---|---|---|
| `validation_issue_id` | uuid | PK |
| `resume_validation_id` | uuid | not null, FK |
| `code` | text | not null |
| `severity` | validation_issue_severity | not null |
| `message` | text | not null |
| `target_type` | text | nullable |
| `target_id` | uuid | nullable |
| `evidence_type` | evidence_type | nullable |
| `evidence_id` | uuid | nullable |
| `acknowledged_at` | timestamptz | nullable; cannot neutralize BLOCKING |
| `acknowledged_by_user_id` | uuid | nullable, FK → users |

### 12.3 `resume_exports`

| Column | Type | Constraints / meaning |
|---|---|---|
| `resume_export_id` | uuid | PK |
| `resume_revision_id` | uuid | not null, FK |
| `resume_validation_id` | uuid | not null, FK |
| `format` | text | not null; PDF in MVP |
| `storage_key` | text | nullable until complete |
| `content_hash` | text | nullable until complete |
| `async_job_id` | uuid | not null, FK → async_jobs |
| `created_by_user_id` | uuid | not null, FK → users |
| `created_at` | timestamptz | not null |

Insert is permitted only when:

- resume revision freshness is CURRENT;
- validation belongs to the same exact revision;
- validation is PASSED or PASSED_WITH_WARNINGS;
- no unacknowledged BLOCKING issue exists;
- no active unsupported claim or BLOCKED change exists.

Skill gaps and uncovered requirements are not export blockers.

## 13. Applications and autofill-ready model

These tables establish the Domain Model now; browser field-detection implementation belongs to Milestone 4.

### 13.1 `applications`

| Column | Type | Constraints / meaning |
|---|---|---|
| `application_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `job_id` | uuid | not null, FK → jobs |
| `job_revision_id` | uuid | not null, FK → job_revisions |
| `resume_id` | uuid | nullable, FK → resumes |
| `resume_revision_id` | uuid | nullable, FK → resume_revisions |
| `platform` | text | nullable |
| `status` | application_status | not null default `DRAFT` |
| `version` | integer | not null default 1 |
| `submitted_at` | timestamptz | nullable |
| `archived_at` | timestamptz | nullable |
| `created_at` | timestamptz | not null |
| `updated_at` | timestamptz | not null |

Status transition constraints:

```text
DRAFT → READY → SUBMITTED → ASSESSMENT → INTERVIEW → OFFER
                    └──────→ REJECTED
Any nonterminal pre-offer state → WITHDRAWN
```

Product does not create `SUBMITTED` automatically; user confirmation is required.

### 13.2 `application_fields`

| Column | Type | Constraints / meaning |
|---|---|---|
| `application_field_id` | uuid | PK |
| `application_id` | uuid | not null, FK |
| `page_url` | text | not null |
| `dom_fingerprint` | text | not null |
| `label` | text | nullable |
| `field_type` | application_field_type | not null |
| `semantic_type` | text | nullable; e.g. `education.highest_degree` |
| `is_required` | boolean | not null default false |
| `options` | jsonb | not null default `[]` |
| `mapping_level` | field_mapping_level | not null default `UNMAPPED` |
| `mapped_source_type` | text | nullable |
| `mapped_source_id` | uuid | nullable |
| `confidence` | numeric(5,4) | nullable, check `0..1` |
| `proposed_value_ciphertext` | bytea | nullable for sensitive values |
| `review_state` | field_review_state | not null default `USER_INPUT_REQUIRED` |
| `version` | integer | not null default 1 |

Unique: `(application_id, page_url, dom_fingerprint)`.

Confidence policy:

- `>= 0.95`: AUTO_FILLABLE unless sensitive.
- `0.75..0.95`: VERIFY_REQUIRED.
- `< 0.75`: USER_INPUT_REQUIRED.
- Sensitive/legal fields are always at least VERIFY_REQUIRED regardless of confidence.

### 13.3 `dynamic_answer_revisions`

Immutable answer versions.

| Column | Type | Constraints / meaning |
|---|---|---|
| `dynamic_answer_revision_id` | uuid | PK |
| `application_field_id` | uuid | not null, FK |
| `revision_no` | integer | not null |
| `parent_revision_id` | uuid | nullable, FK → dynamic_answer_revisions |
| `question` | text | not null |
| `question_type` | text | nullable |
| `answer` | text | not null |
| `job_revision_id` | uuid | not null, FK |
| `career_data_revision_id` | uuid | not null, FK |
| `freshness` | artifact_freshness | not null default `CURRENT` |
| `created_by` | actor_type | not null |
| `user_edited` | boolean | not null default false |
| `ai_run_id` | uuid | nullable, FK → async_jobs |
| `created_at` | timestamptz | not null |

Unique: `(application_field_id, revision_no)`.

`dynamic_answer_evidence(dynamic_answer_revision_id, evidence_type, evidence_id, evidence_revision_or_hash, PK(...))` preserves provenance.

## 14. Runtime, dependency, and audit tables

### 14.1 `async_jobs`

| Column | Type | Constraints / meaning |
|---|---|---|
| `async_job_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `job_type` | async_job_type | not null |
| `status` | async_job_status | not null default `QUEUED` |
| `progress` | smallint | not null default 0, check `0..100` |
| `stage` | text | nullable |
| `input_refs` | jsonb | not null; IDs/revisions only, no raw secrets |
| `result_refs` | jsonb | nullable; IDs only |
| `error_code` | text | nullable |
| `error_message_safe` | text | nullable |
| `model_provider` | text | nullable |
| `model_name` | text | nullable |
| `model_run_id` | text | nullable |
| `prompt_version` | text | nullable |
| `started_at` | timestamptz | nullable |
| `finished_at` | timestamptz | nullable |
| `created_at` | timestamptz | not null |
| `updated_at` | timestamptz | not null |

### 14.2 `artifact_dependencies`

Generic revision dependency edges used for stale propagation.

| Column | Type | Constraints / meaning |
|---|---|---|
| `dependency_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `upstream_type` | text | not null |
| `upstream_revision_id` | uuid | not null |
| `downstream_type` | text | not null |
| `downstream_revision_id` | uuid | not null |
| `created_at` | timestamptz | not null |

Unique: `(upstream_type, upstream_revision_id, downstream_type, downstream_revision_id)`.

Indexes:

- `(upstream_type, upstream_revision_id)` for invalidation traversal.
- `(downstream_type, downstream_revision_id)` for provenance display.

### 14.3 `audit_events`

Append-only.

| Column | Type | Constraints / meaning |
|---|---|---|
| `audit_event_id` | uuid | PK |
| `user_id` | uuid | not null, FK → users |
| `actor_type` | actor_type | not null |
| `actor_user_id` | uuid | nullable, FK → users |
| `event_type` | text | not null |
| `resource_type` | text | not null |
| `resource_id` | uuid | not null |
| `resource_revision_id` | uuid | nullable |
| `reason` | text | nullable |
| `metadata` | jsonb | not null default `{}`; IDs/categorical data only |
| `created_at` | timestamptz | not null |

Raw JD, resume text, personal data, and evidence content are excluded from analytics/audit metadata. Their canonical tables remain the referenced source.

## 15. Stale and invalidation rules

### 15.1 Dependency propagation

When a new upstream revision becomes current:

1. Insert the new revision; never overwrite the prior revision.
2. Set the former current revision to OUTDATED where applicable.
3. Traverse `artifact_dependencies` from the former upstream revision.
4. Mark every CURRENT dependent artifact STALE.
5. Continue transitively through dependent derived artifacts.
6. Preserve content and audit history.
7. Never automatically regenerate without an explicit product action or enabled user preference.

### 15.2 Invalidation matrix

| Changed upstream | Directly stale | Transitively stale |
|---|---|---|
| Profile/Education/Experience/Fact/Metric/Project/Skill | Resume Match | Tailoring Proposal, target Resume Revision, Dynamic Answer |
| Bullet/Bullet Version | Resume Revision that selected superseded content, when intentionally replaced | Validation, Export eligibility |
| Job/JD Revision | JD Analysis | Resume Match, Tailoring Proposal, target Resume Revision, Dynamic Answer |
| JD Analysis correction | Resume Match | Tailoring Proposal, target Resume Revision |
| Resume Match | Tailoring Proposal | proposal-derived Resume Revision |
| Base Resume Revision | Unapplied Tailoring Proposal | none until regenerated |
| Target Resume Revision | Resume Validation | Export eligibility |

Career Data changes should be relevance-aware in later optimization, but V0.1 may conservatively stale all matches for that user. It must never leave a known dependent artifact CURRENT.

### 15.3 Export rule under staleness

A prior exported file remains historically valid as what was exported at that time. A STALE/OUTDATED revision cannot produce a new final export. The user must create and validate a CURRENT revision.

## 16. State machines

### 16.1 JD analysis

```text
NOT_STARTED → QUEUED → RUNNING → READY
                   └──────────→ FAILED
READY + new Job Revision → STALE
FAILED → QUEUED (retry creates or resumes a run; result is a new revision)
```

### 16.2 Tailoring change

```text
SAFE:            PENDING → ACCEPTED | REJECTED
REVIEW_REQUIRED: PENDING → ACCEPTED | REJECTED | CORRECTED
BLOCKED:         PENDING → REJECTED | CORRECTED | REMOVED
```

`BLOCKED → ACCEPTED` is prohibited.

### 16.3 Resume revision

```text
CURRENT DRAFT
  → validated CURRENT READY
  → new edit creates next CURRENT DRAFT; parent becomes OUTDATED
  → upstream change marks revision STALE
```

A revision does not mutate from DRAFT content to READY content. Validation is a separate immutable result; `resumes.status` is a mutable convenience projection.

### 16.4 Application

```text
DRAFT → READY → SUBMITTED → ASSESSMENT → INTERVIEW → OFFER
                    └──────→ REJECTED
DRAFT | READY | SUBMITTED | ASSESSMENT | INTERVIEW → WITHDRAWN
```

## 17. ERD

```mermaid
erDiagram
    USERS ||--|| PROFILES : has
    USERS ||--|| JOB_PREFERENCES : has
    USERS ||--o{ EDUCATIONS : owns
    USERS ||--o{ EXPERIENCES : owns
    USERS ||--o{ CAREER_DATA_REVISIONS : versions

    EXPERIENCES ||--o{ FACTS : contains
    EXPERIENCES ||--o{ METRICS : contains
    EXPERIENCES ||--o{ PROJECTS : contains
    EXPERIENCES ||--o{ EXPERIENCE_SKILLS : evidences
    SKILLS ||--o{ EXPERIENCE_SKILLS : classifies
    EXPERIENCES ||--o{ BULLETS : contains
    BULLETS ||--o{ BULLET_VERSIONS : expresses
    BULLET_VERSIONS ||--o{ BULLET_VERSION_EVIDENCE : cites

    USERS ||--o{ JOBS : owns
    JOBS ||--o{ JOB_REVISIONS : versions
    JOBS ||--o{ JD_ANALYSIS_REVISIONS : analyzed_by
    JOB_REVISIONS ||--o{ JD_ANALYSIS_REVISIONS : input_to
    JD_ANALYSIS_REVISIONS ||--o{ JOB_REQUIREMENTS : contains
    JD_ANALYSIS_REVISIONS ||--o{ JD_PRIORITY_DIMENSIONS : weights

    JOBS ||--o{ RESUME_MATCH_REVISIONS : matched_by
    JD_ANALYSIS_REVISIONS ||--o{ RESUME_MATCH_REVISIONS : input_to
    CAREER_DATA_REVISIONS ||--o{ RESUME_MATCH_REVISIONS : input_to
    RESUME_MATCH_REVISIONS ||--o{ REQUIREMENT_MATCHES : contains
    JOB_REQUIREMENTS ||--o{ REQUIREMENT_MATCHES : evaluated_by
    REQUIREMENT_MATCHES ||--o{ REQUIREMENT_MATCH_EVIDENCE : cites

    USERS ||--o{ RESUMES : owns
    RESUMES ||--o{ RESUME_REVISIONS : versions
    RESUME_REVISIONS ||--o{ RESUME_REVISION_SECTIONS : contains
    RESUME_REVISION_SECTIONS ||--o{ RESUME_REVISION_ITEMS : contains
    RESUME_REVISION_ITEMS ||--o{ RESUME_REVISION_BULLETS : contains
    BULLET_VERSIONS ||--o{ RESUME_REVISION_BULLETS : selected_by

    RESUMES ||--o{ TAILORING_RUNS : tailored_by
    TAILORING_RUNS ||--o{ TAILORING_PROPOSAL_REVISIONS : produces
    TAILORING_PROPOSAL_REVISIONS ||--o{ TAILORING_CHANGES : contains
    TAILORING_CHANGES ||--o{ TAILORING_CHANGE_DECISIONS : reviewed_by
    TAILORING_PROPOSAL_REVISIONS ||--o{ RESUME_REVISIONS : produces

    RESUME_REVISIONS ||--o{ RESUME_VALIDATIONS : validated_by
    RESUME_VALIDATIONS ||--o{ RESUME_VALIDATION_ISSUES : contains
    RESUME_REVISIONS ||--o{ RESUME_EXPORTS : exported_as

    USERS ||--o{ APPLICATIONS : owns
    JOBS ||--o{ APPLICATIONS : targets
    RESUME_REVISIONS ||--o{ APPLICATIONS : submitted_with
    APPLICATIONS ||--o{ APPLICATION_FIELDS : contains
    APPLICATION_FIELDS ||--o{ DYNAMIC_ANSWER_REVISIONS : answered_by

    USERS ||--o{ ASYNC_JOBS : runs
    USERS ||--o{ AUDIT_EVENTS : records
    USERS ||--o{ ARTIFACT_DEPENDENCIES : owns
```

## 18. Required indexes

In addition to PK and unique indexes:

- `experiences(user_id, experience_type, archived_at)`
- `facts(experience_id, verification_state, archived_at)`
- `metrics(experience_id, verification_state, archived_at)`
- `bullet_versions(bullet_id, revision_no desc)`
- `job_revisions(job_id, revision_no desc)`
- `jd_analysis_revisions(job_id, freshness, revision_no desc)`
- `job_requirements(jd_analysis_revision_id, priority, display_order)`
- `resume_match_revisions(job_id, freshness, revision_no desc)`
- `resumes(user_id, status, archived_at, updated_at desc)`
- `resume_revisions(resume_id, freshness, revision_no desc)`
- `tailoring_proposal_revisions(tailoring_run_id, freshness, revision_no desc)`
- `tailoring_changes(tailoring_proposal_revision_id, review_level, display_order)`
- `resume_validations(resume_revision_id, created_at desc)`
- `applications(user_id, status, updated_at desc)`
- `application_fields(application_id, review_state)`
- `async_jobs(user_id, status, created_at desc)`
- `audit_events(user_id, resource_type, resource_id, created_at desc)`
- `artifact_dependencies(upstream_type, upstream_revision_id)`
- `artifact_dependencies(downstream_type, downstream_revision_id)`

Text-search indexes may be added later for Experience Bank retrieval. They are not required to settle the domain schema.

## 19. Referential and tenant-safety rules

PostgreSQL FKs alone cannot guarantee all cross-table ownership rules. Every write transaction must additionally enforce:

1. All linked user-owned resources belong to the same `user_id`.
2. Evidence linked to a Bullet belongs to that Bullet's Experience and user.
3. Match evidence belongs to the Career Data Revision owner.
4. Resume target Job belongs to the Resume owner.
5. Application Job and Resume belong to the Application owner.
6. Revision numbers increase monotonically under a per-entity transaction lock.
7. `current_revision_id` points to a CURRENT revision of the same stable entity.
8. Polymorphic evidence references resolve to an existing allowed table.

Production should enforce tenant isolation with PostgreSQL row-level security in addition to service authorization.

## 20. Open schema decisions before implementation

These are database implementation questions, not requests to expand product scope:

1. Whether evidence polymorphism uses the documented typed reference plus triggers, or four concrete join tables everywhere.
2. Whether Resume section/item snapshots remain normalized as above or are additionally cached as rendered JSON for read performance.
3. Whether Career Data Revision begins as a monotonic token plus audit trail, or a full immutable aggregate snapshot.
4. Which encrypted-field mechanism and key management system protects sensitive Profile and Application values.
5. Whether stale propagation runs synchronously in the mutation transaction or through a durable outbox worker.

Recommended MVP defaults:

- Use concrete join tables for core Bullet evidence and typed polymorphic references for generic audit/dependency edges.
- Keep normalized Resume revision tables; add a disposable render cache later.
- Use monotonic Career Data Revision plus immutable entity history, not full snapshots.
- Encrypt sensitive values at the application layer with managed keys.
- Write invalidation events to an outbox in the same transaction and process propagation idempotently.

## 21. Domain Model completion criteria

This schema is ready to move into TypeScript types only after review confirms:

- entity names and field meanings;
- enum values and legal state transitions;
- immutable versus mutable boundaries;
- Evidence Coverage formula;
- SAFE / REVIEW_REQUIRED / BLOCKED constraints;
- revision parent and upstream relationships;
- stale propagation matrix;
- export blocking rules;
- tenant and sensitive-data rules.

No migration or business code should be generated before those points are accepted.
