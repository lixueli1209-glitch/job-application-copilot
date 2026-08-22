# Job Application Copilot — PostgreSQL Foundation V0.1

Status: Initial migration implemented and executed  
Scope: Database schema foundation; Repository adapter is the next slice

## Deliverables

```text
migrations/001_core_domain.sql
src/db/migrations.ts
src/db/migrations.test.ts
```

## Implemented

- All domain enums from `06_DATABASE_SCHEMA.md`
- Profile, preferences, and Education
- Experience, Fact, Metric, Project, Skill, and evidence joins
- Bullet and immutable Bullet Version provenance
- Career Data Revision
- Job and immutable Job Revision
- JD Analysis, priority dimensions, and requirements
- Resume Match and requirement-level evidence mapping
- Resume and normalized immutable Resume Revision composition
- Tailoring Run, immutable Proposal, changes, evidence, and decisions
- Resume Validation and Export records
- Application, fields, and immutable Dynamic Answers
- Async Jobs
- Artifact Dependencies
- Audit Events
- Durable Outbox Events
- Required indexes and core relational checks

## Database-enforced hard rules

- Scores, confidence, and weights remain within `0..1`.
- Revision and display-order values are positive/nonnegative.
- Metric has exactly one numeric or text value.
- Date ranges cannot end before they start.
- Tailoring change review level and verification status remain compatible.
- A trigger prevents inserting `ACCEPTED` for a BLOCKED Tailoring Change.
- Core revision uniqueness is enforced per stable parent entity.
- Historical revision rows are linked rather than overwritten.

## Portability choice

Case-insensitive uniqueness uses functional indexes such as `lower(primary_email)` and `lower(canonical_name)` instead of requiring the `citext` extension. This keeps the migration executable on standard PostgreSQL-compatible environments without weakening uniqueness semantics.

## Verification

The migration is executed in tests using PGlite, an embedded PostgreSQL runtime.

Verified behavior:

1. The complete migration applies successfully.
2. Required domain tables exist.
3. The database rejects BLOCKED change acceptance.
4. Existing Runtime tests still pass.
5. TypeScript strict typecheck passes.

Current test result:

```text
2 test files passed
5 tests passed
```

## Next slice

Implement `PostgresAiRuntimeRepository` against these normalized tables with:

- exact revision loading;
- transaction-scoped revision-number allocation;
- normalized persistence for Analysis, Match, Proposal, and evidence joins;
- atomic Proposal application;
- Audit Event and Outbox Event writes in the same transaction;
- optimistic conflict detection;
- dependency-edge creation;
- no shadow JSON artifact store.
