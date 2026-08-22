# Job Application Copilot — Data Model V0.1

## 1. Core Schema

```text
USER
│
├── PROFILE
│
├── EDUCATION
│
├── EXPERIENCE
│    ├── FACT
│    ├── METRIC
│    ├── PROJECT
│    ├── SKILL
│    └── BULLET
│         └── BULLET VERSION
│
├── RESUME
│    └── SELECTED BULLET VERSION
│
├── JOB
│    ├── JD
│    ├── JD ANALYSIS
│    └── RESUME MATCH
│
└── APPLICATION
     ├── SELECTED RESUME
     ├── APPLICATION FIELDS
     └── DYNAMIC ANSWERS
```

## 2. USER

Represents one product user.

Primary relations:

```text
USER 1:N EDUCATION
USER 1:N EXPERIENCE
USER 1:N RESUME
USER 1:N JOB
USER 1:N APPLICATION
```

## 3. PROFILE

Suggested fields:

- first_name
- last_name
- preferred_name
- phone
- email
- location
- gender
- date_of_birth
- work_status
- highest_degree
- current_company
- id_type
- id_number
- linkedin_url
- github_url
- portfolio_url
- personal_website

## 4. JOB PREFERENCE

Fields:

- current_salary
- expected_salary
- expected_locations
- target_roles
- target_industries
- employment_type
- available_date

## 5. EDUCATION

Fields:

- education_id
- user_id
- school
- degree
- major
- start_date
- end_date
- gpa
- ranking
- location
- courses
- honors

## 6. EXPERIENCE

Fields:

- experience_id
- user_id
- experience_type
- organization
- position
- location
- start_date
- end_date
- summary

Allowed `experience_type`:

- WORK
- INTERNSHIP
- PROJECT
- CAMPUS
- RESEARCH
- VOLUNTEER
- COMPETITION

## 7. FACT

FACT is immutable evidence.

Fields:

- fact_id
- experience_id
- fact_type
- content
- source
- verified
- created_at

Possible `fact_type`:

- responsibility
- achievement
- action
- ownership
- scope
- collaboration
- problem
- solution

## 8. METRIC

Fields:

- metric_id
- experience_id
- metric_name
- value
- unit
- period
- context
- source
- verified

Examples:

- GMV
- ROI
- CTR
- CVR
- AOV
- Revenue
- Users
- Views
- Conversion Rate
- Growth Rate

## 9. PROJECT

Fields:

- project_id
- experience_id
- name
- role
- start_date
- end_date
- description

Relations:

```text
PROJECT N:M FACT
PROJECT N:M METRIC
PROJECT N:M SKILL
```

## 10. SKILL

Fields:

- skill_id
- name
- category

Categories:

- functional
- technical
- tool
- industry
- soft_skill
- language

Skill evidence should be traceable.

`EXPERIENCE_SKILL`:

- experience_id
- skill_id
- evidence_type
- evidence_id
- confidence

## 11. BULLET

A Bullet represents a semantic resume point.

Fields:

- bullet_id
- experience_id

Relations:

```text
BULLET N:M FACT
BULLET N:M METRIC
BULLET N:M PROJECT
BULLET N:M SKILL
```

## 12. BULLET VERSION

Represents one expression of a Bullet.

Fields:

- bullet_version_id
- bullet_id
- text
- language
- target_role
- target_function
- keywords
- created_by
- created_at

Important:

Every Bullet Version must retain evidence references:

- source_fact_ids
- source_metric_ids
- source_project_ids

## 13. RESUME

Fields:

- resume_id
- user_id
- name
- language
- target_role
- target_job_id
- template_id
- created_at

`RESUME_ITEM`:

- resume_item_id
- resume_id
- experience_id
- display_order

`RESUME_BULLET`:

- resume_item_id
- bullet_version_id
- display_order

## 14. JOB

Fields:

- job_id
- user_id
- company
- position
- location
- source
- url
- jd_raw
- created_at

## 15. JD ANALYSIS

Fields:

- job_analysis_id
- job_id
- responsibilities
- must_have
- nice_to_have
- skills
- tools
- keywords
- industries
- seniority
- role_archetype
- priority_dimensions

Priority dimension format:

```json
{
  "dimension": "Data Analysis",
  "weight": 0.28
}
```

## 16. RESUME MATCH

Fields:

- match_id
- job_id
- overall_score
- matched_skills
- missing_skills
- recommended_experiences
- recommended_bullets
- rewrite_needed

Future versions should preferably store requirement-level matching rather than only one aggregate score.

## 17. APPLICATION

Fields:

- application_id
- user_id
- job_id
- resume_id
- platform
- status
- created_at
- submitted_at

Status:

- draft
- ready
- submitted
- assessment
- interview
- offer
- rejected
- withdrawn

## 18. APPLICATION FIELD

Fields:

- field_id
- application_id
- label
- field_type
- semantic_type
- required
- options
- mapped_source
- confidence
- value

Example:

```text
label:
Highest Degree

semantic_type:
education.highest_degree
```

## 19. DYNAMIC ANSWER

Fields:

- answer_id
- application_id
- question
- question_type
- answer
- source_fact_ids
- source_project_ids
- job_context_ids
- generated_by
- user_edited

## 20. Fundamental Data Rule

The dependency direction must remain:

```text
FACT
↓
BULLET
↓
BULLET VERSION
↓
RESUME
↓
APPLICATION
```

Never reverse this relationship.

A Resume must not become the factual source of truth.
