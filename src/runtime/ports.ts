import type { z } from "zod";
import type {
  BulletVersion,
  CareerDataRevision,
  EvidenceReference,
  EvidenceValidationOutput,
  Experience,
  Fact,
  JDAnalysis,
  JobRevision,
  Metric,
  Project,
  Requirement,
  ResumeMatch,
  ResumeRevision,
  Skill,
  TailoringDecision,
  TailoringProposal,
  TailoringRun,
  UUID,
} from "../domain/types.js";

export interface StructuredGenerationRequest<TSchema extends z.ZodType> {
  schema_name: string;
  schema: TSchema;
  system_prompt: string;
  input: unknown;
  metadata: Record<string, string>;
}

/** Provider adapter returns unknown; the Skill runner owns validation. */
export interface StructuredModel {
  generate<TSchema extends z.ZodType>(request: StructuredGenerationRequest<TSchema>): Promise<unknown>;
}

export interface CareerEvidenceSnapshot {
  career_data_revision: CareerDataRevision;
  experiences: Experience[];
  facts: Fact[];
  metrics: Metric[];
  projects: Project[];
  skills: Skill[];
  bullet_versions: BulletVersion[];
}

export interface NewJDAnalysis {
  job_revision: JobRevision;
  output: unknown;
  model_run_id: string | null;
}

export interface NewResumeMatch {
  analysis: JDAnalysis;
  career_data_revision: CareerDataRevision;
  evaluated_resume_revision_id: UUID | null;
  output: unknown;
  model_run_id: string | null;
}

export interface NewTailoringRun {
  base_resume_revision: ResumeRevision;
  job_revision: JobRevision;
  analysis: JDAnalysis;
  match: ResumeMatch;
  career_data_revision: CareerDataRevision;
  preferences: TailoringRun["preferences"];
}

export interface NewTailoringProposal {
  run: TailoringRun;
  output: unknown;
  validation_output: EvidenceValidationOutput;
  model_run_id: string | null;
}

export interface NewBulletVersion {
  bullet_id: UUID;
  parent_bullet_version_id: UUID | null;
  text: string;
  language: string;
  target_role: string | null;
  target_job_revision_id: UUID | null;
  evidence: EvidenceReference[];
  created_by_user_id: UUID;
}

export interface ApplyProposalTransaction {
  proposal: TailoringProposal;
  base_resume_revision: ResumeRevision;
  decisions: TailoringDecision[];
  new_bullet_versions: NewBulletVersion[];
  actor_user_id: UUID;
}

/**
 * Persistence boundary. Implementations must enforce tenant ownership,
 * optimistic revision checks, immutability, and atomic proposal application.
 */
export interface AiRuntimeRepository {
  get_job_revision(job_revision_id: UUID): Promise<JobRevision>;
  get_jd_analysis(jd_analysis_revision_id: UUID): Promise<JDAnalysis>;
  get_career_evidence(career_data_revision_id: UUID): Promise<CareerEvidenceSnapshot>;
  get_resume_match(resume_match_revision_id: UUID): Promise<ResumeMatch>;
  get_resume_revision(resume_revision_id: UUID): Promise<ResumeRevision>;
  get_tailoring_proposal(tailoring_proposal_revision_id: UUID): Promise<TailoringProposal>;

  save_jd_analysis(input: NewJDAnalysis): Promise<JDAnalysis>;
  save_resume_match(input: NewResumeMatch): Promise<ResumeMatch>;
  create_tailoring_run(input: NewTailoringRun): Promise<TailoringRun>;
  save_tailoring_proposal(input: NewTailoringProposal): Promise<TailoringProposal>;
  apply_proposal_transaction(input: ApplyProposalTransaction): Promise<ResumeRevision>;
}

export interface IdGenerator {
  uuid(): UUID;
}

export interface Clock {
  now(): string;
}

export interface RequirementEvidenceContext {
  requirement: Requirement;
  candidate_evidence: EvidenceReference[];
}
