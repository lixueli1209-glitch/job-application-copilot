import { PGlite } from "@electric-sql/pglite";
import { afterEach, describe, expect, it } from "vitest";
import { applyInitialMigration } from "./migrations.js";

let db: PGlite | null = null;

afterEach(async () => {
  await db?.close();
  db = null;
});

describe("001_core_domain migration", () => {
  it("applies to PostgreSQL and creates the complete domain table set", async () => {
    db = new PGlite();
    await applyInitialMigration(db);

    const result = await db.query<{ table_name: string }>(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);
    const tables = new Set(result.rows.map((row) => row.table_name));

    for (const required of [
      "profiles",
      "experiences",
      "facts",
      "metrics",
      "bullet_versions",
      "job_revisions",
      "jd_analysis_revisions",
      "job_requirements",
      "resume_match_revisions",
      "resume_revisions",
      "tailoring_proposal_revisions",
      "tailoring_changes",
      "applications",
      "artifact_dependencies",
      "audit_events",
      "outbox_events",
    ]) {
      expect(tables.has(required), `missing table ${required}`).toBe(true);
    }
  });

  it("enforces BLOCKED change acceptance at the database boundary", async () => {
    db = new PGlite();
    await applyInitialMigration(db);

    const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    await db.exec(`
      INSERT INTO users(user_id, auth_subject, primary_email, status)
      VALUES ('${id(1)}', 'auth-1', 'user@example.com', 'ACTIVE');
      INSERT INTO jobs(job_id, user_id) VALUES ('${id(2)}', '${id(1)}');
      INSERT INTO job_revisions(job_revision_id, job_id, revision_no, company, position, jd_raw, content_hash, created_by)
      VALUES ('${id(3)}', '${id(2)}', 1, 'Example', 'Role', 'JD', 'hash', 'USER');
      INSERT INTO career_data_revisions(career_data_revision_id, user_id, revision_no, change_summary, changed_entity_type, changed_entity_id, actor_type)
      VALUES ('${id(4)}', '${id(1)}', 1, 'initial', 'USER', '${id(1)}', 'USER');
      INSERT INTO resumes(resume_id, user_id, name, language, template_id)
      VALUES ('${id(5)}', '${id(1)}', 'Base', 'en', 'classic');
      INSERT INTO resume_revisions(resume_revision_id, resume_id, revision_no, career_data_revision_id, actor_type)
      VALUES ('${id(6)}', '${id(5)}', 1, '${id(4)}', 'USER');
      INSERT INTO jd_analysis_revisions(jd_analysis_revision_id, job_id, revision_no, job_revision_id, status, created_by)
      VALUES ('${id(7)}', '${id(2)}', 1, '${id(3)}', 'READY', 'AI');
      INSERT INTO resume_match_revisions(resume_match_revision_id, job_id, revision_no, jd_analysis_revision_id, career_data_revision_id, evidence_coverage, evidence_strength)
      VALUES ('${id(8)}', '${id(2)}', 1, '${id(7)}', '${id(4)}', 0, 0);
      INSERT INTO tailoring_runs(tailoring_run_id, user_id, resume_id, base_resume_revision_id, job_revision_id, jd_analysis_revision_id, resume_match_revision_id, career_data_revision_id)
      VALUES ('${id(9)}', '${id(1)}', '${id(5)}', '${id(6)}', '${id(3)}', '${id(7)}', '${id(8)}', '${id(4)}');
      INSERT INTO tailoring_proposal_revisions(tailoring_proposal_revision_id, tailoring_run_id, revision_no, validation_output)
      VALUES ('${id(10)}', '${id(9)}', 1, '{}');
      INSERT INTO tailoring_changes(tailoring_change_id, tailoring_proposal_revision_id, change_type, review_level, target_type, proposed_payload, reason, verification_status, display_order)
      VALUES ('${id(11)}', '${id(10)}', 'ADD_VERSION', 'BLOCKED', 'BULLET', '{}', 'unsupported', 'FAILED', 0);
    `);

    await expect(
      db.exec(`
        INSERT INTO tailoring_change_decisions(decision_id, tailoring_change_id, decision, decided_by_user_id)
        VALUES ('${id(12)}', '${id(11)}', 'ACCEPTED', '${id(1)}');
      `),
    ).rejects.toThrow(/cannot be accepted/i);
  });
});
