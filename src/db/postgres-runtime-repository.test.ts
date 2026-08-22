import { PGlite } from "@electric-sql/pglite";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock, IdGenerator } from "../runtime/ports.js";
import { applyProposalReview } from "../runtime/review.js";
import { PGliteDatabase } from "./pglite-client.js";
import { applyInitialMigration } from "./migrations.js";
import { PostgresAiRuntimeRepository } from "./postgres-runtime-repository.js";

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const timestamp = "2026-08-21T12:00:00.000Z";

class TestIds implements IdGenerator {
  #value = 100;
  uuid(): string {
    return id(this.#value++);
  }
}

const clock: Clock = { now: () => timestamp };
let pglite: PGlite | null = null;

afterEach(async () => {
  await pglite?.close();
  pglite = null;
});

describe("PostgresAiRuntimeRepository", () => {
  it("persists the AI chain and atomically creates Bullet and Resume revisions", async () => {
    pglite = new PGlite();
    await applyInitialMigration(pglite);
    const database = new PGliteDatabase(pglite);
    const ids = new TestIds();
    const repository = new PostgresAiRuntimeRepository(database, ids, clock);

    await pglite.exec(`
      INSERT INTO users(user_id,auth_subject,primary_email,status)
      VALUES('${id(1)}','auth-1','user@example.com','ACTIVE');
      INSERT INTO experiences(experience_id,user_id,experience_type,organization,position,verification_state)
      VALUES('${id(2)}','${id(1)}','INTERNSHIP','EcoFlow','Operations Intern','VERIFIED');
      INSERT INTO facts(fact_id,experience_id,fact_type,content,source_type,verification_state,verified_at,verified_by_user_id)
      VALUES('${id(3)}','${id(2)}','OWNERSHIP','Owned creator operations for Malaysia.','USER','VERIFIED','${timestamp}','${id(1)}');
      INSERT INTO career_data_revisions(career_data_revision_id,user_id,revision_no,change_summary,changed_entity_type,changed_entity_id,actor_type,actor_user_id)
      VALUES('${id(4)}','${id(1)}',1,'Initial evidence','FACT','${id(3)}','USER','${id(1)}');
      INSERT INTO jobs(job_id,user_id,canonical_url,source_platform)
      VALUES('${id(5)}','${id(1)}','https://example.com/jobs/1','company_site');
      INSERT INTO job_revisions(job_revision_id,job_id,revision_no,company,position,jd_raw,language,content_hash,created_by)
      VALUES('${id(6)}','${id(5)}',1,'Example Co.','Growth Operations Intern','Own creator operations.','en','hash-1','USER');
      INSERT INTO resumes(resume_id,user_id,name,language,template_id)
      VALUES('${id(7)}','${id(1)}','Base Resume','en','classic');
      INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,career_data_revision_id,actor_type,actor_user_id)
      VALUES('${id(8)}','${id(7)}',1,'${id(4)}','USER','${id(1)}');
      UPDATE resumes SET current_revision_id='${id(8)}' WHERE resume_id='${id(7)}';
      INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order)
      VALUES('${id(9)}','${id(8)}','EXPERIENCE','Experience',0);
      INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,source_id,display_order,display_fields)
      VALUES('${id(10)}','${id(9)}','EXPERIENCE','${id(2)}',0,'{}');
      INSERT INTO bullets(bullet_id,experience_id,semantic_label)
      VALUES('${id(11)}','${id(2)}','Creator operations ownership');
    `);

    const jobRevision = await repository.get_job_revision(id(6));
    const analysis = await repository.save_jd_analysis({
      job_revision: jobRevision,
      model_run_id: null,
      output: {
        summary: "Growth operations role",
        seniority: "Intern",
        role_archetype: "Operations",
        industries: ["Consumer technology"],
        keywords: ["creator operations"],
        priority_dimensions: [{ dimension: "Creator Operations", weight: 1, display_order: 0 }],
        requirements: [{
          category: "MUST_HAVE",
          priority: "CRITICAL",
          text: "Own creator operations",
          normalized_label: "Creator Operations",
          weight: 1,
          skills: ["Creator Operations"],
          tools: [],
          source_span_start: 0,
          source_span_end: 22,
          display_order: 0,
        }],
      },
    });
    const career = await repository.get_career_evidence(id(4));
    const match = await repository.save_resume_match({
      analysis,
      career_data_revision: career.career_data_revision,
      evaluated_resume_revision_id: null,
      model_run_id: null,
      output: {
        metrics: { evidence_coverage: 1, evidence_strength: 0.9, resume_alignment: null },
        requirement_matches: [{
          requirement_id: analysis.requirements[0]!.requirement_id,
          strength: "STRONG",
          score: 0.9,
          explanation: "Verified ownership fact",
          warnings: [],
          evidence: [{ type: "FACT", id: id(3), revision_or_hash: id(3) }],
        }],
        warnings: [],
      },
    });
    const baseResume = await repository.get_resume_revision(id(8));
    const run = await repository.create_tailoring_run({
      base_resume_revision: baseResume,
      job_revision: jobRevision,
      analysis,
      match,
      career_data_revision: career.career_data_revision,
      preferences: {
        target_pages: 1,
        language: "en",
        tone: "concise",
        include_experience_ids: [],
        exclude_experience_ids: [],
      },
    });
    const proposal = await repository.save_tailoring_proposal({
      run,
      model_run_id: null,
      validation_output: {
        status: "PASSED_WITH_WARNINGS",
        unsupported_claim_count: 0,
        needs_review_count: 1,
        issues: [],
      },
      output: {
        warnings: [],
        changes: [{
          change_type: "ADD_VERSION",
          review_level: "REVIEW_REQUIRED",
          target_type: "BULLET",
          target_id: id(11),
          original_payload: null,
          proposed_payload: {
            bullet_id: id(11),
            parent_bullet_version_id: null,
            text: "Owned creator operations for the Malaysia market.",
            language: "en",
            target_role: "Growth Operations Intern",
            target_job_revision_id: id(6),
          },
          reason: "Align verified evidence to the JD",
          verification_status: "PASSED",
          display_order: 0,
          matched_requirement_ids: [analysis.requirements[0]!.requirement_id],
          evidence: [{ type: "FACT", id: id(3), revision_or_hash: id(3) }],
        }],
      },
    });
    const nextResume = await applyProposalReview(repository, ids, clock, {
      tailoring_proposal_revision_id: proposal.tailoring_proposal_revision_id,
      expected_base_resume_revision_id: baseResume.resume_revision_id,
      actor_user_id: id(1),
      decisions: [{ tailoring_change_id: proposal.changes[0]!.tailoring_change_id, decision: "ACCEPTED", note: null }],
    });

    expect(nextResume.revision_no).toBe(2);
    expect(nextResume.parent_revision_id).toBe(baseResume.resume_revision_id);
    const counts = await pglite.query<{
      bullet_versions: number;
      dependencies: number;
      audit_events: number;
      outbox_events: number;
    }>(`
      SELECT
        (SELECT count(*)::int FROM bullet_versions) bullet_versions,
        (SELECT count(*)::int FROM artifact_dependencies) dependencies,
        (SELECT count(*)::int FROM audit_events) audit_events,
        (SELECT count(*)::int FROM outbox_events) outbox_events
    `);
    expect(counts.rows[0]).toMatchObject({
      bullet_versions: 1,
      dependencies: 9,
      audit_events: 4,
      outbox_events: 5,
    });
  });
});
