import type { z } from "zod";
import {
  evidenceValidationOutputSchema,
  jdAnalysisOutputSchema,
  resumeMatchOutputSchema,
  tailoringProposalOutputSchema,
} from "../domain/schemas.js";
import type {
  EvidenceValidationOutput,
  JDAnalysis,
  JDAnalysisOutput,
  JobRevision,
  ResumeMatch,
  ResumeMatchOutput,
  ResumeRevision,
  TailoringPreferences,
  TailoringProposalOutput,
} from "../domain/types.js";
import { RuntimeError } from "./errors.js";
import type { CareerEvidenceSnapshot, StructuredModel } from "./ports.js";
import {
  EVIDENCE_VALIDATION_SYSTEM_PROMPT,
  JD_ANALYSIS_SYSTEM_PROMPT,
  RESUME_MATCH_SYSTEM_PROMPT,
  RESUME_TAILORING_SYSTEM_PROMPT,
} from "./prompts.js";

function parseAiOutput<TSchema extends z.ZodType>(schema: TSchema, value: unknown, schemaName: string): z.output<TSchema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new RuntimeError("AI_OUTPUT_INVALID", `AI output failed ${schemaName} validation`, {
      schema_name: schemaName,
      issues: result.error.issues,
    });
  }
  return result.data;
}

function evidenceSnapshotForModel(snapshot: CareerEvidenceSnapshot): object {
  return {
    career_data_revision_id: snapshot.career_data_revision.career_data_revision_id,
    experiences: snapshot.experiences.map((item) => ({
      experience_id: item.experience_id,
      experience_type: item.experience_type,
      organization: item.organization,
      position: item.position,
      start_date: item.start_date,
      end_date: item.end_date,
      summary: item.summary,
      verification_state: item.verification_state,
    })),
    facts: snapshot.facts.map((item) => ({
      type: "FACT",
      id: item.fact_id,
      revision_or_hash: item.fact_id,
      experience_id: item.experience_id,
      fact_type: item.fact_type,
      content: item.content,
      verification_state: item.verification_state,
    })),
    metrics: snapshot.metrics.map((item) => ({
      type: "METRIC",
      id: item.metric_id,
      revision_or_hash: item.metric_id,
      experience_id: item.experience_id,
      metric_name: item.metric_name,
      value_numeric: item.value_numeric,
      value_text: item.value_text,
      unit: item.unit,
      context: item.context,
      verification_state: item.verification_state,
    })),
    projects: snapshot.projects.map((item) => ({
      type: "PROJECT",
      id: item.project_id,
      revision_or_hash: String(item.version),
      experience_id: item.experience_id,
      name: item.name,
      role: item.role,
      description: item.description,
      verification_state: item.verification_state,
    })),
    skills: snapshot.skills.map((item) => ({
      type: "SKILL",
      id: item.skill_id,
      revision_or_hash: item.skill_id,
      canonical_name: item.canonical_name,
      category: item.category,
    })),
    bullet_versions: snapshot.bullet_versions.map((item) => ({
      bullet_version_id: item.bullet_version_id,
      bullet_id: item.bullet_id,
      text: item.text,
      language: item.language,
      evidence: item.evidence,
      verification_status: item.verification_status,
    })),
  };
}

export async function runJDAnalysisSkill(model: StructuredModel, job: JobRevision): Promise<JDAnalysisOutput> {
  const raw = await model.generate({
    schema_name: "jd_analysis_output_v1",
    schema: jdAnalysisOutputSchema,
    system_prompt: JD_ANALYSIS_SYSTEM_PROMPT,
    input: {
      job_revision_id: job.job_revision_id,
      company: job.company,
      position: job.position,
      location_text: job.location_text,
      language: job.language,
      jd_raw: job.jd_raw,
    },
    metadata: { job_revision_id: job.job_revision_id },
  });
  return parseAiOutput(jdAnalysisOutputSchema, raw, "jd_analysis_output_v1");
}

export async function runResumeMatchSkill(
  model: StructuredModel,
  analysis: JDAnalysis,
  evidence: CareerEvidenceSnapshot,
  evaluatedResume: ResumeRevision | null,
): Promise<ResumeMatchOutput> {
  const raw = await model.generate({
    schema_name: "resume_match_output_v1",
    schema: resumeMatchOutputSchema,
    system_prompt: RESUME_MATCH_SYSTEM_PROMPT,
    input: {
      jd_analysis_revision_id: analysis.jd_analysis_revision_id,
      requirements: analysis.requirements,
      career_evidence: evidenceSnapshotForModel(evidence),
      evaluated_resume: evaluatedResume,
    },
    metadata: {
      jd_analysis_revision_id: analysis.jd_analysis_revision_id,
      career_data_revision_id: evidence.career_data_revision.career_data_revision_id,
    },
  });
  return parseAiOutput(resumeMatchOutputSchema, raw, "resume_match_output_v1");
}

export async function runTailoringSkill(
  model: StructuredModel,
  input: {
    job: JobRevision;
    analysis: JDAnalysis;
    match: ResumeMatch;
    evidence: CareerEvidenceSnapshot;
    base_resume: ResumeRevision;
    preferences: TailoringPreferences;
  },
): Promise<TailoringProposalOutput> {
  const raw = await model.generate({
    schema_name: "tailoring_proposal_output_v1",
    schema: tailoringProposalOutputSchema,
    system_prompt: RESUME_TAILORING_SYSTEM_PROMPT,
    input: {
      job_revision: input.job,
      analysis: input.analysis,
      match: input.match,
      career_evidence: evidenceSnapshotForModel(input.evidence),
      base_resume: input.base_resume,
      preferences: input.preferences,
    },
    metadata: {
      job_revision_id: input.job.job_revision_id,
      resume_match_revision_id: input.match.resume_match_revision_id,
      base_resume_revision_id: input.base_resume.resume_revision_id,
    },
  });
  return parseAiOutput(tailoringProposalOutputSchema, raw, "tailoring_proposal_output_v1");
}

export async function runEvidenceValidationSkill(
  model: StructuredModel,
  input: {
    proposed_content: unknown;
    evidence: CareerEvidenceSnapshot;
  },
): Promise<EvidenceValidationOutput> {
  const raw = await model.generate({
    schema_name: "evidence_validation_output_v1",
    schema: evidenceValidationOutputSchema,
    system_prompt: EVIDENCE_VALIDATION_SYSTEM_PROMPT,
    input: {
      proposed_content: input.proposed_content,
      career_evidence: evidenceSnapshotForModel(input.evidence),
    },
    metadata: {
      career_data_revision_id: input.evidence.career_data_revision.career_data_revision_id,
    },
  });
  return parseAiOutput(evidenceValidationOutputSchema, raw, "evidence_validation_output_v1");
}
