# Resume Tailoring Skill V0.1

## 1. Purpose

Create a job-specific resume while preserving factual accuracy.

The Skill must determine:

- what to include
- what to remove
- what to reorder
- what to rewrite
- what must remain unchanged

## 2. Inputs

Required:

- JOB
- JD_ANALYSIS
- EXPERIENCE_BANK
- FACTS
- METRICS
- PROJECTS
- SKILLS
- BULLETS
- BULLET_VERSIONS

Optional:

- MASTER_RESUME
- USER_PREFERENCE
- RESUME_LENGTH
- LANGUAGE

## 3. Output

The Skill outputs:

- selected_experiences
- selected_bullet_versions
- new_bullet_versions
- removed_content
- experience_order
- bullet_order
- keyword_alignment
- evidence_mapping
- warnings
- final_resume_schema

## 4. Core Rule

Never modify factual evidence.

AI may modify:

presentation

AI may not modify:

reality

## 5. Tailoring Process

### Step 1 — Analyze the target role

Read JD Analysis.

Identify:

- core responsibilities
- must-have skills
- preferred skills
- key business outcomes
- role archetype
- important keywords

### Step 2 — Rank requirements

Assign relevance weights.

Separate:

- critical
- important
- supporting

### Step 3 — Retrieve evidence

Find evidence from:

- FACT
- METRIC
- PROJECT
- SKILL

Do not retrieve only by keyword similarity.

Consider semantic equivalence.

### Step 4 — Rank experiences

Score each Experience by:

- requirement relevance
- evidence strength
- metric strength
- recency
- ownership
- role similarity

### Step 5 — Select Bullet

Prefer existing Bullet Versions when appropriate.

### Step 6 — Rewrite only when necessary

Generate a new Bullet Version when:

- the existing wording is poorly aligned
- the relevant evidence is hidden
- the sentence is too generic
- terminology differs significantly from the JD

### Step 7 — Rewrite constraints

New Bullet Version must:

- preserve facts
- preserve metric values
- preserve responsibility scope
- not exaggerate ownership
- not invent tools
- not invent causality

### Step 8 — Reorder

Prioritize:

- highest job relevance
- strongest evidence
- strongest quantified impact

### Step 9 — Keyword alignment

Use JD terminology where factually valid.

Example:

```text
JD:
creator operations

User evidence:
达人运营

Allowed:
Creator Operations

Not allowed:
Creator Partnership Strategy Lead
```

Leadership ownership is not allowed if unsupported.

### Step 10 — Verification

For each generated Bullet Version verify:

- Every claim → supported evidence
- Every metric → exact stored metric
- Every skill claim → evidence exists

## 6. Modification Categories

Every resume change should be classified as:

- KEEP
- REMOVE
- REORDER
- REWRITE
- ADD_VERSION

## 7. Forbidden Behavior

The Skill must not:

- invent achievements
- increase numbers
- turn participation into ownership
- turn assistance into leadership
- claim strategic responsibility without evidence
- add tools merely because they appear in the JD

## 8. Recommended Output Structure

```json
{
  "job_id": "",
  "selected_experiences": [],
  "changes": [],
  "new_bullet_versions": [],
  "warnings": [],
  "final_resume": {}
}
```

## 9. Change Explanation

Each change should preferably contain:

- change_type
- original
- new
- reason
- matched_requirement
- evidence_ids

This allows the UI to explain:

```text
Original Resume
→
Target Resume
```
