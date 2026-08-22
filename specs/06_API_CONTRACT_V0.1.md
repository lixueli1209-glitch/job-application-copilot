# Job Application Copilot — API Contract V0.1

Status: Draft for review  
Scope: JD Workspace + Resume Editor  
Base path: `/api/v1`

## 1. Contract principles

1. Career Database remains the factual Source of Truth.
2. AI actions are asynchronous jobs and produce inspectable artifacts.
3. Resume tailoring produces a proposal; it never silently overwrites a resume.
4. Every generated claim carries evidence references and a verification status.
5. Mutations use optimistic concurrency through `version`.
6. All list ordering is explicit and persisted with `display_order`.
7. Deleting a resume item removes it from that resume only; it never deletes source evidence.

## 2. Shared conventions

### 2.1 IDs and timestamps

- IDs are opaque strings, represented as UUIDs in examples.
- Timestamps use ISO 8601 UTC.
- Dates without time use `YYYY-MM-DD`.

### 2.2 Response envelope

Successful single-resource response:

```json
{
  "data": {},
  "meta": {
    "request_id": "req_123"
  }
}
```

Error response:

```json
{
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "The resume has changed since it was opened.",
    "details": {},
    "retryable": false
  },
  "meta": {
    "request_id": "req_123"
  }
}
```

### 2.3 Async job

```ts
type AsyncJobStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";

interface AsyncJob<T = unknown> {
  job_id: string;
  type: "jd_analysis" | "experience_match" | "resume_tailoring" | "resume_export";
  status: AsyncJobStatus;
  progress: number; // 0..100
  stage?: string;
  result?: T;
  error?: ApiError;
  created_at: string;
  updated_at: string;
}
```

Polling: `GET /jobs/{job_id}`. MVP may poll every 1.5 seconds while visible. Stop on terminal state or after 2 minutes and expose manual retry.

## 3. Shared domain types

```ts
type RequirementPriority = "critical" | "important" | "supporting";
type MatchStrength = "strong" | "partial" | "unsupported";
type EvidenceType = "fact" | "metric" | "project" | "skill";
type ChangeType = "KEEP" | "REMOVE" | "REORDER" | "REWRITE" | "ADD_VERSION";
type ChangeReviewLevel = "SAFE" | "REVIEW_REQUIRED" | "BLOCKED";
type VerificationStatus = "verified" | "needs_review" | "unsupported";

interface EvidenceRef {
  evidence_type: EvidenceType;
  evidence_id: string;
  label: string;
  verified: boolean;
  experience_id: string;
}

interface JobRequirement {
  requirement_id: string;
  category: "responsibility" | "must_have" | "nice_to_have";
  text: string;
  normalized_label?: string;
  priority: RequirementPriority;
  weight: number; // 0..1; all requirement weights total 1
  skills: string[];
  tools: string[];
  source_span?: { start: number; end: number };
}

interface RequirementMatch {
  requirement_id: string;
  strength: MatchStrength;
  score: number; // 0..1
  evidence_refs: EvidenceRef[];
  explanation: string;
  recommended_bullet_ids: string[];
  warnings: string[];
}

interface MatchMetrics {
  evidence_coverage: number; // 0..100, weighted requirement coverage
  evidence_strength: number; // 0..100, quality of supporting evidence
  resume_alignment?: number; // 0..100, only when a resume revision is evaluated
}
```

## 4. JD Workspace resources

### 4.1 Job summary

```ts
interface Job {
  job_id: string;
  company: string;
  position: string;
  location?: string;
  source?: string;
  url?: string;
  jd_raw: string;
  language?: string;
  analysis_status: "not_started" | "queued" | "running" | "ready" | "failed" | "stale";
  latest_analysis_id?: string;
  version: number;
  created_at: string;
  updated_at: string;
}
```

### 4.2 Create or capture job

`POST /jobs`

```json
{
  "company": "Example Co.",
  "position": "Growth Operations Intern",
  "location": "Shanghai",
  "source": "company_site",
  "url": "https://example.com/jobs/123",
  "jd_raw": "...",
  "capture_context": {
    "page_title": "...",
    "captured_by": "extension"
  }
}
```

Returns `201 Job`. If the same canonical URL already exists, returns `409 JOB_ALREADY_EXISTS` with the existing `job_id`.

### 4.3 Read and update job

- `GET /jobs/{job_id}`
- `PATCH /jobs/{job_id}`

Patch request:

```json
{
  "version": 3,
  "company": "Example Co.",
  "position": "Growth Operations Intern",
  "location": "Shanghai",
  "jd_raw": "updated JD"
}
```

Changing `jd_raw` marks the existing analysis and match as `stale`. The UI must not present stale scores as current.

### 4.4 Start JD analysis

`POST /jobs/{job_id}/analyses`

```json
{
  "job_version": 3,
  "language": "en",
  "force": false
}
```

Returns `202 AsyncJob<{ analysis_id: string }>`.

Idempotency: repeated requests with the same `job_version` return the active or completed analysis unless `force=true`.

### 4.5 Read JD analysis

`GET /jobs/{job_id}/analyses/latest`

```ts
interface JDAnalysis {
  analysis_id: string;
  job_id: string;
  job_version: number;
  status: "ready" | "stale";
  summary: string;
  seniority?: string;
  role_archetype?: string;
  industries: string[];
  keywords: string[];
  priority_dimensions: Array<{
    dimension: string;
    weight: number;
  }>;
  requirements: JobRequirement[];
  created_at: string;
}
```

### 4.6 Correct analysis

`PATCH /job-analyses/{analysis_id}`

```json
{
  "operations": [
    {
      "op": "replace",
      "path": "/requirements/req_1/priority",
      "value": "critical"
    },
    {
      "op": "replace",
      "path": "/requirements/req_1/text",
      "value": "Own creator operations"
    }
  ]
}
```

Allowed in MVP: requirement text, category, priority, normalized label; add/remove requirement; keywords. Corrections create a new immutable analysis revision and mark the current match stale.

### 4.7 Start experience matching

`POST /jobs/{job_id}/matches`

```json
{
  "analysis_id": "analysis_123",
  "career_data_revision": "cdr_456",
  "force": false
}
```

Returns `202 AsyncJob<{ match_id: string }>`.

### 4.8 Read match result

`GET /jobs/{job_id}/matches/latest`

```ts
interface ResumeMatch {
  match_id: string;
  job_id: string;
  analysis_id: string;
  career_data_revision: string;
  status: "ready" | "stale";
  metrics: MatchMetrics;
  coverage: {
    critical: { matched: number; total: number };
    important: { matched: number; total: number };
    supporting: { matched: number; total: number };
  };
  requirement_matches: RequirementMatch[];
  matched_skills: string[];
  missing_skills: string[];
  recommended_experience_ids: string[];
  warnings: string[];
  created_at: string;
}
```

`evidence_coverage` equals the sum of weights for requirements supported by valid evidence divided by the sum of all requirement weights. Evidence Coverage, Evidence Strength, and Resume Alignment remain separate metrics. None is an ATS prediction or pass probability.

### 4.9 Evidence detail

`GET /evidence/{evidence_type}/{evidence_id}`

Returns the source entity, its experience context, verification state, and dependent bullet versions. Used by the evidence drawer in both pages.

## 5. Resume Editor resources

### 5.1 Resume detail

`GET /resumes/{resume_id}`

```ts
interface ResumeDocument {
  resume_id: string;
  name: string;
  language: string;
  target_role?: string;
  target_job_id?: string;
  template_id: string;
  status: "draft" | "ready" | "exporting";
  version: number;
  sections: ResumeSection[];
  validation: ResumeValidation;
  created_at: string;
  updated_at: string;
}

interface ResumeSection {
  section_id: string;
  type: "profile" | "education" | "experience" | "skills" | "custom";
  title: string;
  display_order: number;
  visible: boolean;
  items: ResumeItem[];
}

interface ResumeItem {
  resume_item_id: string;
  source_type: "profile" | "education" | "experience" | "custom";
  source_id?: string;
  display_order: number;
  visible: boolean;
  display_fields: Record<string, string>;
  bullets: ResumeBullet[];
}

interface ResumeBullet {
  resume_bullet_id: string;
  bullet_id: string;
  bullet_version_id: string;
  text: string;
  display_order: number;
  change_type?: ChangeType;
  verification_status: VerificationStatus;
  evidence_refs: EvidenceRef[];
  matched_requirement_ids: string[];
}

interface ResumeValidation {
  unsupported_claim_count: number;
  needs_review_count: number;
  estimated_pages: number;
  overflow: boolean;
  issues: Array<{
    code: string;
    severity: "error" | "warning" | "info";
    message: string;
    target_id?: string;
  }>;
}
```

### 5.2 Create resume

`POST /resumes`

```json
{
  "name": "Example Co. — Growth Operations",
  "language": "en",
  "target_role": "Growth Operations Intern",
  "target_job_id": "job_123",
  "template_id": "classic_1",
  "base_resume_id": "resume_master"
}
```

Returns `201 ResumeDocument`. Creating from a base resume copies composition references; it does not copy facts.

### 5.3 Start tailoring proposal

`POST /resumes/{resume_id}/tailoring-proposals`

```json
{
  "resume_version": 1,
  "job_id": "job_123",
  "analysis_id": "analysis_123",
  "match_id": "match_123",
  "preferences": {
    "target_pages": 1,
    "language": "en",
    "tone": "concise",
    "include_experience_ids": [],
    "exclude_experience_ids": []
  }
}
```

Returns `202 AsyncJob<{ proposal_id: string }>`.

### 5.4 Tailoring proposal

`GET /tailoring-proposals/{proposal_id}`

```ts
interface TailoringProposal {
  proposal_id: string;
  resume_id: string;
  base_resume_version: number;
  job_id: string;
  status: "ready" | "stale";
  summary: {
    keep: number;
    remove: number;
    reorder: number;
    rewrite: number;
    add_version: number;
  };
  changes: TailoringChange[];
  warnings: string[];
  projected_validation: ResumeValidation;
}

interface TailoringChange {
  change_id: string;
  change_type: ChangeType;
  review_level: ChangeReviewLevel;
  target_type: "section" | "resume_item" | "resume_bullet";
  target_id?: string;
  original?: { text?: string; display_order?: number; visible?: boolean };
  proposed: { text?: string; display_order?: number; visible?: boolean };
  reason: string;
  matched_requirement_ids: string[];
  evidence_refs: EvidenceRef[];
  verification_status: VerificationStatus;
}
```

Review behavior:

- `SAFE`: individually or batch acceptable.
- `REVIEW_REQUIRED`: must be accepted individually.
- `BLOCKED`: cannot be accepted; it must be corrected, regenerated, or removed.

### 5.5 Accept or reject proposal changes

`POST /tailoring-proposals/{proposal_id}/apply`

```json
{
  "resume_version": 1,
  "decisions": [
    { "change_id": "chg_1", "decision": "accept" },
    { "change_id": "chg_2", "decision": "reject" }
  ]
}
```

Returns the updated `ResumeDocument`. Unspecified changes remain pending. `accept_all_safe=true` applies only to `SAFE` changes. `REVIEW_REQUIRED` changes require individual decisions. `BLOCKED` changes cannot be accepted.

### 5.6 Patch resume composition

`PATCH /resumes/{resume_id}`

```json
{
  "version": 4,
  "operations": [
    {
      "op": "replace",
      "path": "/name",
      "value": "Example Co. — Growth Ops"
    },
    {
      "op": "move",
      "path": "/sections/experience/items/item_2",
      "after_id": "item_5"
    },
    {
      "op": "replace",
      "path": "/resume_bullets/rb_1/bullet_version_id",
      "value": "bv_9"
    }
  ]
}
```

Supported operations: rename resume, change template, show/hide/reorder sections and items, add/remove source-backed items, select a Bullet Version, reorder bullets. A free-text bullet edit uses the endpoint below.

### 5.7 Create a Bullet Version from an edit

`POST /bullets/{bullet_id}/versions`

```json
{
  "text": "Owned creator operations for the Malaysia market...",
  "language": "en",
  "target_role": "Growth Operations Intern",
  "target_job_id": "job_123",
  "source_fact_ids": ["fact_1"],
  "source_metric_ids": ["metric_1"],
  "source_project_ids": [],
  "created_by": "user"
}
```

The server verifies references and returns the new Bullet Version with `verification_status`. It does not mutate FACT, METRIC, PROJECT, or SKILL.

### 5.8 Ask AI to rewrite one bullet

`POST /bullets/{bullet_id}/rewrite-proposals`

```json
{
  "current_bullet_version_id": "bv_1",
  "job_id": "job_123",
  "requirement_ids": ["req_1"],
  "instruction": "Shorten and emphasize creator operations",
  "max_variants": 3
}
```

Returns `202 AsyncJob<{ variants: BulletVersionCandidate[] }>`.

Each candidate contains text, evidence refs, matched requirements, explanation, and verification status. Selecting a candidate creates a persisted Bullet Version and updates the resume through an explicit user action.

### 5.9 Validate resume

`POST /resumes/{resume_id}/validations`

```json
{
  "resume_version": 5,
  "checks": ["evidence", "metrics", "skills", "layout"]
}
```

Returns `200 ResumeValidation` for fast validation or `202 AsyncJob` if layout rendering is asynchronous.

Export is blocked when `unsupported_claim_count > 0` or an active change/revision is `BLOCKED`. Genuine skill gaps, uncovered requirements, and low Evidence Coverage do not block export. Warnings can be acknowledged but remain in the audit record.

### 5.10 Preview and export

- `GET /resumes/{resume_id}/preview?version=5&format=html`
- `POST /resumes/{resume_id}/exports`

```json
{
  "resume_version": 5,
  "format": "pdf",
  "acknowledged_warning_codes": []
}
```

Returns `202 AsyncJob<{ download_url: string; expires_at: string }>`.

## 6. Revision and conflict behavior

- Every accepted mutation increments `version`.
- Stale writes return `409 VERSION_CONFLICT` with `latest_version`.
- The UI preserves unsaved local text, fetches the latest resource, and offers “Compare changes” or “Reload”.
- Proposal application fails with `409 PROPOSAL_STALE` if the base resume changed. The user can regenerate the proposal against the current version.
- Job/JD, analysis, relevant Career Data, match, proposal, and resume revisions record their upstream revision IDs.
- An upstream revision change marks dependent artifacts `stale`; it never deletes them.
- Stale artifacts remain readable but cannot be treated as the current validated/exportable result.
- Undo is a new compensating mutation; history is never destructively rewritten.

## 7. Error codes required by the UI

| Code | HTTP | UI behavior |
|---|---:|---|
| `VALIDATION_ERROR` | 400 | Mark affected fields inline |
| `JOB_ALREADY_EXISTS` | 409 | Offer to open existing job |
| `VERSION_CONFLICT` | 409 | Preserve draft and open comparison dialog |
| `ANALYSIS_STALE` | 409 | Prompt to re-run analysis |
| `MATCH_STALE` | 409 | Prompt to refresh evidence matching |
| `PROPOSAL_STALE` | 409 | Regenerate tailoring proposal |
| `UNSUPPORTED_CLAIM` | 422 | Block accept/export and open evidence drawer |
| `EVIDENCE_NOT_FOUND` | 422 | Remove invalid reference or restore source evidence |
| `AI_JOB_FAILED` | 500 | Keep current data; allow retry |
| `RATE_LIMITED` | 429 | Show retry time without losing work |

## 8. Audit events

Minimum events:

- `job.created`
- `job.updated`
- `jd_analysis.generated`
- `jd_analysis.corrected`
- `resume_match.generated`
- `tailoring_proposal.generated`
- `tailoring_change.accepted`
- `tailoring_change.rejected`
- `bullet_version.created`
- `resume.updated`
- `resume.validated`
- `resume.exported`

Each event stores actor, resource IDs, resource version, timestamp, and AI model/run metadata when applicable.

## 9. Recommended schema additions

The current conceptual model should add these implementation-level entities before database design:

1. `JOB_REQUIREMENT` — normalized, addressable requirements.
2. `REQUIREMENT_MATCH` — requirement-level evidence mapping.
3. `TAILORING_PROPOSAL` and `TAILORING_CHANGE` — reviewable AI changes.
4. `RESUME_REVISION` — immutable content, parent revision, upstream revision IDs, and audit metadata.
5. `ASYNC_JOB` — durable AI/export job state.
6. `RESUME_VALIDATION` — evidence and layout validation results.
7. `CAREER_DATA_REVISION` and `ARTIFACT_DEPENDENCY` — dependency invalidation and stale-state propagation.

These additions do not alter the confirmed FACT → BULLET → BULLET VERSION → RESUME dependency direction.
