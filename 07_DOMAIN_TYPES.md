# Job Application Copilot — TypeScript Domain Model & Validation Contract V0.1

Status: Engineering baseline  
Scope: Domain types and validation only; no persistence, API handlers, AI runtime, or UI logic

## 1. Outputs

```text
src/domain/enums.ts
src/domain/types.ts
src/domain/schemas.ts
```

The files translate `06_DATABASE_SCHEMA.md` into the shared code-level contract for database adapters, APIs, AI Skills, and the Web App.

## 2. Confirmed database implementation defaults

The five implementation decisions are confirmed:

1. Core Bullet evidence uses concrete join tables; generic audit/dependency references use typed polymorphic references.
2. Normalized Resume Revision tables are authoritative; rendered JSON is disposable cache only.
3. Career Data Revision uses a monotonic token plus immutable entity history, not a full aggregate snapshot.
4. Sensitive fields use application-layer encryption with managed keys and are excluded from logs, analytics, and default AI inputs.
5. Mutations write durable outbox events transactionally; an idempotent worker propagates stale state.

## 3. Source-of-truth hierarchy

```text
Database Schema
      ↓ exact values
enums.ts
      ↓ imported unions
types.ts
      ↓ mirrored at boundaries
schemas.ts
      ↓ parsed data
API / AI Runtime / Web App
```

`enums.ts` is the single code-level source for database enum values. Each enum is represented by:

```ts
export const CHANGE_REVIEW_LEVELS = [
  "SAFE",
  "REVIEW_REQUIRED",
  "BLOCKED",
] as const;

export type ChangeReviewLevel =
  (typeof CHANGE_REVIEW_LEVELS)[number];
```

Zod imports the same tuple:

```ts
export const changeReviewLevelSchema =
  z.enum(CHANGE_REVIEW_LEVELS);
```

No module should redefine these string literals.

## 4. Naming and serialization

- Domain and boundary fields use `snake_case`.
- Enum values use database-aligned `UPPER_SNAKE_CASE`.
- IDs are opaque UUID strings.
- PostgreSQL numeric/decimal values are serialized as decimal strings to avoid JavaScript precision loss.
- Dates are `YYYY-MM-DD` strings.
- Timestamps are ISO 8601 strings with an explicit timezone offset.
- Scores and weights use `0..1`; presentation layers may convert them to percentages.
- Nullable database fields are represented as `T | null`, not optional properties.
- Optional properties should be reserved for patch commands introduced with API handlers.

## 5. Core type coverage

### Career Database

- `User`
- `Profile`
- `JobPreference`
- `Education`
- `Experience`
- `Fact`
- `Metric`
- `Project`
- `Skill`
- `ExperienceSkill`
- `CareerDataRevision`

### Evidence and resume expression

- `EvidenceReference`
- `EvidenceReferenceDetail`
- `Bullet`
- `BulletVersion`
- `Resume`
- `ResumeRevision`
- `ResumeRevisionSection`
- `ResumeRevisionItem`
- `ResumeRevisionBullet`

### Job understanding and matching

- `Job`
- `JobRevision`
- `JDAnalysis`
- `PriorityDimension`
- `Requirement`
- `ResumeMatch`
- `RequirementMatch`
- `MatchMetrics`

### Tailoring and validation

- `TailoringRun`
- `TailoringPreferences`
- `TailoringProposal`
- `TailoringChange`
- `TailoringDecision`
- `ValidationResult`
- `ValidationIssue`
- `ResumeExport`

### Application and infrastructure

- `Application`
- `ApplicationField`
- `ApplicationFieldOption`
- `DynamicAnswer`
- `AsyncJob`
- `ArtifactDependency`
- `AuditEvent`

## 6. Unified Evidence Reference

Evidence references are a discriminated union:

```ts
type EvidenceReference =
  | { type: "FACT"; id: UUID; revision_or_hash: string }
  | { type: "METRIC"; id: UUID; revision_or_hash: string }
  | { type: "PROJECT"; id: UUID; revision_or_hash: string }
  | { type: "SKILL"; id: UUID; revision_or_hash: string };
```

`revision_or_hash` preserves the exact evidence state used by a generated artifact. An ID alone is insufficient for historical provenance.

This same union is used by:

- Bullet Versions
- Requirement Matches
- Tailoring Changes
- Validation Issues
- Dynamic Answers
- AI output schemas

## 7. Metrics remain separate

```ts
interface MatchMetrics {
  evidence_coverage: UnitInterval;
  evidence_strength: UnitInterval;
  resume_alignment: UnitInterval | null;
}
```

They must not be collapsed into `match_score` or `overall_score`.

Evidence Coverage remains:

```text
supported requirement weight / all requirement weight
```

The TypeScript layer validates the range. Calculation and evidence validity belong to the later AI Runtime/domain service.

## 8. State machines in the type layer

The following transition maps are exported from `enums.ts`:

- `APPLICATION_STATUS_TRANSITIONS`
- `ASYNC_JOB_STATUS_TRANSITIONS`
- `CHANGE_DECISION_TRANSITIONS`

`CHANGE_DECISION_TRANSITIONS` encodes:

```text
SAFE            → ACCEPTED | REJECTED
REVIEW_REQUIRED → ACCEPTED | REJECTED | CORRECTED
BLOCKED         → REJECTED | CORRECTED | REMOVED
```

`BLOCKED → ACCEPTED` is absent from the transition map and rejected by `tailoringDecisionCommandSchema`.

Resume and artifact freshness state remains intentionally separate:

```text
CURRENT | STALE | OUTDATED
```

A future domain service will perform transitions using `ArtifactDependency`; this iteration defines types and validation only.

## 9. Validation policy

All domain object and AI output schemas:

- use `.strict()` to reject unknown object keys;
- reject malformed UUIDs, dates, timestamps, scores, and revision numbers;
- keep nullability explicit;
- validate local cross-field invariants when the required fields are present;
- do not query the database or perform ownership checks.

Cross-record invariants such as tenant ownership, revision monotonicity, exact Evidence Coverage calculation, and stale propagation require a database transaction or domain service and therefore are documented but not implemented here.

## 10. Strict AI output contracts

Four dedicated schemas define the first AI Runtime boundaries.

### `jdAnalysisOutputSchema`

Requires:

- role summary and classification
- priority dimensions
- normalized requirements
- requirement categories and priorities
- source spans
- skill/tool terms
- weights totaling exactly 1 within tolerance
- unique display order

Rejects extra fields.

### `resumeMatchOutputSchema`

Requires:

- separate Evidence Coverage, Evidence Strength, and optional Resume Alignment
- exactly one entry per referenced Requirement ID
- valid Evidence References for STRONG/PARTIAL matches
- no supporting evidence on UNSUPPORTED matches

The runtime must separately verify that every Requirement ID belongs to the selected JD Analysis and every Evidence Reference belongs to the chosen Career Data Revision.

### `tailoringProposalOutputSchema`

Requires every change to declare:

- change type
- SAFE / REVIEW_REQUIRED / BLOCKED level
- target
- original and proposed payloads
- explanation
- verification status
- matched Requirement IDs
- Evidence References
- stable display order

Rules enforced locally:

- BLOCKED changes must have failed validation.
- Failed changes cannot be SAFE.
- ADD_VERSION changes require evidence.
- Change display order is unique.

Semantic equivalence for SAFE changes remains an Evidence Validation/domain-service responsibility; it cannot be established by structural validation alone.

### `evidenceValidationOutputSchema`

Requires:

- aggregate validation status
- unsupported and needs-review counts
- structured issues
- evidence and target references

Blocking issues require FAILED status. `unsupported_claim_count` must equal the number of `UNSUPPORTED_CLAIM` issues.

## 11. Database-to-TypeScript mapping notes

| PostgreSQL | TypeScript | Zod |
|---|---|---|
| `uuid` | `UUID` (`string`) | `z.string().uuid()` |
| `timestamptz` | `ISODateTime` | datetime with offset |
| `date` | `ISODate` | `YYYY-MM-DD` regex |
| `numeric` | decimal `string` | decimal-string regex |
| `numeric(5,4)` score | `number` | finite `0..1` |
| `text[]` | `string[]` | `z.array(z.string())` |
| controlled `jsonb` | named interface | strict object schema |
| flexible `jsonb` | `JsonObject` | string-key record |
| database enum | union from const tuple | `z.enum()` using same tuple |

Ciphertext columns are represented as transport-safe strings. Their encoding and encryption envelope are not defined until the persistence/security layer.

## 12. Deliberate boundary decisions

### Domain entity versus command

Persisted `TailoringDecision` does not duplicate the change review level. The command boundary includes `review_level`, allowing Zod to reject `BLOCKED → ACCEPTED` before the handler later rechecks the authoritative Tailoring Change inside a transaction.

### Persistence metadata versus AI output

AI outputs do not supply:

- database IDs generated by the server
- revision numbers
- parent revision IDs
- timestamps
- user IDs
- freshness state
- audit metadata

The runtime will validate AI output first and add trusted persistence metadata afterward.

### Flexible proposal payloads

`original_payload` and `proposed_payload` remain JSON objects because their shape varies by target type and change type. Before AI Runtime implementation, these should be narrowed into a second discriminated union keyed by `target_type + change_type`; doing so is refinement of the established contract, not new product behavior.

## 13. Usage rule for later layers

At every untrusted boundary:

```ts
const parsed = schema.parse(untrustedInput);
```

This applies to:

- HTTP request bodies
- database JSON/driver output when not statically guaranteed
- AI structured outputs
- browser-extension messages
- imported files
- background-job payloads

Internal functions accept parsed domain types, not raw `unknown` or arbitrary JSON.

## 14. Verification status

The source files have been structurally reviewed for:

- enum alignment with `06_DATABASE_SCHEMA.md`;
- presence of all requested core entities;
- shared Evidence Reference usage;
- state-transition tables;
- strict AI output schemas;
- SAFE / REVIEW_REQUIRED / BLOCKED enforcement;
- separate coverage/strength/alignment metrics;
- absence of business logic, database adapters, API handlers, and model calls.

A compiler-level verification requires the project to declare `typescript` and `zod` dependencies. They were not installed or scaffolded in this iteration because the request explicitly limits scope to the Domain Model and Validation Schema.

## 15. Next-stage boundary

The next milestone is AI Runtime. It should not begin until this contract is reviewed for:

1. enum spelling and completeness;
2. nullability and serialization choices;
3. entity versus AI-output boundaries;
4. Evidence Reference provenance requirements;
5. SAFE / REVIEW_REQUIRED / BLOCKED state rules;
6. allowed use of flexible JSON payloads.

No AI Runtime, API implementation, database migration, Web App, or browser extension code is included in this deliverable.
