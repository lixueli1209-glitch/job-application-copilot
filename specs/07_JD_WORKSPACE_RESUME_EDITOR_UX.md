# JD Workspace + Resume Editor — UI/Interaction Specification V0.1

Status: Draft for review  
Primary surface: desktop web app  
Companion surface: browser extension capture entry

## 1. Experience architecture

The two pages form one continuous decision flow:

```text
Capture / paste JD
→ understand the role
→ inspect requirement-to-evidence coverage
→ resolve weak or incorrect analysis
→ create a tailoring proposal
→ review changes in context
→ edit while preserving evidence
→ validate
→ export
```

Page ownership:

- **JD Workspace** answers: “What does this job need, and what evidence do I have?”
- **Resume Editor** answers: “What exactly will I submit, and is every claim safe?”

## 2. Global navigation and shared patterns

Primary navigation:

1. Jobs
2. Resumes
3. Experience Bank
4. Applications
5. Profile

Shared job context header shows company, role, location, source link, analysis freshness, and a compact workflow stepper:

`JD → Match → Resume → Application`

Shared patterns:

- Evidence opens in a right-side drawer without losing page context.
- AI operations display stage-level progress and can run in the background.
- All saved changes expose a short-lived Undo action.
- “Score” always means evidence coverage, never hiring probability.
- AI changes use SAFE, REVIEW_REQUIRED, and BLOCKED review levels.
- BLOCKED content is red and cannot be accepted or exported; REVIEW_REQUIRED content is amber and requires individual acceptance; SAFE content may be batch accepted.
- Autosave is used for direct edits, with explicit “Apply” for AI proposals.

---

# 3. JD Workspace

Route: `/jobs/:jobId/workspace`

## 3.1 Page objective

Allow the user to verify the captured job, understand prioritized requirements, inspect how each requirement maps to evidence, and start resume tailoring from a trustworthy analysis.

## 3.2 Information architecture

### A. Job context header

Contains:

- Back to Jobs
- Company and position
- Location and source platform
- Open original posting
- Analysis freshness: Current / Stale / Not analyzed
- More menu: Edit job, Duplicate, Archive
- Primary CTA determined by state

CTA rules:

- No analysis: `Analyze JD`
- Analysis ready, no match: `Match my experience`
- Match ready: `Tailor resume`
- Analysis/match stale: `Refresh analysis`

### B. Workspace body — three columns

Recommended desktop allocation: `30% / 42% / 28%`.

#### Left: Source JD

- Editable company, role, location
- Raw JD viewer/editor
- Highlight synchronization with selected requirement
- Collapse/expand sections inferred from JD
- `Save changes` appears only when raw JD is edited
- A warning explains that saving JD changes invalidates analysis and matching

#### Center: Structured requirements

Tabs:

1. Requirements
2. Keywords
3. Role profile

Default Requirements view groups cards by:

- Critical
- Important
- Supporting

Each requirement card contains:

- Requirement text
- Type: responsibility / must-have / nice-to-have
- Priority and weight
- Skill/tool chips
- Match state: Strong / Partial / Unsupported
- Evidence count
- Short match explanation
- Actions: View evidence, Correct requirement, Change priority

Selecting a card:

- Highlights its source span in the left JD
- Filters the right panel to matching evidence
- Updates the URL query `?requirement=req_1` for shareable state

#### Right: Evidence coverage

Top summary:

- Evidence Coverage percentage
- Evidence Strength
- Critical requirements coverage fraction
- Strong / Partial / Unsupported counts
- “How these metrics work” tooltip separating Evidence Coverage, Evidence Strength, and Resume Alignment

Evidence list for the selected requirement:

- Experience title and organization
- Evidence excerpt
- Evidence type and verification badge
- Match explanation
- Existing relevant Bullet Versions
- `Use in resume` toggle/recommendation

Unsupported state provides two safe actions:

- `Search Experience Bank`
- `Mark as genuine gap`

It must not offer “Generate evidence”.

### C. Sticky action footer

Visible once matching is ready:

- Selected evidence count
- Unresolved critical gaps count
- Secondary: Choose base resume
- Primary: Tailor resume

If there is an unsupported critical requirement, tailoring remains allowed but opens a preflight dialog; it is not silently blocked because a truthful resume may still be useful.

## 3.3 Page states

### Empty / new job

Show a focused capture form:

- Paste JD
- Import from current browser tab, when opened from extension
- Required: company, position, JD text
- CTA: Analyze JD

### Analyzing

Keep the JD readable. Center panel shows progressive stages:

1. Reading job description
2. Extracting requirements
3. Ranking priorities
4. Identifying skills and tools

Do not use a full-page blocking spinner.

### Analysis ready, matching pending

Render requirements immediately. Right panel prompts `Match my experience` and explains that matching does not alter career data.

### Matching

Requirements appear with skeleton match badges; analysis editing is disabled to prevent generating an immediately stale result. The user can cancel.

### Ready

Full three-column interaction and tailoring CTA.

### Stale

Persistent amber banner: “The JD or your Experience Bank changed after this result.” Old results remain visible but are labeled stale. Primary CTA refreshes the affected stage.

### Partial failure

Preserve successful artifacts. Example: analysis succeeded but matching failed. Show inline retry in the evidence panel.

## 3.4 Core interaction flows

### Flow J1 — Capture and analyze a JD

1. User opens a job through extension or creates it manually.
2. System pre-fills job metadata and JD.
3. User corrects company/position if necessary.
4. User clicks Analyze JD.
5. System saves Job, starts async analysis, and shows progress.
6. Requirements render when ready.
7. System prompts to match experience; it may auto-start only if the user previously enabled that preference.

Success outcome: addressable job requirements exist and are visible for review.

### Flow J2 — Correct a misread requirement

1. User selects a requirement card.
2. JD source span highlights.
3. User clicks Correct requirement.
4. Inline edit allows text, category, and priority changes.
5. User saves.
6. System creates an analysis revision and marks matching stale.
7. UI offers Refresh matching.

### Flow J3 — Inspect evidence

1. User selects a requirement.
2. Right panel lists ranked evidence.
3. User opens an evidence row.
4. Drawer shows the complete Fact/Metric/Project/Skill, parent Experience, verification status, and dependent bullets.
5. User closes the drawer and returns to the same selected requirement.

### Flow J4 — Start tailoring

1. User clicks Tailor resume.
2. Preflight dialog shows job, analysis freshness, gaps, language, target length, and base resume.
3. User chooses Create new targeted resume or update an existing draft.
4. System creates the resume if needed and starts a tailoring proposal.
5. User navigates immediately to Resume Editor, where proposal progress appears in the change panel.

## 3.5 Guardrails

- Editing raw JD requires confirmation because it invalidates downstream analysis.
- “Missing skill” is a gap, not a recommendation to add the skill.
- Evidence ranking must display why an item matched.
- Manual corrections are revisions, not destructive overwrites.
- Original job URL opens in a new tab and never loses workspace state.

---

# 4. Resume Editor

Route: `/resumes/:resumeId/editor`

## 4.1 Page objective

Let the user review AI tailoring decisions, compose the final resume, edit wording without corrupting evidence, validate all claims, and export a job-targeted document.

## 4.2 Information architecture

### A. Editor header

Left:

- Back to JD Workspace, when job-targeted
- Editable resume name
- Target job chip
- Saved / Saving / Offline / Conflict state

Center:

- Undo / Redo
- Zoom
- Page count

Right:

- Validate
- Preview
- Export

### B. Left rail — Outline and content library

Two tabs:

#### Outline

- Sections and resume items as draggable tree
- Visibility toggle
- Drag handle
- Warning badge per affected item
- Add section / Add experience

#### Content library

- Search Experience Bank
- Filter by type, skill, relevance, verified state
- Experience cards with recommended score
- Add source-backed experience or Bullet Version to resume

Drag and drop changes only resume composition. It never moves or edits the source Experience.

### C. Center canvas — WYSIWYG resume

- Page-like canvas using chosen template
- Click text to enter editing mode
- Hover reveals item controls
- Drag reorder within permitted areas
- Page overflow indicator and page break hints
- Selected bullet synchronizes with the right inspector

Bullet editing behavior:

1. Click bullet text.
2. Edit locally.
3. On blur or keyboard save, create a new Bullet Version.
4. Server verifies evidence linkage.
5. Resume switches to the new version only after successful save.

The UI never edits an existing Bullet Version in place.

### D. Right rail — contextual inspector

Tabs:

1. Changes
2. Evidence
3. Match
4. Style

#### Changes

- Proposal summary counts
- Filter: All / Pending / Needs review
- Change cards showing original → proposed
- Change type, reason, matched requirement, evidence status
- Accept / Reject per change
- Accept all SAFE changes

Change review rules:

- `SAFE`: reorder or wording/style changes with no semantic change; batch acceptance allowed.
- `REVIEW_REQUIRED`: ownership, scope, causality, skill, metric, or materially stronger achievement changes; individual acceptance required.
- `BLOCKED`: unsupported by evidence; cannot be accepted.

#### Evidence

- Evidence supporting selected bullet
- Fact, metric, project, skill references
- Verification status
- Add/remove evidence reference for a manual rewrite
- Open full evidence drawer

#### Match

- Requirements covered by selected bullet
- Coverage contribution
- Uncovered critical requirements
- `View in JD Workspace`

#### Style

- Template
- Typography preset
- Spacing density
- Section title style
- Page target

Style controls affect presentation only and must not rewrite content.

### E. Bottom validation tray

Collapsed by default when clean. Expands on Validate or when blocking issues exist.

Groups:

- Unsupported claims
- Metrics needing verification
- Skills without evidence
- Layout overflow
- Readability suggestions

Clicking an issue focuses the relevant canvas item and opens the correct inspector tab.

## 4.3 Page states

### New targeted resume / proposal running

Render the base resume immediately. Changes panel shows stages:

1. Ranking experiences
2. Selecting bullets
3. Rewriting where needed
4. Verifying claims
5. Checking length

The user can browse but composition edits are temporarily disabled until the proposal is ready, avoiding a stale proposal on arrival.

### Proposal ready

Show pending change markers in the outline and canvas. No proposal is applied automatically.

### Editing

Autosave after 800 ms idle for lightweight composition changes. Text save occurs on blur or explicit keyboard save. Header shows state.

### Validation blocked

Export CTA remains visible but disabled with a reason. Unsupported claims must be resolved by reverting wording, linking valid evidence, or removing the bullet.

### Version conflict

Preserve local text. Dialog offers:

- Compare with latest
- Copy local draft
- Reload latest

Do not auto-merge claim text in MVP.

### Offline

Allow local text editing and queue no server mutation that could create misleading evidence status. Clearly label changes as unsaved and require reconnection to validate/export.

## 4.4 Core interaction flows

### Flow R1 — Review a tailoring proposal

1. Proposal finishes and Changes tab opens, grouped by SAFE, REVIEW_REQUIRED, and BLOCKED.
2. First pending change is selected on canvas.
3. User compares original and proposed wording/order/visibility.
4. User inspects reason, requirement, and evidence.
5. User accepts or rejects. BLOCKED changes offer Correct, Regenerate, or Remove instead of Accept.
6. Accepted change updates resume and validation incrementally.
7. Focus advances to next pending change.
8. When no pending changes remain, UI prompts Validate resume.

Keyboard support: Accept `A`, Reject `R`, Next `J`, Previous `K` when focus is not inside text editing.

### Flow R2 — Edit an AI-rewritten bullet

1. User accepts a rewrite or selects any existing bullet.
2. User edits text on canvas.
3. Existing evidence refs remain attached initially.
4. On save, server checks every claim against evidence.
5. If verified, a new Bullet Version is created and selected.
6. If needs review, save succeeds with amber status and inspector guidance.
7. If unsupported, the draft is preserved but cannot become the active/exportable version until resolved.

### Flow R3 — Ask AI to rewrite one bullet

1. User selects a bullet and clicks Rewrite.
2. Compact prompt offers goals: Shorter, More relevant, Stronger impact, Custom.
3. User may select target requirements.
4. AI returns up to three variants.
5. Each variant displays changed wording, explanation, and evidence status.
6. User chooses one; system creates a new Bullet Version.
7. Original version remains available in version history.

### Flow R4 — Add experience from the bank

1. User opens Content library.
2. System defaults sorting to job relevance.
3. User previews supporting evidence and Bullet Versions.
4. User adds the experience or selected bullets.
5. New resume items are inserted at the recommended position.
6. User may reorder without affecting source data.

### Flow R5 — Remove content

1. User hides or removes a resume item/bullet.
2. UI clarifies: “Removed from this resume only.”
3. Match coverage updates.
4. If a critical requirement becomes uncovered, show a non-blocking warning.
5. Undo restores the composition reference.

### Flow R6 — Validate and export

1. User clicks Validate.
2. System checks evidence, exact metrics, skill support, and layout.
3. Validation tray groups findings and focuses affected items.
4. User resolves all blocking unsupported claims.
5. User acknowledges remaining non-blocking warnings.
6. User previews final pages.
7. User selects PDF export.
8. System exports the exact validated resume version.

## 4.5 Guardrails

- AI changes are proposals with Accept/Reject, never silent replacement.
- Manual wording edits create new Bullet Versions.
- Removing content never deletes the Career Database entity.
- Metrics render from structured evidence and exact stored values.
- Unsupported claims block export.
- Amber “needs review” does not imply verified truth.
- Export is tied to an immutable resume version to prevent preview/download mismatch.

---

# 5. Cross-page interaction contract

| From | Action | To | Context preserved |
|---|---|---|---|
| JD Workspace | Tailor resume | Resume Editor | job, analysis, match, selected evidence, base resume preferences |
| Resume Editor | View requirement | JD Workspace | selected requirement and return URL |
| Resume Editor | Open source evidence | Evidence drawer | selected bullet and evidence ID |
| Resume Editor | Add Experience | Content library | job relevance filters |
| JD Workspace | Edit Career evidence | Experience Bank | evidence ID, return URL; match becomes stale after save |

## 6. Responsive behavior

MVP priority is desktop widths ≥ 1280 px.

- 1024–1279 px: right rail becomes an overlay drawer; left column narrows.
- Below 1024 px: read/review mode only is acceptable for V0.1; complex drag/drop editing shows “Continue on desktop”.
- Browser extension should capture JD and show status/entry actions, not duplicate either full workspace.

## 7. Accessibility and usability requirements

- All statuses use text/icon in addition to color.
- Requirement cards, evidence rows, and proposal changes are keyboard navigable.
- Drag/drop has Move up/down alternatives.
- Canvas zoom does not affect actual export typography.
- Focus returns to the triggering element when drawers/dialogs close.
- Destructive-looking actions explicitly state whether source data is affected.
- AI explanations use plain language and identify evidence, not model confidence alone.

## 8. Product analytics events

JD Workspace:

- `jd_workspace_opened`
- `jd_analysis_started/completed/failed`
- `requirement_corrected`
- `evidence_opened`
- `experience_match_started/completed/failed`
- `tailoring_started`

Resume Editor:

- `tailoring_proposal_completed`
- `tailoring_change_accepted/rejected`
- `bullet_manually_edited`
- `bullet_rewrite_requested/selected`
- `resume_item_added/removed/reordered`
- `resume_validation_started/completed`
- `resume_export_started/completed/failed`

Do not send raw JD, resume text, personal data, or evidence content in analytics payloads; send IDs and categorical metadata only.

## 9. Acceptance criteria for the first clickable prototype

### JD Workspace

1. User can view/edit a captured JD.
2. Analysis states and stale states are distinguishable.
3. Selecting a requirement synchronizes JD source, requirement card, and evidence panel.
4. User can inspect evidence provenance.
5. User can correct requirements and understand downstream invalidation.
6. User can launch tailoring with a chosen base resume.

### Resume Editor

1. Base resume is visible while proposal generation runs.
2. SAFE and REVIEW_REQUIRED changes can be accepted or rejected independently; BLOCKED changes cannot be accepted.
3. Every generated bullet exposes evidence references.
4. Direct text editing produces a new version rather than altering facts.
5. Source-backed content can be added, removed, and reordered.
6. Unsupported claims block export and navigate to the affected content.
7. Preview and export use the same immutable resume version.

## 10. Confirmed product decisions

This specification is governed by confirmed decisions D016–D022 in `08_CONFIRMED_PRODUCT_DECISIONS_D016_D022.md`:

1. Desktop MVP uses the multi-pane layouts defined here.
2. Evidence Coverage, Evidence Strength, and Resume Alignment remain distinct metrics.
3. Genuine skill gaps do not block tailoring.
4. AI changes use SAFE / REVIEW_REQUIRED / BLOCKED review levels.
5. Unsupported claims block export; truthful gaps do not.
6. Upstream revisions mark dependent downstream artifacts stale/outdated without deleting them.
7. Generated proposals and resume revisions are immutable and auditable.
