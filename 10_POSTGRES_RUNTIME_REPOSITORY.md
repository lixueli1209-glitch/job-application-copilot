# Job Application Copilot — PostgreSQL AI Runtime Repository V0.1

Status: Implemented and integration-tested

## Deliverables

```text
src/db/client.ts
src/db/pglite-client.ts
src/db/postgres-runtime-repository.ts
src/db/postgres-runtime-repository.test.ts
```

## Implemented repository operations

- Load exact Job Revision
- Load normalized JD Analysis, dimensions, and Requirements
- Load Career Data Revision and evidence snapshot
- Load Resume Match and requirement-level evidence mappings
- Load normalized Resume Revision composition
- Load Tailoring Proposal, changes, requirements, and evidence
- Persist JD Analysis and normalized Requirements
- Persist Resume Match and evidence mappings
- Create Tailoring Run
- Persist immutable Tailoring Proposal and Changes
- Atomically apply Proposal decisions

## Atomic Proposal application

One transaction performs:

1. lock stable Resume;
2. verify actor ownership;
3. verify current Base Resume Revision;
4. verify Proposal was generated from that exact Resume Revision;
5. allocate the next Resume revision number;
6. mark the previous current revision OUTDATED;
7. copy normalized Section / Item / Bullet composition;
8. create accepted or corrected Bullet Versions with evidence snapshots;
9. apply accepted ADD_VERSION, REWRITE, REMOVE, and REORDER operations;
10. append Tailoring Decisions;
11. create the new immutable Resume Revision;
12. update the stable Resume current pointer;
13. insert Artifact Dependency;
14. insert Audit Event;
15. insert durable Outbox Event;
16. commit or roll back the entire unit.

Rejected changes do not alter the new composition. BLOCKED acceptance is rejected by both Runtime and database trigger.

## Revision persistence

Analysis and Match persistence:

- locks the stable parent;
- calculates the next revision number within the transaction;
- marks the former current artifact OUTDATED;
- writes normalized child rows;
- creates exact upstream dependency edges;
- writes Audit and Outbox events in the same transaction.

Proposal persistence records dependencies on:

- Job Revision
- JD Analysis Revision
- Resume Match Revision
- Career Data Revision
- Base Resume Revision

## No shadow artifact store

Analysis Requirements, Match evidence, Resume composition, Tailoring Changes, decisions, and Bullet evidence are stored in their normalized tables. JSONB is limited to fields already approved as flexible payloads:

- Tailoring preferences
- original/proposed change payloads
- validation output snapshot
- audit/outbox metadata
- Resume display/style snapshot fields

## Database adapters

`PgDatabase` provides production PostgreSQL pooling and transactions through `pg`.

`PGliteDatabase` implements the same interface for embedded PostgreSQL integration tests. Runtime and Repository code do not know which adapter is active.

## Verification

Integration testing executes the real migration and repository against PostgreSQL semantics, then persists:

```text
Job Revision
→ JD Analysis + Requirement
→ Resume Match + Evidence
→ Tailoring Run
→ Tailoring Proposal + Change
→ Accepted Decision
→ Bullet Version + Evidence
→ Resume Revision
→ Dependency + Audit + Outbox
```

Verified totals in the integration scenario:

- 1 new Bullet Version
- 1 new Resume Revision
- 9 dependency edges
- 4 Audit Events
- 4 Outbox Events

Current validation:

```text
TypeScript strict typecheck: passed
Repository integration test: passed
Full suite: 6 tests passed
```

## Next backend slice

The remaining infrastructure before HTTP APIs is:

1. idempotent Outbox/Stale propagation worker;
2. async job runner with retry and terminal states;
3. concrete StructuredModel provider adapter;
4. API handlers over the Runtime and Repository.

The next recommended item is stale propagation, because real API or model execution should not begin until upstream revision changes reliably invalidate downstream artifacts.
