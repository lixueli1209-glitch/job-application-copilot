# Product Decisions

## D001 — Career Database is the Source of Truth

Status: CONFIRMED

The Career Database is the primary source of truth.

Resume documents are generated outputs.

## D002 — Fact and Expression Are Separate

Status: CONFIRMED

FACT stores reality.

BULLET VERSION stores presentation.

AI may modify expression but must not modify facts.

## D003 — Experience is the Core Career Entity

Status: CONFIRMED

Work experience, internship, project, competition and research are normalized into EXPERIENCE using experience_type.

## D004 — Metrics Are Independent Entities

Status: CONFIRMED

Metrics should not exist only inside resume sentences.

They must be reusable structured evidence.

## D005 — One Bullet May Have Multiple Versions

Status: CONFIRMED

Different roles may require different expressions of the same underlying evidence.

## D006 — Resume is Dynamically Composed

Status: CONFIRMED

Resume is composed from:

Experience
+ Selected Bullet Versions

It should not be treated as one static file.

## D007 — AI Cannot Invent Experience

Status: HARD RULE

Generated claims must be traceable to evidence.

## D008 — Tailoring Includes Selection, Not Only Rewriting

Status: CONFIRMED

Resume tailoring includes:

- selection
- removal
- reordering
- rewriting
- keyword alignment

## D009 — Application Autofill Uses Semantic Mapping

Status: CONFIRMED

Fields must be mapped by semantic meaning rather than only DOM attributes or label text.

## D010 — Autofill Uses Confidence

Status: CONFIRMED

Low-confidence values require user intervention.

## D011 — Sensitive Fields Require Explicit Confirmation

Status: CONFIRMED

Legal declarations and sensitive personal data must not be automatically confirmed by AI.

## D012 — MVP Does Not Automatically Submit Applications

Status: CONFIRMED

The user remains responsible for final submission.

## D013 — MVP Core Loop

Status: CONFIRMED

```text
Experience Bank
→ JD Analysis
→ Resume Match
→ Resume Tailoring
→ Field Mapping
→ Autofill
```

## D014 — Do Not Optimize Away the Evidence Layer

Status: HARD RULE

Engineering convenience must not collapse:

- FACT
- METRIC
- PROJECT
- SKILL
- BULLET
- BULLET VERSION

into one free-text resume field.

## D015 — Product Architecture Must Support Future Career Graph

Status: DIRECTIONAL

Future product evolution may include:

- Application CRM
- Interview preparation
- Offer management
- Career recommendation

But these must not complicate the current MVP unnecessarily.
