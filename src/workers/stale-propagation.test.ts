import { PGlite } from "@electric-sql/pglite";
import { afterEach, describe, expect, it } from "vitest";
import { PGliteDatabase } from "../db/pglite-client.js";
import { applyAllMigrations } from "../db/migrations.js";
import { enqueueStalePropagation } from "../db/outbox.js";
import type { Clock, IdGenerator } from "../runtime/ports.js";
import { StalePropagationWorker } from "./stale-propagation.js";

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// Keep the worker clock ahead of the database default so the queued event is eligible
// regardless of the wall-clock time when this deterministic test is executed.
const now = "2099-08-21T13:00:00.000Z";
const clock: Clock = { now: () => now };

class Ids implements IdGenerator {
  #next = 100;
  uuid(): string {
    return id(this.#next++);
  }
}

let pglite: PGlite | null = null;

afterEach(async () => {
  await pglite?.close();
  pglite = null;
});

describe("StalePropagationWorker", () => {
  it("recursively marks downstream artifacts stale and processes the event once", async () => {
    pglite = new PGlite();
    await applyAllMigrations(pglite);
    const database = new PGliteDatabase(pglite);
    const ids = new Ids();

    await pglite.exec(`
      INSERT INTO users(user_id,auth_subject,primary_email,status)
      VALUES('${id(1)}','auth-1','user@example.com','ACTIVE');
      INSERT INTO career_data_revisions(career_data_revision_id,user_id,revision_no,change_summary,changed_entity_type,changed_entity_id,actor_type)
      VALUES('${id(2)}','${id(1)}',1,'initial','USER','${id(1)}','USER');
      INSERT INTO jobs(job_id,user_id) VALUES('${id(3)}','${id(1)}');
      INSERT INTO job_revisions(job_revision_id,job_id,revision_no,company,position,jd_raw,content_hash,created_by)
      VALUES('${id(4)}','${id(3)}',1,'Example','Role','JD','hash','USER');
      INSERT INTO jd_analysis_revisions(jd_analysis_revision_id,job_id,revision_no,job_revision_id,status,freshness,created_by)
      VALUES('${id(5)}','${id(3)}',1,'${id(4)}','READY','OUTDATED','AI');
      INSERT INTO resume_match_revisions(resume_match_revision_id,job_id,revision_no,jd_analysis_revision_id,career_data_revision_id,freshness,evidence_coverage,evidence_strength)
      VALUES('${id(6)}','${id(3)}',1,'${id(5)}','${id(2)}','CURRENT',1,1);
      INSERT INTO resumes(resume_id,user_id,name,language,template_id)
      VALUES('${id(7)}','${id(1)}','Resume','en','classic');
      INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,career_data_revision_id,freshness,actor_type)
      VALUES('${id(8)}','${id(7)}',1,'${id(2)}','CURRENT','USER');
      INSERT INTO tailoring_runs(tailoring_run_id,user_id,resume_id,base_resume_revision_id,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id)
      VALUES('${id(9)}','${id(1)}','${id(7)}','${id(8)}','${id(4)}','${id(5)}','${id(6)}','${id(2)}');
      INSERT INTO tailoring_proposal_revisions(tailoring_proposal_revision_id,tailoring_run_id,revision_no,freshness,validation_output)
      VALUES('${id(10)}','${id(9)}',1,'CURRENT','{}');
      INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,parent_revision_id,source_proposal_revision_id,career_data_revision_id,freshness,actor_type)
      VALUES('${id(11)}','${id(7)}',2,'${id(8)}','${id(10)}','${id(2)}','CURRENT','USER');
      INSERT INTO artifact_dependencies(dependency_id,user_id,upstream_type,upstream_revision_id,downstream_type,downstream_revision_id) VALUES
        ('${id(20)}','${id(1)}','JD_ANALYSIS_REVISION','${id(5)}','RESUME_MATCH_REVISION','${id(6)}'),
        ('${id(21)}','${id(1)}','RESUME_MATCH_REVISION','${id(6)}','TAILORING_PROPOSAL_REVISION','${id(10)}'),
        ('${id(22)}','${id(1)}','TAILORING_PROPOSAL_REVISION','${id(10)}','RESUME_REVISION','${id(11)}');
      INSERT INTO outbox_events(outbox_event_id,aggregate_type,aggregate_id,event_type,payload)
      VALUES('${id(30)}','OTHER','${id(1)}','unrelated.event','{}');
    `);

    await database.transaction((tx) =>
      enqueueStalePropagation(tx, ids, {
        user_id: id(1),
        upstream_type: "JD_ANALYSIS_REVISION",
        superseded_revision_id: id(5),
        replacement_revision_id: id(12),
        reason: "JD Analysis corrected",
      }),
    );

    const worker = new StalePropagationWorker(database, ids, clock, { worker_id: "worker-1" });
    const result = await worker.process_next();
    expect(result?.affected_count).toBe(3);
    expect(await worker.process_next()).toBeNull();

    const states = await pglite.query<{ artifact: string; freshness: string }>(`
      SELECT 'match' artifact,freshness::text FROM resume_match_revisions WHERE resume_match_revision_id='${id(6)}'
      UNION ALL SELECT 'proposal',freshness::text FROM tailoring_proposal_revisions WHERE tailoring_proposal_revision_id='${id(10)}'
      UNION ALL SELECT 'resume',freshness::text FROM resume_revisions WHERE resume_revision_id='${id(11)}'
      ORDER BY artifact
    `);
    expect(states.rows).toEqual([
      { artifact: "match", freshness: "STALE" },
      { artifact: "proposal", freshness: "STALE" },
      { artifact: "resume", freshness: "STALE" },
    ]);
    const unrelated = await pglite.query<{ processed_at: string | null }>("SELECT processed_at FROM outbox_events WHERE outbox_event_id=$1", [id(30)]);
    expect(unrelated.rows[0]?.processed_at).toBeNull();
  });
});
