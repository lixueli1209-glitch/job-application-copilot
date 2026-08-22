import type { JsonObject } from "../domain/types.js";
import type { AiRuntime } from "../runtime/runtime.js";
import {
  experienceMatchJobInputSchema,
  jdAnalysisJobInputSchema,
  resumeTailoringJobInputSchema,
} from "./contracts.js";
import type { AsyncJobHandler, AsyncJobHandlerRegistry } from "./worker.js";
import type {Database} from "../db/client.js";
import {createResumeExportHandler} from "./resume-export-handler.js";

const jdAnalysisHandler = (runtime: AiRuntime): AsyncJobHandler => async (input, context) => {
  const parsed = jdAnalysisJobInputSchema.parse(input);
  await context.report_progress(10, "Analyzing job description");
  const analysis = await runtime.analyze_job(parsed.job_revision_id);
  await context.report_progress(100, "JD analysis complete");
  return { jd_analysis_revision_id: analysis.jd_analysis_revision_id };
};

const experienceMatchHandler = (runtime: AiRuntime): AsyncJobHandler => async (input, context) => {
  const parsed = experienceMatchJobInputSchema.parse(input);
  await context.report_progress(10, "Loading career evidence");
  const match = await runtime.match_experience(parsed);
  await context.report_progress(100, "Experience matching complete");
  return { resume_match_revision_id: match.resume_match_revision_id };
};

const resumeTailoringHandler = (runtime: AiRuntime): AsyncJobHandler => async (input, context) => {
  const parsed = resumeTailoringJobInputSchema.parse(input);
  await context.report_progress(10, "Preparing tailoring context");
  const proposal = await runtime.tailor_resume(parsed);
  await context.report_progress(100, "Tailoring proposal complete");
  return { tailoring_proposal_revision_id: proposal.tailoring_proposal_revision_id };
};

export function createRuntimeJobHandlers(runtime: AiRuntime,database?:Database): AsyncJobHandlerRegistry {
  return {
    JD_ANALYSIS: jdAnalysisHandler(runtime),
    EXPERIENCE_MATCH: experienceMatchHandler(runtime),
    RESUME_TAILORING: resumeTailoringHandler(runtime),
    ...(database?{RESUME_EXPORT:createResumeExportHandler(database)}:{}),
  };
}

export function asJsonObject(value: Record<string, string>): JsonObject {
  return value;
}
