import { describe, expect, it } from "vitest";
import type {
  CareerDataRevision,
  Fact,
  JDAnalysis,
  JDAnalysisOutput,
  JobRevision,
  ResumeMatch,
  ResumeRevision,
  TailoringProposal,
  TailoringRun,
  UUID,
} from "../domain/types.js";
import type {
  AiRuntimeRepository,
  ApplyProposalTransaction,
  CareerEvidenceSnapshot,
  Clock,
  IdGenerator,
  NewJDAnalysis,
  NewResumeMatch,
  NewTailoringProposal,
  NewTailoringRun,
  StructuredGenerationRequest,
  StructuredModel,
} from "./ports.js";
import { AiRuntime } from "./runtime.js";
import { runJDAnalysisSkill } from "./skills.js";

const uuid = (value: number): UUID => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const now = "2026-08-21T10:00:00.000Z";

class QueueModel implements StructuredModel {
  readonly #outputs: unknown[];

  constructor(outputs: unknown[]) {
    this.#outputs = [...outputs];
  }

  async generate<TSchema extends import("zod").z.ZodType>(
    _request: StructuredGenerationRequest<TSchema>,
  ): Promise<unknown> {
    if (this.#outputs.length === 0) throw new Error("No fake model output queued");
    return this.#outputs.shift();
  }
}

class SequentialIds implements IdGenerator {
  #next = 900;
  uuid(): UUID {
    return uuid(this.#next++);
  }
}

const fixedClock: Clock = { now: () => now };

const jobRevision: JobRevision = {
  job_revision_id: uuid(1),
  job_id: uuid(2),
  revision_no: 1,
  parent_revision_id: null,
  company: "Example Co.",
  position: "Growth Operations Intern",
  location_text: "Shanghai",
  source_url: "https://example.com/jobs/1",
  jd_raw: "Analyze data and own creator operations.",
  language: "en",
  content_hash: "hash-1",
  created_by: "USER",
  created_at: now,
};

const careerRevision: CareerDataRevision = {
  career_data_revision_id: uuid(3),
  user_id: uuid(4),
  revision_no: 1,
  parent_revision_id: null,
  change_summary: "Initial evidence",
  changed_entity_type: "FACT",
  changed_entity_id: uuid(5),
  actor_type: "USER",
  actor_user_id: uuid(4),
  created_at: now,
};

const fact: Fact = {
  fact_id: uuid(5),
  experience_id: uuid(6),
  fact_type: "OWNERSHIP",
  content: "Owned creator operations for Malaysia.",
  source_type: "USER",
  source_locator: null,
  verification_state: "VERIFIED",
  verified_at: now,
  verified_by_user_id: uuid(4),
  supersedes_fact_id: null,
  archived_at: null,
  created_at: now,
};

const evidence: CareerEvidenceSnapshot = {
  career_data_revision: careerRevision,
  experiences: [
    {
      experience_id: uuid(6),
      user_id: uuid(4),
      experience_type: "INTERNSHIP",
      organization: "EcoFlow",
      position: "Operations Intern",
      location_text: "Malaysia",
      start_date: "2025-01-01",
      start_precision: "MONTH",
      end_date: "2025-06-01",
      end_precision: "MONTH",
      is_current: false,
      summary: "Creator operations",
      source_type: "USER",
      verification_state: "VERIFIED",
      version: 1,
      archived_at: null,
      created_at: now,
      updated_at: now,
    },
  ],
  facts: [fact],
  metrics: [],
  projects: [],
  skills: [],
  bullet_versions: [],
};

const baseResume: ResumeRevision = {
  resume_revision_id: uuid(7),
  resume_id: uuid(8),
  revision_no: 1,
  parent_revision_id: null,
  source_proposal_revision_id: null,
  job_revision_id: null,
  jd_analysis_revision_id: null,
  resume_match_revision_id: null,
  career_data_revision_id: careerRevision.career_data_revision_id,
  freshness: "CURRENT",
  actor_type: "USER",
  actor_user_id: uuid(4),
  change_summary: "Base",
  sections: [],
  created_at: now,
};

const jdOutput = {
  summary: "Growth operations role",
  seniority: "Intern",
  role_archetype: "Operations",
  industries: ["Consumer technology"],
  keywords: ["creator operations"],
  priority_dimensions: [{ dimension: "Creator Operations", weight: 1, display_order: 0 }],
  requirements: [
    {
      category: "MUST_HAVE",
      priority: "CRITICAL",
      text: "Own creator operations",
      normalized_label: "Creator Operations",
      weight: 1,
      skills: ["Creator Operations"],
      tools: [],
      source_span_start: 17,
      source_span_end: 39,
      display_order: 0,
    },
  ],
} satisfies JDAnalysisOutput;

class MemoryRepository implements AiRuntimeRepository {
  analysis: JDAnalysis | null = null;
  match: ResumeMatch | null = null;
  run: TailoringRun | null = null;
  proposal: TailoringProposal | null = null;
  applied: ApplyProposalTransaction | null = null;

  async get_job_revision(): Promise<JobRevision> {
    return jobRevision;
  }
  async get_jd_analysis(): Promise<JDAnalysis> {
    if (!this.analysis) throw new Error("Missing analysis");
    return this.analysis;
  }
  async get_career_evidence(): Promise<CareerEvidenceSnapshot> {
    return evidence;
  }
  async get_resume_match(): Promise<ResumeMatch> {
    if (!this.match) throw new Error("Missing match");
    return this.match;
  }
  async get_resume_revision(): Promise<ResumeRevision> {
    return baseResume;
  }
  async get_tailoring_proposal(): Promise<TailoringProposal> {
    if (!this.proposal) throw new Error("Missing proposal");
    return this.proposal;
  }

  async save_jd_analysis(input: NewJDAnalysis): Promise<JDAnalysis> {
    const output = jdOutput;
    const analysis: JDAnalysis = {
      jd_analysis_revision_id: uuid(10),
      job_id: input.job_revision.job_id,
      revision_no: 1,
      parent_revision_id: null,
      job_revision_id: input.job_revision.job_revision_id,
      status: "READY",
      freshness: "CURRENT",
      summary: output.summary,
      seniority: output.seniority,
      role_archetype: output.role_archetype,
      industries: output.industries,
      keywords: output.keywords,
      ai_run_id: null,
      created_by: "AI",
      priority_dimensions: output.priority_dimensions.map((item) => ({
        ...item,
        dimension_id: uuid(11),
        jd_analysis_revision_id: uuid(10),
      })),
      requirements: output.requirements.map((item) => ({
        ...item,
        requirement_id: uuid(12),
        jd_analysis_revision_id: uuid(10),
      })),
      created_at: now,
    };
    this.analysis = analysis;
    return analysis;
  }

  async save_resume_match(input: NewResumeMatch): Promise<ResumeMatch> {
    const output = input.output as {
      metrics: ResumeMatch["metrics"];
      requirement_matches: Array<Omit<ResumeMatch["requirement_matches"][number], "requirement_match_id" | "resume_match_revision_id">>;
      warnings: string[];
    };
    this.match = {
      resume_match_revision_id: uuid(20),
      job_id: input.analysis.job_id,
      revision_no: 1,
      parent_revision_id: null,
      jd_analysis_revision_id: input.analysis.jd_analysis_revision_id,
      career_data_revision_id: input.career_data_revision.career_data_revision_id,
      evaluated_resume_revision_id: input.evaluated_resume_revision_id,
      freshness: "CURRENT",
      metrics: output.metrics,
      warnings: output.warnings,
      ai_run_id: null,
      requirement_matches: output.requirement_matches.map((item) => ({
        ...item,
        requirement_match_id: uuid(21),
        resume_match_revision_id: uuid(20),
      })),
      created_at: now,
    };
    return this.match;
  }

  async create_tailoring_run(input: NewTailoringRun): Promise<TailoringRun> {
    this.run = {
      tailoring_run_id: uuid(30),
      user_id: input.career_data_revision.user_id,
      resume_id: input.base_resume_revision.resume_id,
      base_resume_revision_id: input.base_resume_revision.resume_revision_id,
      job_revision_id: input.job_revision.job_revision_id,
      jd_analysis_revision_id: input.analysis.jd_analysis_revision_id,
      resume_match_revision_id: input.match.resume_match_revision_id,
      career_data_revision_id: input.career_data_revision.career_data_revision_id,
      preferences: input.preferences,
      async_job_id: null,
      created_at: now,
    };
    return this.run;
  }

  async save_tailoring_proposal(input: NewTailoringProposal): Promise<TailoringProposal> {
    const output = input.output as {
      warnings: string[];
      changes: Array<Omit<TailoringProposal["changes"][number], "tailoring_change_id" | "tailoring_proposal_revision_id">>;
    };
    this.proposal = {
      tailoring_proposal_revision_id: uuid(40),
      tailoring_run_id: input.run.tailoring_run_id,
      revision_no: 1,
      parent_revision_id: null,
      freshness: "CURRENT",
      warnings: output.warnings,
      changes: output.changes.map((item) => ({
        ...item,
        tailoring_change_id: uuid(41),
        tailoring_proposal_revision_id: uuid(40),
      })),
      created_at: now,
    };
    return this.proposal;
  }

  async apply_proposal_transaction(input: ApplyProposalTransaction): Promise<ResumeRevision> {
    this.applied = input;
    return {
      ...input.base_resume_revision,
      resume_revision_id: uuid(50),
      revision_no: 2,
      parent_revision_id: input.base_resume_revision.resume_revision_id,
      source_proposal_revision_id: input.proposal.tailoring_proposal_revision_id,
      actor_type: "USER",
      actor_user_id: input.actor_user_id,
      change_summary: "Applied tailoring proposal",
    };
  }
}

describe("AI Runtime", () => {
  it("rejects malformed structured AI output before persistence", async () => {
    const model = new QueueModel([{ summary: "missing required fields" }]);
    await expect(runJDAnalysisSkill(model, jobRevision)).rejects.toMatchObject({
      code: "AI_OUTPUT_INVALID",
    });
  });

  it("runs analysis, matching, tailoring, validation, and proposal application", async () => {
    const requirementId = uuid(12);
    const bulletId = uuid(60);
    const model = new QueueModel([
      jdOutput,
      {
        metrics: { evidence_coverage: 1, evidence_strength: 0.9, resume_alignment: null },
        requirement_matches: [
          {
            requirement_id: requirementId,
            strength: "STRONG",
            score: 0.9,
            explanation: "Verified ownership evidence",
            warnings: [],
            evidence: [{ type: "FACT", id: fact.fact_id, revision_or_hash: fact.fact_id }],
          },
        ],
        warnings: [],
      },
      {
        warnings: [],
        changes: [
          {
            change_type: "ADD_VERSION",
            review_level: "REVIEW_REQUIRED",
            target_type: "BULLET",
            target_id: bulletId,
            original_payload: null,
            proposed_payload: {
              bullet_id: bulletId,
              parent_bullet_version_id: null,
              text: "Owned creator operations for the Malaysia market.",
              language: "en",
              target_role: "Growth Operations Intern",
              target_job_revision_id: jobRevision.job_revision_id,
            },
            reason: "Align truthful ownership evidence to the JD",
            verification_status: "PASSED",
            display_order: 0,
            matched_requirement_ids: [requirementId],
            evidence: [{ type: "FACT", id: fact.fact_id, revision_or_hash: fact.fact_id }],
          },
        ],
      },
      {
        status: "PASSED",
        unsupported_claim_count: 0,
        needs_review_count: 1,
        issues: [
          {
            code: "MATERIAL_CHANGE_REVIEW",
            severity: "WARNING",
            message: "User review required",
            target_type: "BULLET",
            target_id: bulletId,
            evidence: { type: "FACT", id: fact.fact_id, revision_or_hash: fact.fact_id },
          },
        ],
      },
    ]);
    const repository = new MemoryRepository();
    const runtime = new AiRuntime({ model, repository, ids: new SequentialIds(), clock: fixedClock });

    const analysis = await runtime.analyze_job(jobRevision.job_revision_id);
    const match = await runtime.match_experience({
      jd_analysis_revision_id: analysis.jd_analysis_revision_id,
      career_data_revision_id: careerRevision.career_data_revision_id,
      evaluated_resume_revision_id: null,
    });
    const proposal = await runtime.tailor_resume({
      job_revision_id: jobRevision.job_revision_id,
      jd_analysis_revision_id: analysis.jd_analysis_revision_id,
      resume_match_revision_id: match.resume_match_revision_id,
      career_data_revision_id: careerRevision.career_data_revision_id,
      base_resume_revision_id: baseResume.resume_revision_id,
      preferences: {
        target_pages: 1,
        language: "en",
        tone: "concise",
        include_experience_ids: [],
        exclude_experience_ids: [],
      },
    });
    const nextResume = await runtime.apply_proposal({
      tailoring_proposal_revision_id: proposal.tailoring_proposal_revision_id,
      expected_base_resume_revision_id: baseResume.resume_revision_id,
      actor_user_id: uuid(4),
      decisions: [
        {
          tailoring_change_id: proposal.changes[0]!.tailoring_change_id,
          decision: "ACCEPTED",
          note: null,
        },
      ],
    });

    expect(nextResume.revision_no).toBe(2);
    expect(repository.applied?.new_bullet_versions).toHaveLength(1);
    expect(repository.applied?.decisions[0]?.decision).toBe("ACCEPTED");
  });

  it("prohibits accepting a BLOCKED change", async () => {
    const repository = new MemoryRepository();
    repository.proposal = {
      tailoring_proposal_revision_id: uuid(70),
      tailoring_run_id: uuid(71),
      revision_no: 1,
      parent_revision_id: null,
      freshness: "CURRENT",
      warnings: [],
      changes: [
        {
          tailoring_change_id: uuid(72),
          tailoring_proposal_revision_id: uuid(70),
          change_type: "ADD_VERSION",
          review_level: "BLOCKED",
          target_type: "BULLET",
          target_id: uuid(73),
          original_payload: null,
          proposed_payload: {},
          reason: "Unsupported skill",
          verification_status: "FAILED",
          display_order: 0,
          matched_requirement_ids: [],
          evidence: [],
        },
      ],
      created_at: now,
    };
    const runtime = new AiRuntime({
      model: new QueueModel([]),
      repository,
      ids: new SequentialIds(),
      clock: fixedClock,
    });

    await expect(
      runtime.apply_proposal({
        tailoring_proposal_revision_id: uuid(70),
        expected_base_resume_revision_id: baseResume.resume_revision_id,
        actor_user_id: uuid(4),
        decisions: [{ tailoring_change_id: uuid(72), decision: "ACCEPTED", note: null }],
      }),
    ).rejects.toMatchObject({ code: "BLOCKED_CHANGE" });
  });
});
