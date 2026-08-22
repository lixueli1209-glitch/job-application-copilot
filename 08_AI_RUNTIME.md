# Job Application Copilot — AI Runtime V0.1

Status: Core runtime implemented  
Scope: provider-neutral orchestration and domain enforcement; no HTTP API, database adapter, or UI

## 1. Implemented chain

```text
Load Job Revision
↓
Run JD Analysis
↓
Validate structured output
↓
Persist JD Analysis + Requirements through repository port
↓
Load Career Data Revision and evidence
↓
Run Resume Match
↓
Validate requirement-level evidence mappings
↓
Persist Resume Match
↓
Load current Base Resume Revision
↓
Create Tailoring Run
↓
Run Resume Tailoring
↓
Validate Proposal structure
↓
Run Evidence Validation
↓
Persist Proposal and Changes
↓
Accept / Reject / Correct / Remove
↓
Create new Bullet Versions when required
↓
Atomically create a new Resume Revision through repository port
```

## 2. Runtime files

```text
src/runtime/
├── errors.ts
├── index.ts
├── ports.ts
├── prompts.ts
├── review.ts
├── runtime.ts
├── runtime.test.ts
└── skills.ts
```

## 3. Runtime boundaries

### `StructuredModel`

Provider-neutral model port. It receives:

- schema name
- Zod schema
- system prompt
- structured input
- ID-only metadata

The provider returns `unknown`. Skill runners always parse the result again with the canonical Zod schema. A provider adapter cannot bypass domain validation.

No OpenAI-, Anthropic-, or other provider-specific SDK is included yet.

### `AiRuntimeRepository`

Persistence and transaction port. It owns:

- loading exact immutable revisions;
- persisting parsed artifacts;
- assigning IDs and revision numbers;
- tenant checks;
- optimistic concurrency;
- dependency edges and stale propagation;
- atomic application of proposal decisions;
- audit/outbox records.

The current runtime never directly mutates storage.

## 4. Skill runners

### JD Analysis

Input contains only the selected Job Revision. Output must pass `jdAnalysisOutputSchema`, including requirement and dimension weights totaling 1.

### Resume Match

Input contains the exact JD Analysis, Career Data Revision, evidence snapshot, and optional Resume Revision. Match output must cite typed Evidence References for every supported requirement.

### Resume Tailoring

Input contains exact upstream revisions. Output classifies every change as SAFE, REVIEW_REQUIRED, or BLOCKED and must cite evidence for every new Bullet Version.

### Evidence Validation

Runs after tailoring and before Proposal persistence. Unsupported claims must be represented by BLOCKED changes. The validator does not rewrite content.

## 5. Provenance and revision checks

Before tailoring, the runtime verifies:

- JD Analysis is CURRENT;
- Resume Match is CURRENT;
- Base Resume Revision is CURRENT;
- JD Analysis references the selected Job Revision;
- Resume Match references the selected JD Analysis;
- Resume Match references the selected Career Data Revision.

Mismatch throws `REVISION_MISMATCH`. Stale input throws `ARTIFACT_STALE`.

The repository remains responsible for rechecking these rules inside persistence transactions to prevent time-of-check/time-of-use races.

## 6. Proposal decisions

Allowed transitions:

```text
SAFE            → ACCEPTED | REJECTED
REVIEW_REQUIRED → ACCEPTED | REJECTED | CORRECTED
BLOCKED         → REJECTED | CORRECTED | REMOVED
```

Runtime rules:

- a decision may reference only a change in the selected Proposal;
- a change may appear only once per apply command;
- BLOCKED cannot be accepted;
- CORRECTED requires corrected Bullet content;
- REWRITE, ADD_VERSION, or CORRECTED creates a new Bullet Version request;
- a new Bullet Version requires evidence;
- applying against a stale Base Resume Revision fails;
- repository application is one atomic transaction.

No existing Bullet Version or Resume Revision is overwritten.

## 7. Prompt safety boundary

Runtime prompts restate the locked rules:

- facts are immutable;
- evidence cannot be invented;
- metrics, skills, ownership, scope, and causality require support;
- material changes require explicit review;
- unsupported changes are BLOCKED;
- Evidence Coverage, Evidence Strength, and Resume Alignment stay separate.

Prompts are not treated as sufficient enforcement. Zod validation, runtime invariants, and persistence constraints remain authoritative.

## 8. Sensitive-data behavior

The evidence serializer exposes career evidence required for matching and tailoring. It does not include Profile sensitive fields, ID numbers, salary, birth date, application answers, or encrypted values.

Model metadata contains revision IDs only and must not be copied into analytics with raw content.

## 9. Verification

The codebase currently passes:

```text
TypeScript strict typecheck
3 Runtime tests
```

Tests cover:

1. malformed AI output is rejected before persistence;
2. the full fake-model chain runs through analysis, match, tailoring, validation, proposal persistence, acceptance, Bullet Version creation request, and new Resume Revision;
3. BLOCKED changes cannot be accepted.

The end-to-end test uses an injected deterministic model and in-memory repository adapter. It makes no external model call and writes no database data.

## 10. Deliberately not implemented

- PostgreSQL migrations or repository adapter
- outbox worker and stale propagation worker
- provider-specific structured-output adapter
- HTTP API handlers
- authentication and authorization middleware
- background-job queue
- export rendering
- Web App UI
- browser extension

These are subsequent engineering layers, not omitted domain behavior.

## 11. Next implementation boundary

To run against real infrastructure, the next backend slice should implement:

1. PostgreSQL migrations from `06_DATABASE_SCHEMA.md`;
2. `AiRuntimeRepository` with atomic revision/audit/outbox transactions;
3. one provider adapter for `StructuredModel`;
4. async job execution and retry;
5. thin API handlers matching `specs/06_API_CONTRACT_V0.1.md`.

The Runtime orchestration and domain rules should remain provider- and transport-independent.
