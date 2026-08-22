# 17 — Resume Editor Web

## Implemented

- Chinese three-pane editor at `/resumes/:resumeId/editor`.
- Outline/content-library rail, page canvas, and contextual inspector.
- Tailoring changes use `SAFE`, `REVIEW_REQUIRED`, and `BLOCKED` presentation and behavior.
- SAFE changes support batch acceptance.
- REVIEW_REQUIRED changes require an individual decision.
- BLOCKED changes cannot be accepted.
- Accepted wording updates the visible resume canvas without changing source facts.
- Evidence, requirement-match, and presentation inspectors are separated.
- Validation tray focuses the unsupported SQL claim.
- Export remains disabled while an unsupported claim exists.
- Zoom, navigation, preview feedback, and JD Workspace → Resume Editor handoff are active in demo mode.

## Current boundary

This is a stateful frontend prototype backed by the locked domain rules. Persisting proposal decisions, creating new immutable Bullet Versions, server-side validation, exact preview, and PDF export remain the next API integration slice.

## Demo

`http://127.0.0.1:4173/resumes/demo/editor`
