import { PGlite } from "@electric-sql/pglite";
import { afterEach, describe, expect, it } from "vitest";
import type { UUID } from "../domain/types.js";
import { applyAllMigrations } from "../db/migrations.js";
import { PGliteDatabase } from "../db/pglite-client.js";
import type { Clock, IdGenerator } from "../runtime/ports.js";
import { enqueueAsyncJob } from "./enqueue.js";
import { AsyncJobWorker, type AsyncJobHandlerRegistry } from "./worker.js";

const id = (n: number): UUID => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

class Ids implements IdGenerator {
  #next = 100;
  uuid(): UUID {
    return id(this.#next++);
  }
}

class MutableClock implements Clock {
  #value = new Date("2026-08-21T14:00:00.000Z");
  now(): string {
    return this.#value.toISOString();
  }
  advance(seconds: number): void {
    this.#value = new Date(this.#value.getTime() + seconds * 1000);
  }
}

let pglite: PGlite | null = null;

afterEach(async () => {
  await pglite?.close();
  pglite = null;
});

async function setup(): Promise<{
  database: PGliteDatabase;
  ids: Ids;
  clock: MutableClock;
}> {
  pglite = new PGlite();
  await applyAllMigrations(pglite);
  await pglite.exec(`
    INSERT INTO users(user_id,auth_subject,primary_email,status)
    VALUES('${id(1)}','auth-1','user@example.com','ACTIVE');
  `);
  return { database: new PGliteDatabase(pglite), ids: new Ids(), clock: new MutableClock() };
}

describe("AsyncJobWorker", () => {
  it("claims, reports progress, and persists successful result references", async () => {
    const { database, ids, clock } = await setup();
    const jobId = await database.transaction((tx) =>
      enqueueAsyncJob(tx, ids, clock, {
        user_id: id(1),
        command: { job_type: "JD_ANALYSIS", input_refs: { job_revision_id: id(2) } },
      }),
    );
    const handlers: AsyncJobHandlerRegistry = {
      JD_ANALYSIS: async (input, context) => {
        expect(input).toEqual({ job_revision_id: id(2) });
        await context.report_progress(50, "Extracting requirements");
        await context.heartbeat();
        return { jd_analysis_revision_id: id(3) };
      },
    };
    const worker = new AsyncJobWorker(database, handlers, ids, clock, { worker_id: "worker-a" });

    await expect(worker.process_next()).resolves.toEqual({
      job_id: jobId,
      status: "SUCCEEDED",
      result_refs: { jd_analysis_revision_id: id(3) },
    });
    expect(await worker.process_next()).toBeNull();

    const row = await pglite!.query<{ status: string; progress: number; result_refs: unknown; attempts: number }>(
      "SELECT status::text,progress,result_refs,attempts FROM async_jobs WHERE async_job_id=$1",
      [jobId],
    );
    expect(row.rows[0]).toMatchObject({ status: "SUCCEEDED", progress: 100, attempts: 1 });
    expect(row.rows[0]?.result_refs).toEqual({ jd_analysis_revision_id: id(3) });
  });

  it("retries transient failures and dead-letters after max attempts", async () => {
    const { database, ids, clock } = await setup();
    const jobId = await database.transaction((tx) =>
      enqueueAsyncJob(tx, ids, clock, {
        user_id: id(1),
        command: {
          job_type: "EXPERIENCE_MATCH",
          input_refs: {
            jd_analysis_revision_id: id(4),
            career_data_revision_id: id(5),
            evaluated_resume_revision_id: null,
          },
        },
        max_attempts: 2,
      }),
    );
    const handlers: AsyncJobHandlerRegistry = {
      EXPERIENCE_MATCH: async () => {
        throw new Error("temporary model timeout");
      },
    };
    const worker = new AsyncJobWorker(database, handlers, ids, clock, {
      worker_id: "worker-b",
      base_retry_seconds: 5,
    });

    await expect(worker.process_next()).resolves.toMatchObject({ job_id: jobId, status: "QUEUED" });
    expect(await worker.process_next()).toBeNull();
    clock.advance(6);
    await expect(worker.process_next()).resolves.toMatchObject({ job_id: jobId, status: "FAILED" });

    const row = await pglite!.query<{ status: string; attempts: number; dead_lettered_at: string | null }>(
      "SELECT status::text,attempts,dead_lettered_at FROM async_jobs WHERE async_job_id=$1",
      [jobId],
    );
    expect(row.rows[0]?.status).toBe("FAILED");
    expect(row.rows[0]?.attempts).toBe(2);
    expect(row.rows[0]?.dead_lettered_at).not.toBeNull();
  });

  it("fails an unregistered job type without retrying", async () => {
    const { database, ids, clock } = await setup();
    const jobId = await database.transaction((tx) =>
      enqueueAsyncJob(tx, ids, clock, {
        user_id: id(1),
        command: {
          job_type: "EVIDENCE_VALIDATION",
          input_refs: { career_data_revision_id: id(6), tailoring_proposal_revision_id: id(7) },
        },
      }),
    );
    const worker = new AsyncJobWorker(database, {}, ids, clock, { worker_id: "worker-c" });

    await expect(worker.process_next()).resolves.toMatchObject({ job_id: jobId, status: "FAILED" });
    const row = await pglite!.query<{ attempts: number; error_code: string; dead_lettered_at: string | null }>(
      "SELECT attempts,error_code,dead_lettered_at FROM async_jobs WHERE async_job_id=$1",
      [jobId],
    );
    expect(row.rows[0]).toMatchObject({ attempts: 1, error_code: "JOB_HANDLER_FAILED" });
    expect(row.rows[0]?.dead_lettered_at).not.toBeNull();
  });
});
