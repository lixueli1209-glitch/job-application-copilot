import { z } from "zod";
import { changeDecisionSchema, uuidSchema } from "../domain/schemas.js";
import type {
  ResumeRevision,
  TailoringDecision,
  TailoringProposal,
  UUID,
} from "../domain/types.js";
import { CHANGE_DECISION_TRANSITIONS } from "../domain/enums.js";
import { RuntimeError } from "./errors.js";
import type { AiRuntimeRepository, Clock, IdGenerator, NewBulletVersion } from "./ports.js";

const bulletChangePayloadSchema = z
  .object({
    bullet_id: uuidSchema,
    parent_bullet_version_id: uuidSchema.nullable(),
    text: z.string().trim().min(1),
    language: z.string().trim().min(1),
    target_role: z.string().nullable(),
    target_job_revision_id: uuidSchema.nullable(),
  })
  .strict();

export interface ProposalReviewCommand {
  tailoring_change_id: UUID;
  decision: "ACCEPTED" | "REJECTED" | "CORRECTED" | "REMOVED";
  note: string | null;
  corrected_bullet?: z.input<typeof bulletChangePayloadSchema>;
}

export interface ApplyProposalCommand {
  tailoring_proposal_revision_id: UUID;
  expected_base_resume_revision_id: UUID;
  actor_user_id: UUID;
  decisions: ProposalReviewCommand[];
}

function buildNewBulletVersion(
  payload: unknown,
  change: TailoringProposal["changes"][number],
  actorUserId: UUID,
): NewBulletVersion {
  const parsed = bulletChangePayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new RuntimeError("AI_OUTPUT_INVALID", "Accepted Bullet change has an invalid payload", {
      tailoring_change_id: change.tailoring_change_id,
      issues: parsed.error.issues,
    });
  }
  if (change.evidence.length === 0) {
    throw new RuntimeError("EVIDENCE_REQUIRED", "A new Bullet Version requires evidence", {
      tailoring_change_id: change.tailoring_change_id,
    });
  }
  return {
    ...parsed.data,
    evidence: change.evidence,
    created_by_user_id: actorUserId,
  };
}

export async function applyProposalReview(
  repository: AiRuntimeRepository,
  ids: IdGenerator,
  clock: Clock,
  command: ApplyProposalCommand,
): Promise<ResumeRevision> {
  const proposal = await repository.get_tailoring_proposal(command.tailoring_proposal_revision_id);
  const changesById = new Map(proposal.changes.map((change) => [change.tailoring_change_id, change]));
  const seen = new Set<UUID>();
  const decisions: TailoringDecision[] = [];
  const newBulletVersions: NewBulletVersion[] = [];

  for (const requested of command.decisions) {
    if (seen.has(requested.tailoring_change_id)) {
      throw new RuntimeError("INVALID_DECISION", "A change may be decided only once per command", {
        tailoring_change_id: requested.tailoring_change_id,
      });
    }
    seen.add(requested.tailoring_change_id);

    const change = changesById.get(requested.tailoring_change_id);
    if (!change) {
      throw new RuntimeError("INVALID_DECISION", "Decision references a change outside the proposal", {
        tailoring_change_id: requested.tailoring_change_id,
      });
    }

    const decision = changeDecisionSchema.parse(requested.decision);
    if (!CHANGE_DECISION_TRANSITIONS[change.review_level].includes(decision)) {
      throw new RuntimeError(
        change.review_level === "BLOCKED" && decision === "ACCEPTED" ? "BLOCKED_CHANGE" : "INVALID_DECISION",
        `Decision ${decision} is not allowed for ${change.review_level}`,
        { tailoring_change_id: change.tailoring_change_id },
      );
    }

    if (decision === "CORRECTED" && !requested.corrected_bullet) {
      throw new RuntimeError("INVALID_DECISION", "CORRECTED requires corrected_bullet", {
        tailoring_change_id: change.tailoring_change_id,
      });
    }

    const resultCreatesBullet =
      (decision === "ACCEPTED" && (change.change_type === "REWRITE" || change.change_type === "ADD_VERSION")) ||
      decision === "CORRECTED";

    if (resultCreatesBullet) {
      newBulletVersions.push(
        buildNewBulletVersion(
          decision === "CORRECTED" ? requested.corrected_bullet : change.proposed_payload,
          change,
          command.actor_user_id,
        ),
      );
    }

    decisions.push({
      decision_id: ids.uuid(),
      tailoring_change_id: change.tailoring_change_id,
      decision,
      decided_by_user_id: command.actor_user_id,
      result_resume_revision_id: null,
      note: requested.note,
      created_at: clock.now(),
    });
  }

  const baseResumeRevision = await repository.get_resume_revision(command.expected_base_resume_revision_id);
  if (baseResumeRevision.resume_revision_id !== command.expected_base_resume_revision_id) {
    throw new RuntimeError("REVISION_MISMATCH", "Base Resume Revision does not match the command");
  }
  if (baseResumeRevision.freshness !== "CURRENT") {
    throw new RuntimeError("ARTIFACT_STALE", "Cannot apply a proposal to a stale Resume Revision", {
      resume_revision_id: baseResumeRevision.resume_revision_id,
    });
  }

  return repository.apply_proposal_transaction({
    proposal,
    base_resume_revision: baseResumeRevision,
    decisions,
    new_bullet_versions: newBulletVersions,
    actor_user_id: command.actor_user_id,
  });
}
