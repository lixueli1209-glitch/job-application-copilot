/**
 * Canonical enum values for the Job Application Copilot domain.
 *
 * These arrays are the single code-level source used by TypeScript unions,
 * Zod schemas, database adapters, API contracts, and AI structured outputs.
 */

export const EXPERIENCE_TYPES = [
  "WORK",
  "INTERNSHIP",
  "PROJECT",
  "CAMPUS",
  "RESEARCH",
  "VOLUNTEER",
  "COMPETITION",
] as const;
export type ExperienceType = (typeof EXPERIENCE_TYPES)[number];

export const FACT_TYPES = [
  "RESPONSIBILITY",
  "ACHIEVEMENT",
  "ACTION",
  "OWNERSHIP",
  "SCOPE",
  "COLLABORATION",
  "PROBLEM",
  "SOLUTION",
] as const;
export type FactType = (typeof FACT_TYPES)[number];

export const SKILL_CATEGORIES = [
  "FUNCTIONAL",
  "TECHNICAL",
  "TOOL",
  "INDUSTRY",
  "SOFT_SKILL",
  "LANGUAGE",
] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const EVIDENCE_TYPES = ["FACT", "METRIC", "PROJECT", "SKILL"] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export const VERIFICATION_STATES = ["UNVERIFIED", "VERIFIED", "REJECTED"] as const;
export type VerificationState = (typeof VERIFICATION_STATES)[number];

export const DATE_PRECISIONS = ["DAY", "MONTH", "YEAR", "UNKNOWN"] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

export const RECORD_SOURCE_TYPES = [
  "USER",
  "RESUME_IMPORT",
  "DOCUMENT_IMPORT",
  "APPLICATION_IMPORT",
  "SYSTEM",
] as const;
export type RecordSourceType = (typeof RECORD_SOURCE_TYPES)[number];

export const ARTIFACT_FRESHNESS_VALUES = ["CURRENT", "STALE", "OUTDATED"] as const;
export type ArtifactFreshness = (typeof ARTIFACT_FRESHNESS_VALUES)[number];

export const JOB_ANALYSIS_STATUSES = [
  "NOT_STARTED",
  "QUEUED",
  "RUNNING",
  "READY",
  "FAILED",
] as const;
export type JobAnalysisStatus = (typeof JOB_ANALYSIS_STATUSES)[number];

export const REQUIREMENT_CATEGORIES = ["RESPONSIBILITY", "MUST_HAVE", "NICE_TO_HAVE"] as const;
export type RequirementCategory = (typeof REQUIREMENT_CATEGORIES)[number];

export const REQUIREMENT_PRIORITIES = ["CRITICAL", "IMPORTANT", "SUPPORTING"] as const;
export type RequirementPriority = (typeof REQUIREMENT_PRIORITIES)[number];

export const MATCH_STRENGTHS = ["STRONG", "PARTIAL", "UNSUPPORTED"] as const;
export type MatchStrength = (typeof MATCH_STRENGTHS)[number];

export const RESUME_STATUSES = ["DRAFT", "READY", "EXPORTING", "ARCHIVED"] as const;
export type ResumeStatus = (typeof RESUME_STATUSES)[number];

export const RESUME_SECTION_TYPES = [
  "PROFILE",
  "EDUCATION",
  "EXPERIENCE",
  "SKILLS",
  "CUSTOM",
] as const;
export type ResumeSectionType = (typeof RESUME_SECTION_TYPES)[number];

export const CHANGE_TYPES = ["KEEP", "REMOVE", "REORDER", "REWRITE", "ADD_VERSION"] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export const CHANGE_REVIEW_LEVELS = ["SAFE", "REVIEW_REQUIRED", "BLOCKED"] as const;
export type ChangeReviewLevel = (typeof CHANGE_REVIEW_LEVELS)[number];

export const CHANGE_DECISIONS = [
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "CORRECTED",
  "REMOVED",
] as const;
export type ChangeDecision = (typeof CHANGE_DECISIONS)[number];

export const VALIDATION_STATUSES = [
  "PENDING",
  "PASSED",
  "PASSED_WITH_WARNINGS",
  "FAILED",
] as const;
export type ValidationStatus = (typeof VALIDATION_STATUSES)[number];

export const VALIDATION_ISSUE_SEVERITIES = ["INFO", "WARNING", "ERROR", "BLOCKING"] as const;
export type ValidationIssueSeverity = (typeof VALIDATION_ISSUE_SEVERITIES)[number];

export const ACTOR_TYPES = ["USER", "AI", "SYSTEM"] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];

export const APPLICATION_STATUSES = [
  "DRAFT",
  "READY",
  "SUBMITTED",
  "ASSESSMENT",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
  "WITHDRAWN",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_FIELD_TYPES = [
  "TEXT",
  "TEXTAREA",
  "EMAIL",
  "PHONE",
  "NUMBER",
  "DATE",
  "SELECT",
  "MULTISELECT",
  "RADIO",
  "CHECKBOX",
  "FILE",
  "HIDDEN",
  "UNKNOWN",
] as const;
export type ApplicationFieldType = (typeof APPLICATION_FIELD_TYPES)[number];

export const FIELD_MAPPING_LEVELS = ["DIRECT", "FORMATTED", "GENERATED", "UNMAPPED"] as const;
export type FieldMappingLevel = (typeof FIELD_MAPPING_LEVELS)[number];

export const FIELD_REVIEW_STATES = [
  "AUTO_FILLABLE",
  "VERIFY_REQUIRED",
  "USER_INPUT_REQUIRED",
  "CONFIRMED",
] as const;
export type FieldReviewState = (typeof FIELD_REVIEW_STATES)[number];

export const ASYNC_JOB_TYPES = [
  "JD_ANALYSIS",
  "EXPERIENCE_MATCH",
  "RESUME_TAILORING",
  "EVIDENCE_VALIDATION",
  "RESUME_EXPORT",
  "DYNAMIC_ANSWER",
] as const;
export type AsyncJobType = (typeof ASYNC_JOB_TYPES)[number];

export const ASYNC_JOB_STATUSES = ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"] as const;
export type AsyncJobStatus = (typeof ASYNC_JOB_STATUSES)[number];

export const APPLICATION_FIELD_SOURCE_TYPES = [
  "PROFILE",
  "JOB_PREFERENCE",
  "EDUCATION",
  "EXPERIENCE",
  "APPLICATION",
  "DYNAMIC_ANSWER",
] as const;
export type ApplicationFieldSourceType = (typeof APPLICATION_FIELD_SOURCE_TYPES)[number];

export const RESUME_ITEM_SOURCE_TYPES = ["PROFILE", "EDUCATION", "EXPERIENCE", "CUSTOM"] as const;
export type ResumeItemSourceType = (typeof RESUME_ITEM_SOURCE_TYPES)[number];

export const TAILORING_TARGET_TYPES = ["SECTION", "ITEM", "BULLET"] as const;
export type TailoringTargetType = (typeof TAILORING_TARGET_TYPES)[number];

export const EXPORT_FORMATS = ["PDF"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** Legal state transitions used by handlers and tests. */
export const APPLICATION_STATUS_TRANSITIONS: Readonly<Record<ApplicationStatus, readonly ApplicationStatus[]>> = {
  DRAFT: ["READY", "WITHDRAWN"],
  READY: ["DRAFT", "SUBMITTED", "WITHDRAWN"],
  SUBMITTED: ["ASSESSMENT", "REJECTED", "WITHDRAWN"],
  ASSESSMENT: ["INTERVIEW", "REJECTED", "WITHDRAWN"],
  INTERVIEW: ["OFFER", "REJECTED", "WITHDRAWN"],
  OFFER: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export const ASYNC_JOB_STATUS_TRANSITIONS: Readonly<Record<AsyncJobStatus, readonly AsyncJobStatus[]>> = {
  QUEUED: ["RUNNING", "CANCELLED", "FAILED"],
  RUNNING: ["SUCCEEDED", "FAILED", "CANCELLED"],
  SUCCEEDED: [],
  FAILED: [],
  CANCELLED: [],
};

export const CHANGE_DECISION_TRANSITIONS: Readonly<
  Record<ChangeReviewLevel, readonly ChangeDecision[]>
> = {
  SAFE: ["ACCEPTED", "REJECTED"],
  REVIEW_REQUIRED: ["ACCEPTED", "REJECTED", "CORRECTED"],
  BLOCKED: ["REJECTED", "CORRECTED", "REMOVED"],
};
