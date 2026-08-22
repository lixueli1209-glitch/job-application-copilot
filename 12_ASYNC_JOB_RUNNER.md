# Job Application Copilot — Async Job Runner V0.1

Status: Implemented and integration-tested

## Deliverables

```text
migrations/003_async_job_runner.sql
src/jobs/contracts.ts
src/jobs/enqueue.ts
src/jobs/runtime-handlers.ts
src/jobs/worker.ts
src/jobs/worker.test.ts
```

## Strict job contracts

Every job command is a discriminated Zod union keyed by `job_type`. Inputs contain IDs and immutable revision references only.

Supported contracts:

- `JD_ANALYSIS`
- `EXPERIENCE_MATCH`
- `RESUME_TAILORING`
- `EVIDENCE_VALIDATION`
- `RESUME_EXPORT`
- `DYNAMIC_ANSWER`

Only the first three currently have Runtime handlers because their domain flows are implemented. Enqueuing a known but unregistered type is allowed for forward-compatible producers; a Worker without that handler terminates it as non-retryable rather than pretending it succeeded.

## Implemented Runtime handlers

```text
JD_ANALYSIS
→ AiRuntime.analyze_job
→ jd_analysis_revision_id

EXPERIENCE_MATCH
→ AiRuntime.match_experience
→ resume_match_revision_id

RESUME_TAILORING
→ AiRuntime.tailor_resume
→ tailoring_proposal_revision_id
```

Result references are strictly limited to UUID-valued records.

## Claim and lease behavior

The Worker:

1. claims one eligible job using `FOR UPDATE SKIP LOCKED`;
2. transitions it from QUEUED to RUNNING;
3. records `locked_by`, `locked_at`, and attempt number;
4. reclaims abandoned RUNNING jobs after lease timeout;
5. lets handlers report progress and heartbeat the lease;
6. verifies lease ownership before success;
7. atomically writes final result and Audit Event.

## Failure behavior

Retryable failures:

- unexpected provider/network failures;
- temporary handler errors.

Non-retryable failures:

- invalid job input or output schema;
- invalid AI output;
- stale artifact;
- revision mismatch;
- invalid or blocked decision;
- missing required evidence;
- unsupported operation;
- missing registered handler.

Retryable jobs return to QUEUED with exponential backoff. Jobs become FAILED and dead-lettered when the attempt limit is exhausted. Non-retryable failures are dead-lettered immediately.

Raw exception objects and sensitive input are not written to Audit metadata. The job row keeps a bounded safe error message and categorical error code.

## Progress semantics

- Integer `0..100`
- Nonblank stage label
- Progress update also renews the lease
- Successful jobs always end at 100 / Complete
- Retryable failures use Retry scheduled
- Terminal failures use Failed

## Verification

PostgreSQL integration tests verify:

1. successful claim, progress, heartbeat, result refs, and audit;
2. retry delay prevents immediate re-claim;
3. transient failure retries after clock advance;
4. max attempts produce FAILED + dead letter;
5. unregistered handlers fail without retry;
6. other Runtime, Repository, migration, and stale-worker tests remain green.

Current validation:

```text
TypeScript strict typecheck: passed
Test files: 5 passed
Tests: 10 passed
```

## Next backend slice

Implement one concrete `StructuredModel` adapter using schema-constrained model output, then run the first three Async Job handlers against it. The adapter must:

- preserve the canonical Zod validation gate;
- return `unknown` to the Skill runner;
- record provider/model/run metadata without logging resume or evidence content;
- distinguish retryable provider failures from invalid structured output;
- never embed persistence or domain decisions in the provider layer.
