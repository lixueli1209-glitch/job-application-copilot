import { z } from "zod";
import type { JsonObject, JsonValue } from "./types.js";
import {
  ACTOR_TYPES,
  APPLICATION_FIELD_SOURCE_TYPES,
  APPLICATION_FIELD_TYPES,
  APPLICATION_STATUSES,
  ARTIFACT_FRESHNESS_VALUES,
  ASYNC_JOB_STATUSES,
  ASYNC_JOB_TYPES,
  CHANGE_DECISIONS,
  CHANGE_REVIEW_LEVELS,
  CHANGE_TYPES,
  DATE_PRECISIONS,
  EVIDENCE_TYPES,
  EXPERIENCE_TYPES,
  EXPORT_FORMATS,
  FACT_TYPES,
  FIELD_MAPPING_LEVELS,
  FIELD_REVIEW_STATES,
  JOB_ANALYSIS_STATUSES,
  MATCH_STRENGTHS,
  RECORD_SOURCE_TYPES,
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_PRIORITIES,
  RESUME_ITEM_SOURCE_TYPES,
  RESUME_SECTION_TYPES,
  RESUME_STATUSES,
  SKILL_CATEGORIES,
  TAILORING_TARGET_TYPES,
  VALIDATION_ISSUE_SEVERITIES,
  VALIDATION_STATUSES,
  VERIFICATION_STATES,
} from "./enums.js";

export const uuidSchema = z.string().uuid();
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
export const isoDateTimeSchema = z.string().datetime({ offset: true });
export const nullableUuidSchema = uuidSchema.nullable();
export const nullableDateSchema = isoDateSchema.nullable();
export const nullableDateTimeSchema = isoDateTimeSchema.nullable();
export const nonBlankStringSchema = z.string().trim().min(1);
export const unitIntervalSchema = z.number().finite().min(0).max(1);
export const positiveRevisionSchema = z.number().int().positive();
export const displayOrderSchema = z.number().int().nonnegative();
export const decimalStringSchema = z.string().regex(/^-?\d+(\.\d+)?$/, "Expected decimal string");
export const currencyCodeSchema = z.string().regex(/^[A-Z]{3}$/).nullable();
export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);
export const jsonObjectSchema: z.ZodType<JsonObject> = z.record(z.string(), jsonValueSchema);

export const experienceTypeSchema = z.enum(EXPERIENCE_TYPES);
export const factTypeSchema = z.enum(FACT_TYPES);
export const skillCategorySchema = z.enum(SKILL_CATEGORIES);
export const evidenceTypeSchema = z.enum(EVIDENCE_TYPES);
export const verificationStateSchema = z.enum(VERIFICATION_STATES);
export const datePrecisionSchema = z.enum(DATE_PRECISIONS);
export const recordSourceTypeSchema = z.enum(RECORD_SOURCE_TYPES);
export const artifactFreshnessSchema = z.enum(ARTIFACT_FRESHNESS_VALUES);
export const jobAnalysisStatusSchema = z.enum(JOB_ANALYSIS_STATUSES);
export const requirementCategorySchema = z.enum(REQUIREMENT_CATEGORIES);
export const requirementPrioritySchema = z.enum(REQUIREMENT_PRIORITIES);
export const matchStrengthSchema = z.enum(MATCH_STRENGTHS);
export const resumeStatusSchema = z.enum(RESUME_STATUSES);
export const resumeSectionTypeSchema = z.enum(RESUME_SECTION_TYPES);
export const changeTypeSchema = z.enum(CHANGE_TYPES);
export const changeReviewLevelSchema = z.enum(CHANGE_REVIEW_LEVELS);
export const changeDecisionSchema = z.enum(CHANGE_DECISIONS);
export const validationStatusSchema = z.enum(VALIDATION_STATUSES);
export const validationIssueSeveritySchema = z.enum(VALIDATION_ISSUE_SEVERITIES);
export const actorTypeSchema = z.enum(ACTOR_TYPES);
export const applicationStatusSchema = z.enum(APPLICATION_STATUSES);
export const applicationFieldTypeSchema = z.enum(APPLICATION_FIELD_TYPES);
export const fieldMappingLevelSchema = z.enum(FIELD_MAPPING_LEVELS);
export const fieldReviewStateSchema = z.enum(FIELD_REVIEW_STATES);
export const asyncJobTypeSchema = z.enum(ASYNC_JOB_TYPES);
export const asyncJobStatusSchema = z.enum(ASYNC_JOB_STATUSES);
export const applicationFieldSourceTypeSchema = z.enum(APPLICATION_FIELD_SOURCE_TYPES);
export const resumeItemSourceTypeSchema = z.enum(RESUME_ITEM_SOURCE_TYPES);
export const tailoringTargetTypeSchema = z.enum(TAILORING_TARGET_TYPES);
export const exportFormatSchema = z.enum(EXPORT_FORMATS);

const timestampedShape = { created_at: isoDateTimeSchema };
const mutableTimestampedShape = { ...timestampedShape, updated_at: isoDateTimeSchema };
const archivedShape = { archived_at: nullableDateTimeSchema };
const versionedShape = { version: positiveRevisionSchema };

export const userSchema = z
  .object({
    user_id: uuidSchema,
    auth_subject: nonBlankStringSchema,
    primary_email: z.string().email(),
    locale: nonBlankStringSchema,
    timezone: nonBlankStringSchema,
    status: z.enum(["ACTIVE", "DISABLED"]),
    ...mutableTimestampedShape,
  })
  .strict();

export const profileSchema = z
  .object({
    user_id: uuidSchema,
    first_name: nonBlankStringSchema,
    last_name: nonBlankStringSchema,
    preferred_name: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().email().nullable(),
    location_text: z.string().nullable(),
    gender: z.string().nullable(),
    date_of_birth: nullableDateSchema,
    work_status: z.string().nullable(),
    highest_degree: z.string().nullable(),
    current_company: z.string().nullable(),
    id_type: z.string().nullable(),
    id_number_ciphertext: z.string().nullable(),
    linkedin_url: z.string().url().nullable(),
    github_url: z.string().url().nullable(),
    portfolio_url: z.string().url().nullable(),
    personal_website: z.string().url().nullable(),
    ...versionedShape,
    ...mutableTimestampedShape,
  })
  .strict();

export const jobPreferenceSchema = z
  .object({
    user_id: uuidSchema,
    current_salary_amount: decimalStringSchema.nullable(),
    current_salary_currency: currencyCodeSchema,
    expected_salary_amount: decimalStringSchema.nullable(),
    expected_salary_currency: currencyCodeSchema,
    expected_locations: z.array(nonBlankStringSchema),
    target_roles: z.array(nonBlankStringSchema),
    target_industries: z.array(nonBlankStringSchema),
    employment_types: z.array(nonBlankStringSchema),
    available_date: nullableDateSchema,
    ...versionedShape,
    ...mutableTimestampedShape,
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.current_salary_amount === null) !== (value.current_salary_currency === null)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Current salary amount and currency must appear together" });
    }
    if ((value.expected_salary_amount === null) !== (value.expected_salary_currency === null)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Expected salary amount and currency must appear together" });
    }
  });

export const educationSchema = z
  .object({
    education_id: uuidSchema,
    user_id: uuidSchema,
    school: nonBlankStringSchema,
    degree: nonBlankStringSchema,
    major: z.string().nullable(),
    location_text: z.string().nullable(),
    start_date: nullableDateSchema,
    start_precision: datePrecisionSchema,
    end_date: nullableDateSchema,
    end_precision: datePrecisionSchema,
    is_current: z.boolean(),
    gpa_value: decimalStringSchema.nullable(),
    gpa_scale: decimalStringSchema.nullable(),
    ranking_text: z.string().nullable(),
    courses: z.array(z.string()),
    honors: z.array(z.string()),
    source_type: recordSourceTypeSchema,
    verification_state: verificationStateSchema,
    ...versionedShape,
    ...archivedShape,
    ...mutableTimestampedShape,
  })
  .strict();

export const experienceSchema = z
  .object({
    experience_id: uuidSchema,
    user_id: uuidSchema,
    experience_type: experienceTypeSchema,
    organization: z.string().nullable(),
    position: nonBlankStringSchema,
    location_text: z.string().nullable(),
    start_date: nullableDateSchema,
    start_precision: datePrecisionSchema,
    end_date: nullableDateSchema,
    end_precision: datePrecisionSchema,
    is_current: z.boolean(),
    summary: z.string().nullable(),
    source_type: recordSourceTypeSchema,
    verification_state: verificationStateSchema,
    ...versionedShape,
    ...archivedShape,
    ...mutableTimestampedShape,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.experience_type !== "PROJECT" && !value.organization?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["organization"], message: "Organization is required" });
    }
    if (value.start_date && value.end_date && value.end_date < value.start_date) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["end_date"], message: "End date precedes start date" });
    }
  });

export const factSchema = z
  .object({
    fact_id: uuidSchema,
    experience_id: uuidSchema,
    fact_type: factTypeSchema,
    content: nonBlankStringSchema,
    source_type: recordSourceTypeSchema,
    source_locator: z.string().nullable(),
    verification_state: verificationStateSchema,
    verified_at: nullableDateTimeSchema,
    verified_by_user_id: nullableUuidSchema,
    supersedes_fact_id: nullableUuidSchema,
    ...archivedShape,
    ...timestampedShape,
  })
  .strict();

export const metricSchema = z
  .object({
    metric_id: uuidSchema,
    experience_id: uuidSchema,
    metric_name: nonBlankStringSchema,
    value_numeric: decimalStringSchema.nullable(),
    value_text: z.string().nullable(),
    unit: nonBlankStringSchema,
    period_start: nullableDateSchema,
    period_end: nullableDateSchema,
    context: z.string().nullable(),
    source_type: recordSourceTypeSchema,
    source_locator: z.string().nullable(),
    verification_state: verificationStateSchema,
    verified_at: nullableDateTimeSchema,
    verified_by_user_id: nullableUuidSchema,
    supersedes_metric_id: nullableUuidSchema,
    ...archivedShape,
    ...timestampedShape,
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.value_numeric === null) === (value.value_text === null)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Exactly one metric value representation is required" });
    }
  });

export const projectSchema = z
  .object({
    project_id: uuidSchema,
    experience_id: uuidSchema,
    name: nonBlankStringSchema,
    role: z.string().nullable(),
    start_date: nullableDateSchema,
    end_date: nullableDateSchema,
    description: z.string().nullable(),
    verification_state: verificationStateSchema,
    ...versionedShape,
    ...archivedShape,
    ...mutableTimestampedShape,
  })
  .strict();

export const skillSchema = z
  .object({
    skill_id: uuidSchema,
    canonical_name: nonBlankStringSchema,
    category: skillCategorySchema,
    aliases: z.array(z.string()),
    is_active: z.boolean(),
    ...timestampedShape,
  })
  .strict();

export const evidenceReferenceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("FACT"), id: uuidSchema, revision_or_hash: nonBlankStringSchema }).strict(),
  z.object({ type: z.literal("METRIC"), id: uuidSchema, revision_or_hash: nonBlankStringSchema }).strict(),
  z.object({ type: z.literal("PROJECT"), id: uuidSchema, revision_or_hash: nonBlankStringSchema }).strict(),
  z.object({ type: z.literal("SKILL"), id: uuidSchema, revision_or_hash: nonBlankStringSchema }).strict(),
]);

export const experienceSkillSchema = z
  .object({
    experience_skill_id: uuidSchema,
    experience_id: uuidSchema,
    skill_id: uuidSchema,
    evidence_type: evidenceTypeSchema,
    evidence_id: uuidSchema,
    confidence: unitIntervalSchema,
    verification_state: verificationStateSchema,
    ...timestampedShape,
  })
  .strict();

export const bulletSchema = z
  .object({
    bullet_id: uuidSchema,
    experience_id: uuidSchema,
    semantic_label: z.string().nullable(),
    ...archivedShape,
    ...timestampedShape,
  })
  .strict();

export const bulletVersionSchema = z
  .object({
    bullet_version_id: uuidSchema,
    bullet_id: uuidSchema,
    revision_no: positiveRevisionSchema,
    parent_bullet_version_id: nullableUuidSchema,
    text: nonBlankStringSchema,
    language: nonBlankStringSchema,
    target_role: z.string().nullable(),
    target_function: z.string().nullable(),
    target_job_revision_id: nullableUuidSchema,
    keywords: z.array(z.string()),
    created_by: actorTypeSchema,
    created_by_user_id: nullableUuidSchema,
    ai_run_id: nullableUuidSchema,
    verification_status: validationStatusSchema,
    evidence: z.array(evidenceReferenceSchema),
    ...timestampedShape,
  })
  .strict();

export const careerDataRevisionSchema = z
  .object({
    career_data_revision_id: uuidSchema,
    user_id: uuidSchema,
    revision_no: positiveRevisionSchema,
    parent_revision_id: nullableUuidSchema,
    change_summary: nonBlankStringSchema,
    changed_entity_type: nonBlankStringSchema,
    changed_entity_id: uuidSchema,
    actor_type: actorTypeSchema,
    actor_user_id: nullableUuidSchema,
    ...timestampedShape,
  })
  .strict();

export const jobSchema = z
  .object({
    job_id: uuidSchema,
    user_id: uuidSchema,
    canonical_url: z.string().url().nullable(),
    source_platform: z.string().nullable(),
    ...archivedShape,
    ...timestampedShape,
  })
  .strict();

export const jobRevisionSchema = z
  .object({
    job_revision_id: uuidSchema,
    job_id: uuidSchema,
    revision_no: positiveRevisionSchema,
    parent_revision_id: nullableUuidSchema,
    company: nonBlankStringSchema,
    position: nonBlankStringSchema,
    location_text: z.string().nullable(),
    source_url: z.string().url().nullable(),
    jd_raw: nonBlankStringSchema,
    language: z.string().nullable(),
    content_hash: nonBlankStringSchema,
    created_by: actorTypeSchema,
    ...timestampedShape,
  })
  .strict();

export const priorityDimensionSchema = z
  .object({
    dimension_id: uuidSchema,
    jd_analysis_revision_id: uuidSchema,
    dimension: nonBlankStringSchema,
    weight: unitIntervalSchema,
    display_order: displayOrderSchema,
  })
  .strict();

export const requirementSchema = z
  .object({
    requirement_id: uuidSchema,
    jd_analysis_revision_id: uuidSchema,
    category: requirementCategorySchema,
    priority: requirementPrioritySchema,
    text: nonBlankStringSchema,
    normalized_label: z.string().nullable(),
    weight: unitIntervalSchema,
    skills: z.array(z.string()),
    tools: z.array(z.string()),
    source_span_start: z.number().int().nonnegative().nullable(),
    source_span_end: z.number().int().nonnegative().nullable(),
    display_order: displayOrderSchema,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.source_span_start !== null && value.source_span_end !== null && value.source_span_end < value.source_span_start) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["source_span_end"], message: "Source span end precedes start" });
    }
  });

export const jdAnalysisSchema = z
  .object({
    jd_analysis_revision_id: uuidSchema,
    job_id: uuidSchema,
    revision_no: positiveRevisionSchema,
    parent_revision_id: nullableUuidSchema,
    job_revision_id: uuidSchema,
    status: jobAnalysisStatusSchema,
    freshness: artifactFreshnessSchema,
    summary: z.string().nullable(),
    seniority: z.string().nullable(),
    role_archetype: z.string().nullable(),
    industries: z.array(z.string()),
    keywords: z.array(z.string()),
    ai_run_id: nullableUuidSchema,
    created_by: actorTypeSchema,
    priority_dimensions: z.array(priorityDimensionSchema),
    requirements: z.array(requirementSchema),
    ...timestampedShape,
  })
  .strict();

export const matchMetricsSchema = z
  .object({
    evidence_coverage: unitIntervalSchema,
    evidence_strength: unitIntervalSchema,
    resume_alignment: unitIntervalSchema.nullable(),
  })
  .strict();

export const requirementMatchSchema = z
  .object({
    requirement_match_id: uuidSchema,
    resume_match_revision_id: uuidSchema,
    requirement_id: uuidSchema,
    strength: matchStrengthSchema,
    score: unitIntervalSchema,
    explanation: nonBlankStringSchema,
    warnings: z.array(z.string()),
    evidence: z.array(evidenceReferenceSchema),
  })
  .strict();

export const resumeMatchSchema = z
  .object({
    resume_match_revision_id: uuidSchema,
    job_id: uuidSchema,
    revision_no: positiveRevisionSchema,
    parent_revision_id: nullableUuidSchema,
    jd_analysis_revision_id: uuidSchema,
    career_data_revision_id: uuidSchema,
    evaluated_resume_revision_id: nullableUuidSchema,
    freshness: artifactFreshnessSchema,
    metrics: matchMetricsSchema,
    warnings: z.array(z.string()),
    ai_run_id: nullableUuidSchema,
    requirement_matches: z.array(requirementMatchSchema),
    ...timestampedShape,
  })
  .strict();

export const resumeSchema = z
  .object({
    resume_id: uuidSchema,
    user_id: uuidSchema,
    name: nonBlankStringSchema,
    language: nonBlankStringSchema,
    target_role: z.string().nullable(),
    target_job_id: nullableUuidSchema,
    template_id: nonBlankStringSchema,
    status: resumeStatusSchema,
    current_revision_id: nullableUuidSchema,
    ...archivedShape,
    ...mutableTimestampedShape,
  })
  .strict();

export const resumeRevisionBulletSchema = z
  .object({
    resume_revision_bullet_id: uuidSchema,
    resume_item_id: uuidSchema,
    bullet_id: uuidSchema,
    bullet_version_id: uuidSchema,
    display_order: displayOrderSchema,
    visible: z.boolean(),
  })
  .strict();

export const resumeRevisionItemSchema = z
  .object({
    resume_item_id: uuidSchema,
    resume_section_id: uuidSchema,
    source_type: resumeItemSourceTypeSchema,
    source_id: nullableUuidSchema,
    display_order: displayOrderSchema,
    visible: z.boolean(),
    display_fields: jsonObjectSchema,
    bullets: z.array(resumeRevisionBulletSchema),
  })
  .strict();

export const resumeRevisionSectionSchema = z
  .object({
    resume_section_id: uuidSchema,
    resume_revision_id: uuidSchema,
    section_type: resumeSectionTypeSchema,
    title: nonBlankStringSchema,
    display_order: displayOrderSchema,
    visible: z.boolean(),
    style_overrides: jsonObjectSchema,
    items: z.array(resumeRevisionItemSchema),
  })
  .strict();

export const resumeRevisionSchema = z
  .object({
    resume_revision_id: uuidSchema,
    resume_id: uuidSchema,
    revision_no: positiveRevisionSchema,
    parent_revision_id: nullableUuidSchema,
    source_proposal_revision_id: nullableUuidSchema,
    job_revision_id: nullableUuidSchema,
    jd_analysis_revision_id: nullableUuidSchema,
    resume_match_revision_id: nullableUuidSchema,
    career_data_revision_id: uuidSchema,
    freshness: artifactFreshnessSchema,
    actor_type: actorTypeSchema,
    actor_user_id: nullableUuidSchema,
    change_summary: z.string().nullable(),
    sections: z.array(resumeRevisionSectionSchema),
    ...timestampedShape,
  })
  .strict();

export const tailoringPreferencesSchema = z
  .object({
    target_pages: z.number().int().min(1).max(5),
    language: nonBlankStringSchema,
    tone: nonBlankStringSchema,
    include_experience_ids: z.array(uuidSchema),
    exclude_experience_ids: z.array(uuidSchema),
  })
  .strict()
  .superRefine((value, ctx) => {
    const excluded = new Set(value.exclude_experience_ids);
    if (value.include_experience_ids.some((id) => excluded.has(id))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "An experience cannot be both included and excluded" });
    }
  });

export const tailoringRunSchema = z
  .object({
    tailoring_run_id: uuidSchema,
    user_id: uuidSchema,
    resume_id: uuidSchema,
    base_resume_revision_id: uuidSchema,
    job_revision_id: uuidSchema,
    jd_analysis_revision_id: uuidSchema,
    resume_match_revision_id: uuidSchema,
    career_data_revision_id: uuidSchema,
    preferences: tailoringPreferencesSchema,
    async_job_id: nullableUuidSchema,
    ...timestampedShape,
  })
  .strict();

export const tailoringChangeSchema = z
  .object({
    tailoring_change_id: uuidSchema,
    tailoring_proposal_revision_id: uuidSchema,
    change_type: changeTypeSchema,
    review_level: changeReviewLevelSchema,
    target_type: tailoringTargetTypeSchema,
    target_id: nullableUuidSchema,
    original_payload: jsonObjectSchema.nullable(),
    proposed_payload: jsonObjectSchema,
    reason: nonBlankStringSchema,
    verification_status: validationStatusSchema,
    display_order: displayOrderSchema,
    matched_requirement_ids: z.array(uuidSchema),
    evidence: z.array(evidenceReferenceSchema),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.review_level === "BLOCKED" && value.verification_status !== "FAILED") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["verification_status"], message: "BLOCKED changes must fail validation" });
    }
    if (value.review_level === "SAFE" && value.verification_status === "FAILED") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["review_level"], message: "A failed change cannot be SAFE" });
    }
  });

export const tailoringProposalSchema = z
  .object({
    tailoring_proposal_revision_id: uuidSchema,
    tailoring_run_id: uuidSchema,
    revision_no: positiveRevisionSchema,
    parent_revision_id: nullableUuidSchema,
    freshness: artifactFreshnessSchema,
    warnings: z.array(z.string()),
    changes: z.array(tailoringChangeSchema),
    ...timestampedShape,
  })
  .strict();

export const tailoringDecisionSchema = z
  .object({
    decision_id: uuidSchema,
    tailoring_change_id: uuidSchema,
    decision: changeDecisionSchema,
    decided_by_user_id: uuidSchema,
    result_resume_revision_id: nullableUuidSchema,
    note: z.string().nullable(),
    ...timestampedShape,
  })
  .strict();

/** Command boundary includes review_level so the state-machine rule is locally enforceable. */
export const tailoringDecisionCommandSchema = z
  .object({
    tailoring_change_id: uuidSchema,
    proposal_revision_no: positiveRevisionSchema,
    review_level: changeReviewLevelSchema,
    decision: changeDecisionSchema,
    note: z.string().nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.review_level === "BLOCKED" && value.decision === "ACCEPTED") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["decision"], message: "BLOCKED changes cannot be accepted" });
    }
  });

export const validationIssueSchema = z
  .object({
    validation_issue_id: uuidSchema,
    resume_validation_id: uuidSchema,
    code: nonBlankStringSchema,
    severity: validationIssueSeveritySchema,
    message: nonBlankStringSchema,
    target_type: z.string().nullable(),
    target_id: nullableUuidSchema,
    evidence: evidenceReferenceSchema.nullable(),
    acknowledged_at: nullableDateTimeSchema,
    acknowledged_by_user_id: nullableUuidSchema,
  })
  .strict();

export const validationResultSchema = z
  .object({
    resume_validation_id: uuidSchema,
    resume_revision_id: uuidSchema,
    status: validationStatusSchema,
    unsupported_claim_count: z.number().int().nonnegative(),
    needs_review_count: z.number().int().nonnegative(),
    estimated_pages: z.number().int().positive().nullable(),
    has_overflow: z.boolean(),
    validator_version: nonBlankStringSchema,
    async_job_id: nullableUuidSchema,
    issues: z.array(validationIssueSchema),
    ...timestampedShape,
  })
  .strict();

export const resumeExportSchema = z
  .object({
    resume_export_id: uuidSchema,
    resume_revision_id: uuidSchema,
    resume_validation_id: uuidSchema,
    format: exportFormatSchema,
    storage_key: z.string().nullable(),
    content_hash: z.string().nullable(),
    async_job_id: uuidSchema,
    created_by_user_id: uuidSchema,
    ...timestampedShape,
  })
  .strict();

export const applicationSchema = z
  .object({
    application_id: uuidSchema,
    user_id: uuidSchema,
    job_id: uuidSchema,
    job_revision_id: uuidSchema,
    resume_id: nullableUuidSchema,
    resume_revision_id: nullableUuidSchema,
    platform: z.string().nullable(),
    status: applicationStatusSchema,
    submitted_at: nullableDateTimeSchema,
    ...versionedShape,
    ...archivedShape,
    ...mutableTimestampedShape,
  })
  .strict();

export const applicationFieldOptionSchema = z
  .object({ label: nonBlankStringSchema, value: z.string() })
  .strict();

export const applicationFieldSchema = z
  .object({
    application_field_id: uuidSchema,
    application_id: uuidSchema,
    page_url: z.string().url(),
    dom_fingerprint: nonBlankStringSchema,
    label: z.string().nullable(),
    field_type: applicationFieldTypeSchema,
    semantic_type: z.string().nullable(),
    is_required: z.boolean(),
    options: z.array(applicationFieldOptionSchema),
    mapping_level: fieldMappingLevelSchema,
    mapped_source_type: applicationFieldSourceTypeSchema.nullable(),
    mapped_source_id: nullableUuidSchema,
    confidence: unitIntervalSchema.nullable(),
    proposed_value_ciphertext: z.string().nullable(),
    review_state: fieldReviewStateSchema,
    ...versionedShape,
    ...mutableTimestampedShape,
  })
  .strict();

export const dynamicAnswerSchema = z
  .object({
    dynamic_answer_revision_id: uuidSchema,
    application_field_id: uuidSchema,
    revision_no: positiveRevisionSchema,
    parent_revision_id: nullableUuidSchema,
    question: nonBlankStringSchema,
    question_type: z.string().nullable(),
    answer: nonBlankStringSchema,
    job_revision_id: uuidSchema,
    career_data_revision_id: uuidSchema,
    freshness: artifactFreshnessSchema,
    created_by: actorTypeSchema,
    user_edited: z.boolean(),
    ai_run_id: nullableUuidSchema,
    evidence: z.array(evidenceReferenceSchema),
    ...timestampedShape,
  })
  .strict();

export const asyncJobSchema = z
  .object({
    async_job_id: uuidSchema,
    user_id: uuidSchema,
    job_type: asyncJobTypeSchema,
    status: asyncJobStatusSchema,
    progress: z.number().int().min(0).max(100),
    stage: z.string().nullable(),
    input_refs: jsonObjectSchema,
    result_refs: jsonObjectSchema.nullable(),
    error_code: z.string().nullable(),
    error_message_safe: z.string().nullable(),
    model_provider: z.string().nullable(),
    model_name: z.string().nullable(),
    model_run_id: z.string().nullable(),
    prompt_version: z.string().nullable(),
    started_at: nullableDateTimeSchema,
    finished_at: nullableDateTimeSchema,
    ...mutableTimestampedShape,
  })
  .strict();

export const artifactDependencySchema = z
  .object({
    dependency_id: uuidSchema,
    user_id: uuidSchema,
    upstream_type: nonBlankStringSchema,
    upstream_revision_id: uuidSchema,
    downstream_type: nonBlankStringSchema,
    downstream_revision_id: uuidSchema,
    ...timestampedShape,
  })
  .strict();

export const auditEventSchema = z
  .object({
    audit_event_id: uuidSchema,
    user_id: uuidSchema,
    actor_type: actorTypeSchema,
    actor_user_id: nullableUuidSchema,
    event_type: nonBlankStringSchema,
    resource_type: nonBlankStringSchema,
    resource_id: uuidSchema,
    resource_revision_id: nullableUuidSchema,
    reason: z.string().nullable(),
    metadata: jsonObjectSchema,
    ...timestampedShape,
  })
  .strict();

/** AI output: IDs, persistence metadata, and server timestamps are intentionally excluded. */
const aiPriorityDimensionSchema = z
  .object({
    dimension: nonBlankStringSchema,
    weight: unitIntervalSchema,
    display_order: displayOrderSchema,
  })
  .strict();

const aiRequirementSchema = z
  .object({
    category: requirementCategorySchema,
    priority: requirementPrioritySchema,
    text: nonBlankStringSchema,
    normalized_label: z.string().nullable(),
    weight: unitIntervalSchema,
    skills: z.array(z.string()),
    tools: z.array(z.string()),
    source_span_start: z.number().int().nonnegative().nullable(),
    source_span_end: z.number().int().nonnegative().nullable(),
    display_order: displayOrderSchema,
  })
  .strict();

const weightsSumToOne = (weights: number[]): boolean =>
  weights.length > 0 && Math.abs(weights.reduce((sum, weight) => sum + weight, 0) - 1) <= 0.0001;

const hasUniqueDisplayOrder = (items: Array<{ display_order: number }>): boolean =>
  new Set(items.map((item) => item.display_order)).size === items.length;

export const jdAnalysisOutputSchema = z
  .object({
    summary: nonBlankStringSchema,
    seniority: z.string().nullable(),
    role_archetype: z.string().nullable(),
    industries: z.array(z.string()),
    keywords: z.array(z.string()),
    priority_dimensions: z.array(aiPriorityDimensionSchema).min(1),
    requirements: z.array(aiRequirementSchema).min(1),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!weightsSumToOne(value.priority_dimensions.map((item) => item.weight))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["priority_dimensions"], message: "Dimension weights must sum to 1" });
    }
    if (!weightsSumToOne(value.requirements.map((item) => item.weight))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["requirements"], message: "Requirement weights must sum to 1" });
    }
    if (!hasUniqueDisplayOrder(value.requirements)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["requirements"], message: "Requirement display_order values must be unique" });
    }
    value.requirements.forEach((requirement, index) => {
      if (
        requirement.source_span_start !== null &&
        requirement.source_span_end !== null &&
        requirement.source_span_end < requirement.source_span_start
      ) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["requirements", index, "source_span_end"], message: "Source span end precedes start" });
      }
    });
  });

const aiRequirementMatchSchema = z
  .object({
    requirement_id: uuidSchema,
    strength: matchStrengthSchema,
    score: unitIntervalSchema,
    explanation: nonBlankStringSchema,
    warnings: z.array(z.string()),
    evidence: z.array(evidenceReferenceSchema),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.strength === "UNSUPPORTED" && value.evidence.length > 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["evidence"], message: "Unsupported requirements cannot cite supporting evidence" });
    }
    if (value.strength !== "UNSUPPORTED" && value.evidence.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["evidence"], message: "Matched requirements require evidence" });
    }
  });

export const resumeMatchOutputSchema = z
  .object({
    metrics: matchMetricsSchema,
    requirement_matches: z.array(aiRequirementMatchSchema),
    warnings: z.array(z.string()),
  })
  .strict()
  .superRefine((value, ctx) => {
    const ids = value.requirement_matches.map((match) => match.requirement_id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["requirement_matches"], message: "Each requirement may appear only once" });
    }
  });

const aiTailoringChangeSchema = z
  .object({
    change_type: changeTypeSchema,
    review_level: changeReviewLevelSchema,
    target_type: tailoringTargetTypeSchema,
    target_id: nullableUuidSchema,
    original_payload: jsonObjectSchema.nullable(),
    proposed_payload: jsonObjectSchema,
    reason: nonBlankStringSchema,
    verification_status: validationStatusSchema,
    display_order: displayOrderSchema,
    matched_requirement_ids: z.array(uuidSchema),
    evidence: z.array(evidenceReferenceSchema),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.review_level === "BLOCKED" && value.verification_status !== "FAILED") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["verification_status"], message: "BLOCKED change must fail validation" });
    }
    if (value.review_level === "SAFE" && value.verification_status === "FAILED") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["review_level"], message: "Failed change cannot be SAFE" });
    }
    if (value.change_type === "ADD_VERSION" && value.evidence.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["evidence"], message: "New Bullet Versions require evidence" });
    }
  });

export const tailoringProposalOutputSchema = z
  .object({
    warnings: z.array(z.string()),
    changes: z.array(aiTailoringChangeSchema),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!hasUniqueDisplayOrder(value.changes)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["changes"], message: "Change display_order values must be unique" });
    }
  });

const aiValidationIssueSchema = z
  .object({
    code: nonBlankStringSchema,
    severity: validationIssueSeveritySchema,
    message: nonBlankStringSchema,
    target_type: z.string().nullable(),
    target_id: nullableUuidSchema,
    evidence: evidenceReferenceSchema.nullable(),
  })
  .strict();

export const evidenceValidationOutputSchema = z
  .object({
    status: validationStatusSchema,
    unsupported_claim_count: z.number().int().nonnegative(),
    needs_review_count: z.number().int().nonnegative(),
    issues: z.array(aiValidationIssueSchema),
  })
  .strict()
  .superRefine((value, ctx) => {
    const unsupportedCount = value.issues.filter((issue) => issue.code === "UNSUPPORTED_CLAIM").length;
    const hasBlockingIssue = value.issues.some((issue) => issue.severity === "BLOCKING");
    if (value.unsupported_claim_count !== unsupportedCount) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["unsupported_claim_count"], message: "Count must equal UNSUPPORTED_CLAIM issue count" });
    }
    if (hasBlockingIssue && value.status !== "FAILED") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["status"], message: "Blocking issues require FAILED status" });
    }
  });

export type JDAnalysisOutputInput = z.input<typeof jdAnalysisOutputSchema>;
export type JDAnalysisOutputParsed = z.output<typeof jdAnalysisOutputSchema>;
export type ResumeMatchOutputInput = z.input<typeof resumeMatchOutputSchema>;
export type ResumeMatchOutputParsed = z.output<typeof resumeMatchOutputSchema>;
export type TailoringProposalOutputInput = z.input<typeof tailoringProposalOutputSchema>;
export type TailoringProposalOutputParsed = z.output<typeof tailoringProposalOutputSchema>;
export type EvidenceValidationOutputInput = z.input<typeof evidenceValidationOutputSchema>;
export type EvidenceValidationOutputParsed = z.output<typeof evidenceValidationOutputSchema>;
