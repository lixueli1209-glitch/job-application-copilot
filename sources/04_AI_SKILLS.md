# Job Application Copilot — AI Skills Architecture

## Skill 01 — Profile Parser

Purpose:

Convert user-entered or imported profile information into structured Profile data.

## Skill 02 — Resume Parser

Purpose:

Parse existing resume files into candidate structured data.

Important:

Parsed resume information is not automatically trusted as final Source of Truth.

User confirmation may be required.

## Skill 03 — Experience Structuring

Purpose:

Convert unstructured experience descriptions into:

- FACT
- METRIC
- PROJECT
- SKILL
- BULLET

## Skill 04 — JD Analysis

Input:

- raw JD

Output:

- responsibilities
- must_have
- nice_to_have
- skills
- tools
- keywords
- role_archetype
- priority_dimensions

## Skill 05 — Experience Matching

Input:

- JD_ANALYSIS
- EXPERIENCE_BANK

Output:

- requirement-to-evidence mapping

Should identify:

- strong match
- partial match
- unsupported requirement

## Skill 06 — Resume Tailoring

Input:

- JD_ANALYSIS
- EXPERIENCE_BANK
- BULLET_VERSIONS

Output:

- job-targeted resume

## Skill 07 — Application Field Detection

Input:

- DOM / field metadata

Output:

- detected fields with semantic type

## Skill 08 — Field Mapping

Input:

- application field
- career database

Output:

- mapped source
- formatted value
- confidence

## Skill 09 — Dynamic Answer

Input:

- question
- job
- user evidence

Output:

- application answer with evidence references

## Skill 10 — Fact Verification

Purpose:

Validate generated content against stored evidence.

## Skill Priorities

P0:

- JD Analysis
- Experience Matching
- Resume Tailoring
- Field Mapping

P1:

- Resume Parser
- Experience Structuring
- Dynamic Answer

P2:

- Application tracking
- advanced career graph

## Shared AI Contract

Every AI Skill should prefer structured input and structured output.

Avoid passing large unstructured resume text between Skills when structured entities already exist.

Preferred architecture:

```text
Data Layer
↓
Skill
↓
Structured Output
↓
Validation
↓
Product UI
```
