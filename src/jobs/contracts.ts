import { z } from "zod";
import { asyncJobTypeSchema, tailoringPreferencesSchema, uuidSchema } from "../domain/schemas.js";

export const jdAnalysisJobInputSchema = z
  .object({ job_revision_id: uuidSchema })
  .strict();

export const experienceMatchJobInputSchema = z
  .object({
    jd_analysis_revision_id: uuidSchema,
    career_data_revision_id: uuidSchema,
    evaluated_resume_revision_id: uuidSchema.nullable(),
  })
  .strict();

export const resumeTailoringJobInputSchema = z
  .object({
    job_revision_id: uuidSchema,
    jd_analysis_revision_id: uuidSchema,
    resume_match_revision_id: uuidSchema,
    career_data_revision_id: uuidSchema,
    base_resume_revision_id: uuidSchema,
    preferences: tailoringPreferencesSchema,
  })
  .strict();

export const evidenceValidationJobInputSchema = z
  .object({
    career_data_revision_id: uuidSchema,
    tailoring_proposal_revision_id: uuidSchema,
  })
  .strict();

export const resumeExportJobInputSchema = z
  .object({
    resume_revision_id: uuidSchema,
    resume_validation_id: uuidSchema,
    format: z.literal("PDF"),
  })
  .strict();

export const dynamicAnswerJobInputSchema = z
  .object({
    application_field_id: uuidSchema,
    job_revision_id: uuidSchema,
    career_data_revision_id: uuidSchema,
  })
  .strict();

export const asyncJobCommandSchema = z.discriminatedUnion("job_type", [
  z.object({ job_type: z.literal("JD_ANALYSIS"), input_refs: jdAnalysisJobInputSchema }).strict(),
  z.object({ job_type: z.literal("EXPERIENCE_MATCH"), input_refs: experienceMatchJobInputSchema }).strict(),
  z.object({ job_type: z.literal("RESUME_TAILORING"), input_refs: resumeTailoringJobInputSchema }).strict(),
  z.object({ job_type: z.literal("EVIDENCE_VALIDATION"), input_refs: evidenceValidationJobInputSchema }).strict(),
  z.object({ job_type: z.literal("RESUME_EXPORT"), input_refs: resumeExportJobInputSchema }).strict(),
  z.object({ job_type: z.literal("DYNAMIC_ANSWER"), input_refs: dynamicAnswerJobInputSchema }).strict(),
]);

export const asyncJobResultRefsSchema = z.record(z.string(), z.string().uuid());

export type AsyncJobCommand = z.infer<typeof asyncJobCommandSchema>;
export type JDAnalysisJobInput = z.infer<typeof jdAnalysisJobInputSchema>;
export type ExperienceMatchJobInput = z.infer<typeof experienceMatchJobInputSchema>;
export type ResumeTailoringJobInput = z.infer<typeof resumeTailoringJobInputSchema>;

export function assertKnownJobType(value: unknown): void {
  asyncJobTypeSchema.parse(value);
}
