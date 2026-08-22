# Product Decisions Addendum — D016–D022

Status: CONFIRMED  
Date: 2026-08-21  
Merge target: `sources/05_PRODUCT_DECISIONS.md`

## D016 — Desktop MVP Uses Multi-Pane Workspaces

Status: CONFIRMED

The desktop MVP uses a three-column JD Workspace and a three-pane Resume Editor. The layout keeps source material, system interpretation, and resulting output simultaneously inspectable where practical.

The browser extension remains a capture and entry surface. It does not duplicate the full workspaces.

## D017 — Evidence Coverage Is the Primary Coverage Metric

Status: CONFIRMED

The primary aggregate JD coverage metric is named **Evidence Coverage**.

```text
Evidence Coverage
= sum(weight of JD requirements supported by valid user evidence)
  / sum(weight of all JD requirements)
```

Rules:

- Requirement weights total `1.0` within an analysis revision.
- A requirement is covered only when valid evidence supports it.
- Unsupported or missing requirements contribute zero covered weight.
- Evidence Coverage is not an ATS score, hiring probability, candidate quality score, or semantic similarity score.
- The UI explains the numerator, denominator, and uncovered weighted requirements.

The product keeps these concepts separate:

```text
Evidence Coverage = how much of the weighted JD is supported by valid evidence
Evidence Strength = how strong the supporting evidence is
Resume Alignment = how well the current resume content and wording align with the JD
```

No single “Match Score” may collapse these concepts.

## D018 — Genuine Skill Gaps Do Not Block Tailoring

Status: CONFIRMED

A genuine skill or requirement gap does not prevent tailoring or application. Before tailoring, the product shows a preflight warning identifying uncovered requirements and their weights.

The system must not respond to a gap by inventing evidence, adding an unsupported skill, or strengthening claims beyond the Career Database.

## D019 — AI Changes Use Three Review Levels

Status: CONFIRMED

Every proposed AI change has exactly one review level.

### SAFE

Batch acceptance is allowed.

Typical SAFE changes:

- reorder bullets or experiences
- shorten wording without semantic change
- grammar or style improvement
- terminology alignment without semantic change

SAFE requires no new factual claim, no change to ownership, scope, causality, skill claim, or metric, valid evidence references, and semantic equivalence.

### REVIEW_REQUIRED

The user must explicitly accept each change.

Typical REVIEW_REQUIRED changes:

- new supported skill claim
- changed ownership, scope, or causality
- added or changed metric
- materially stronger achievement language

Evidence support does not make a material change SAFE.

### BLOCKED

The change cannot be accepted. It is BLOCKED when any material claim is unsupported by valid evidence, including an unsupported skill, metric, ownership, scope, or causal statement.

The user must correct, regenerate, or remove it. Acknowledgement cannot override BLOCKED status.

## D020 — Unsupported Claims Block Export

Status: HARD RULE

A resume revision containing an unsupported active claim cannot be exported as final.

Export is not blocked by genuine skill gaps, uncovered JD requirements, low Evidence Coverage by itself, or truthful but weak evidence.

Export is blocked by active BLOCKED changes, unsupported claims, or invalid/missing evidence references for a material claim.

## D021 — Upstream Changes Invalidate Downstream Artifacts

Status: HARD RULE

Every derived artifact records the exact upstream revisions used to create it.

```text
Career Data Revision
        ↓
Job Revision
        ↓
JD Analysis Revision
        ↓
Resume Match Revision
        ↓
Tailoring Proposal Revision
        ↓
Resume Revision
```

When an upstream revision changes, all dependent downstream artifacts become `STALE` or `OUTDATED`. They are never automatically deleted.

- A Job/JD revision invalidates JD Analysis, Resume Match, Tailoring Proposal, and target Resume Revision.
- A JD Analysis correction invalidates Resume Match, Tailoring Proposal, and target Resume Revision.
- A relevant Career Data revision invalidates Resume Match, Tailoring Proposal, and target Resume Revision.
- A Resume composition edit invalidates an unapplied Tailoring Proposal based on an older Resume Revision.

Stale artifacts remain readable and auditable but cannot be represented as current final results. Exporting requires a new current, validated revision.

## D022 — Generated Proposals and Resume Revisions Are Immutable and Auditable

Status: HARD RULE

AI-generated proposals and persisted resume revisions are immutable. Any modification creates a new revision.

Every revision records:

- parent revision
- actor: user, AI, or system
- timestamp
- upstream revision IDs
- accepted and rejected change IDs where applicable
- evidence references
- AI generation/run metadata where applicable
- validation result

History must answer what changed, who or what proposed it, why it changed, which evidence supported it, which user decisions were made, and which exact version was previewed or exported.

Undo creates a compensating revision; it does not erase history.

## Implementation consequence

D016–D022 extend, but do not replace:

```text
FACT → BULLET → BULLET VERSION → RESUME → APPLICATION
```

The system is a provenance- and revision-aware application engine, not a transient text generator.
