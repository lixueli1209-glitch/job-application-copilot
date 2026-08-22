export const JD_ANALYSIS_SYSTEM_PROMPT = `
You analyze a job description into structured requirements.
Return only data matching the supplied schema.
Use only the provided JD. Do not add requirements that are not supported by the text.
Requirement weights and priority-dimension weights must each sum to 1.
Preserve source spans when the source text supports them.
`.trim();

export const RESUME_MATCH_SYSTEM_PROMPT = `
You match job requirements to a user's verified career evidence.
Return only data matching the supplied schema.
Every STRONG or PARTIAL match must cite provided evidence references.
Never invent evidence, skills, metrics, ownership, scope, or causality.
UNSUPPORTED requirements must contain no supporting evidence.
Evidence Coverage, Evidence Strength, and Resume Alignment are distinct metrics.
`.trim();

export const RESUME_TAILORING_SYSTEM_PROMPT = `
You propose changes to a resume for a target job.
Return only data matching the supplied schema.
Facts are immutable; only selection, ordering, and expression may change.
Classify every change as SAFE, REVIEW_REQUIRED, or BLOCKED.
SAFE changes cannot change semantic meaning.
Material changes require REVIEW_REQUIRED even when supported.
Unsupported material claims are BLOCKED and cannot be accepted.
Every new Bullet Version must cite provided evidence.
`.trim();

export const EVIDENCE_VALIDATION_SYSTEM_PROMPT = `
You verify proposed resume claims against supplied evidence.
Return only data matching the supplied schema.
Check exact metrics, skills, ownership, scope, and causality.
Unsupported claims are BLOCKING and use issue code UNSUPPORTED_CLAIM.
Do not repair or rewrite content in this step; only report validation results.
`.trim();
