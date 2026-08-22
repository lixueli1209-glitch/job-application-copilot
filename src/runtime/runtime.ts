import type {
  JDAnalysis,
  ResumeMatch,
  ResumeRevision,
  TailoringPreferences,
  TailoringProposal,
  UUID,
} from "../domain/types.js";
import { RuntimeError } from "./errors.js";
import type { AiRuntimeRepository, Clock, IdGenerator, StructuredModel } from "./ports.js";
import { applyProposalReview, type ApplyProposalCommand } from "./review.js";
import {
  runEvidenceValidationSkill,
  runJDAnalysisSkill,
  runResumeMatchSkill,
  runTailoringSkill,
} from "./skills.js";

export interface AiRuntimeDependencies {
  model: StructuredModel;
  repository: AiRuntimeRepository;
  ids: IdGenerator;
  clock: Clock;
}

function assertCurrent(resource: { freshness: "CURRENT" | "STALE" | "OUTDATED" }, label: string): void {
  if (resource.freshness !== "CURRENT") {
    throw new RuntimeError("ARTIFACT_STALE", `${label} is ${resource.freshness}`, { freshness: resource.freshness });
  }
}

export class AiRuntime {
  readonly #model: StructuredModel;
  readonly #repository: AiRuntimeRepository;
  readonly #ids: IdGenerator;
  readonly #clock: Clock;

  constructor(dependencies: AiRuntimeDependencies) {
    this.#model = dependencies.model;
    this.#repository = dependencies.repository;
    this.#ids = dependencies.ids;
    this.#clock = dependencies.clock;
  }

  async analyze_job(jobRevisionId: UUID): Promise<JDAnalysis> {
    const job = await this.#repository.get_job_revision(jobRevisionId);
    const output = await runJDAnalysisSkill(this.#model, job);
    return this.#repository.save_jd_analysis({ job_revision: job, output, model_run_id: null });
  }

  async match_experience(input: {
    jd_analysis_revision_id: UUID;
    career_data_revision_id: UUID;
    evaluated_resume_revision_id: UUID | null;
  }): Promise<ResumeMatch> {
    const analysis = await this.#repository.get_jd_analysis(input.jd_analysis_revision_id);
    assertCurrent(analysis, "JD Analysis");
    const evidence = await this.#repository.get_career_evidence(input.career_data_revision_id);
    const evaluatedResume = input.evaluated_resume_revision_id
      ? await this.#repository.get_resume_revision(input.evaluated_resume_revision_id)
      : null;
    if (evaluatedResume) assertCurrent(evaluatedResume, "Resume Revision");

    const output = await runResumeMatchSkill(this.#model, analysis, evidence, evaluatedResume);
    return this.#repository.save_resume_match({
      analysis,
      career_data_revision: evidence.career_data_revision,
      evaluated_resume_revision_id: evaluatedResume?.resume_revision_id ?? null,
      output,
      model_run_id: null,
    });
  }

  async tailor_resume(input: {
    job_revision_id: UUID;
    jd_analysis_revision_id: UUID;
    resume_match_revision_id: UUID;
    career_data_revision_id: UUID;
    base_resume_revision_id: UUID;
    preferences: TailoringPreferences;
  }): Promise<TailoringProposal> {
    const [job, analysis, match, evidence, baseResume] = await Promise.all([
      this.#repository.get_job_revision(input.job_revision_id),
      this.#repository.get_jd_analysis(input.jd_analysis_revision_id),
      this.#repository.get_resume_match(input.resume_match_revision_id),
      this.#repository.get_career_evidence(input.career_data_revision_id),
      this.#repository.get_resume_revision(input.base_resume_revision_id),
    ]);

    assertCurrent(analysis, "JD Analysis");
    assertCurrent(match, "Resume Match");
    assertCurrent(baseResume, "Resume Revision");

    if (analysis.job_revision_id !== job.job_revision_id) {
      throw new RuntimeError("REVISION_MISMATCH", "JD Analysis was not created from the selected Job Revision");
    }
    if (match.jd_analysis_revision_id !== analysis.jd_analysis_revision_id) {
      throw new RuntimeError("REVISION_MISMATCH", "Resume Match was not created from the selected JD Analysis");
    }
    if (match.career_data_revision_id !== evidence.career_data_revision.career_data_revision_id) {
      throw new RuntimeError("REVISION_MISMATCH", "Resume Match used a different Career Data Revision");
    }

    const run = await this.#repository.create_tailoring_run({
      base_resume_revision: baseResume,
      job_revision: job,
      analysis,
      match,
      career_data_revision: evidence.career_data_revision,
      preferences: input.preferences,
    });
    const output = await runTailoringSkill(this.#model, {
      job,
      analysis,
      match,
      evidence,
      base_resume: baseResume,
      preferences: input.preferences,
    });
    const validation = await runEvidenceValidationSkill(this.#model, {
      proposed_content: output,
      evidence,
    });

    if (validation.unsupported_claim_count > 0) {
      const blockedTargets = new Set(
        output.changes.filter((change) => change.review_level === "BLOCKED").map((change) => change.target_id),
      );
      const unclassifiedIssue = validation.issues.find(
        (issue) => issue.code === "UNSUPPORTED_CLAIM" && !blockedTargets.has(issue.target_id),
      );
      if (unclassifiedIssue) {
        throw new RuntimeError("AI_OUTPUT_INVALID", "Unsupported claim was not represented as a BLOCKED change", {
          target_id: unclassifiedIssue.target_id,
        });
      }
    }

    return this.#repository.save_tailoring_proposal({
      run,
      output,
      validation_output: validation,
      model_run_id: null,
    });
  }

  apply_proposal(command: ApplyProposalCommand): Promise<ResumeRevision> {
    return applyProposalReview(this.#repository, this.#ids, this.#clock, command);
  }
}
