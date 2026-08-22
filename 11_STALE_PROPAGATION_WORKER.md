# Job Application Copilot — Stale Propagation Worker V0.1

Status: Implemented and integration-tested

## Deliverables

```text
migrations/002_outbox_worker.sql
src/db/outbox.ts
src/workers/stale-propagation.ts
src/workers/stale-propagation.test.ts
```

## Event contract

Revision writers enqueue:

```json
{
  "upstream_type": "JD_ANALYSIS_REVISION",
  "superseded_revision_id": "uuid",
  "replacement_revision_id": "uuid-or-null",
  "reason": "A newer JD Analysis Revision was created"
}
```

Event type:

```text
artifact.upstream_revised
```

Payloads are strictly validated with Zod.

## Worker behavior

1. Claims one eligible event with `FOR UPDATE SKIP LOCKED`.
2. Records worker ID, lock time, and attempt number.
3. Reclaims abandoned locks after the configured timeout.
4. Traverses `artifact_dependencies` with a recursive CTE.
5. Marks CURRENT descendants STALE.
6. Preserves already OUTDATED or STALE history.
7. Writes a system Audit Event with affected count.
8. Marks the Outbox event processed.
9. On failure, releases the lock and schedules exponential retry.
10. Marks exhausted events dead-lettered.

The worker filters only `artifact.upstream_revised`. Other Outbox event types remain pending for their own future consumers.

## Supported freshness artifacts

- JD Analysis Revision
- Resume Match Revision
- Tailoring Proposal Revision
- Resume Revision
- Dynamic Answer Revision

Stable entities and raw upstream revisions are not deleted or rewritten.

## Repository integration

Revision writers now enqueue invalidation in the same transaction when they supersede:

- JD Analysis Revision
- Resume Match Revision
- Tailoring Proposal Revision
- Resume Revision

The Outbox event cannot be lost if the new revision commits, and cannot exist if the revision transaction rolls back.

Future Job Revision and Career Data mutation repositories must call the same `enqueueStalePropagation` helper.

## Verified chain

The integration test creates:

```text
JD Analysis (OUTDATED)
        ↓
Resume Match (CURRENT)
        ↓
Tailoring Proposal (CURRENT)
        ↓
Resume Revision (CURRENT)
```

After processing the JD Analysis revision event:

```text
Resume Match        → STALE
Tailoring Proposal  → STALE
Resume Revision     → STALE
```

The same event is not processed twice, and an unrelated Outbox event remains untouched.

## Verification

```text
TypeScript strict typecheck: passed
Test files: 4 passed
Tests: 7 passed
```

## Next backend slice

Implement the general async job runner for:

- JD Analysis
- Experience Match
- Resume Tailoring
- Evidence Validation
- Resume Export
- Dynamic Answer

It should reuse the same claim/lease/retry/dead-letter principles, then invoke the already implemented AI Runtime.
