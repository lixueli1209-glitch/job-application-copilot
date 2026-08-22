import type { QueryResultRow } from "pg";
import { z } from "zod";
import type { JsonObject, UUID } from "../domain/types.js";
import type { AsyncJobType } from "../domain/enums.js";
import type { Database } from "../db/client.js";
import { ExternalServiceError, RuntimeError } from "../runtime/errors.js";
import type { Clock, IdGenerator } from "../runtime/ports.js";
import { asyncJobResultRefsSchema } from "./contracts.js";

export interface AsyncJobHandlerContext {
  job_id: UUID;
  attempt: number;
  report_progress(progress: number, stage: string): Promise<void>;
  heartbeat(): Promise<void>;
}

export type AsyncJobHandler = (input: unknown, context: AsyncJobHandlerContext) => Promise<JsonObject>;
export type AsyncJobHandlerRegistry = Partial<Record<AsyncJobType, AsyncJobHandler>>;

interface JobRow extends QueryResultRow {
  async_job_id: UUID;
  user_id: UUID;
  job_type: AsyncJobType;
  input_refs: unknown;
  attempts: number;
  max_attempts: number;
}

export interface AsyncJobWorkerOptions {
  worker_id: string;
  lock_timeout_seconds?: number;
  base_retry_seconds?: number;
}

export interface AsyncJobProcessResult {
  job_id: UUID;
  status: "SUCCEEDED" | "QUEUED" | "FAILED";
  result_refs: Record<string, UUID> | null;
}

export class NonRetryableJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NonRetryableJobError";
  }
}

function isRetryable(error: unknown): boolean {
  if (error instanceof NonRetryableJobError || error instanceof z.ZodError) return false;
  if (error instanceof ExternalServiceError) return error.retryable;
  if (error instanceof RuntimeError) {
    return !["AI_OUTPUT_INVALID", "ARTIFACT_STALE", "REVISION_MISMATCH", "INVALID_DECISION", "BLOCKED_CHANGE", "EVIDENCE_REQUIRED", "UNSUPPORTED_OPERATION"].includes(error.code);
  }
  return true;
}

export class AsyncJobWorker {
  readonly #lockTimeoutSeconds: number;
  readonly #baseRetrySeconds: number;

  constructor(
    private readonly db: Database,
    private readonly handlers: AsyncJobHandlerRegistry,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly options: AsyncJobWorkerOptions,
  ) {
    this.#lockTimeoutSeconds = options.lock_timeout_seconds ?? 300;
    this.#baseRetrySeconds = options.base_retry_seconds ?? 5;
  }

  async process_next(): Promise<AsyncJobProcessResult | null> {
    const job = await this.#claimNext();
    if (!job) return null;
    const handler = this.handlers[job.job_type];
    if (!handler) {
      return this.#fail(job, new NonRetryableJobError(`No handler registered for ${job.job_type}`));
    }

    try {
      const result = await handler(
        typeof job.input_refs === "string" ? JSON.parse(job.input_refs) : job.input_refs,
        {
          job_id: job.async_job_id,
          attempt: job.attempts,
          report_progress: (progress, stage) => this.#reportProgress(job.async_job_id, progress, stage),
          heartbeat: () => this.#heartbeat(job.async_job_id),
        },
      );
      const resultRefs = asyncJobResultRefsSchema.parse(result);
      await this.db.transaction(async (tx) => {
        const update = await tx.query(
          `UPDATE async_jobs
           SET status='SUCCEEDED',progress=100,stage='Complete',result_refs=$2::jsonb,
               finished_at=$3,updated_at=$3,locked_at=NULL,locked_by=NULL,error_code=NULL,error_message_safe=NULL
           WHERE async_job_id=$1 AND status='RUNNING' AND locked_by=$4`,
          [job.async_job_id, JSON.stringify(resultRefs), this.clock.now(), this.options.worker_id],
        );
        if ((update.rowCount ?? 0) !== 1) throw new NonRetryableJobError("Job lease was lost before completion");
        await tx.query(
          `INSERT INTO audit_events(audit_event_id,user_id,actor_type,event_type,resource_type,resource_id,resource_revision_id,metadata)
           VALUES($1,$2,'SYSTEM','async_job.succeeded','ASYNC_JOB',$3,$3,$4::jsonb)`,
          [this.ids.uuid(), job.user_id, job.async_job_id, JSON.stringify({ job_type: job.job_type, attempt: job.attempts })],
        );
      });
      return { job_id: job.async_job_id, status: "SUCCEEDED", result_refs: resultRefs };
    } catch (error) {
      return this.#fail(job, error);
    }
  }

  async #claimNext(): Promise<JobRow | null> {
    return this.db.transaction(async (tx) => {
      const result = await tx.query<JobRow>(
        `WITH candidate AS (
           SELECT async_job_id
           FROM async_jobs
           WHERE dead_lettered_at IS NULL
             AND next_attempt_at <= $1
             AND (
               status='QUEUED'
               OR (status='RUNNING' AND locked_at < $1::timestamptz - ($2::text || ' seconds')::interval)
             )
           ORDER BY created_at
           FOR UPDATE SKIP LOCKED
           LIMIT 1
         )
         UPDATE async_jobs j
         SET status='RUNNING',locked_at=$1,locked_by=$3,attempts=j.attempts+1,
             started_at=COALESCE(j.started_at,$1),updated_at=$1,stage='Running'
         FROM candidate
         WHERE j.async_job_id=candidate.async_job_id
         RETURNING j.*`,
        [this.clock.now(), this.#lockTimeoutSeconds, this.options.worker_id],
      );
      return result.rows[0] ?? null;
    });
  }

  async #reportProgress(jobId: UUID, progress: number, stage: string): Promise<void> {
    if (!Number.isInteger(progress) || progress < 0 || progress > 100 || !stage.trim()) {
      throw new NonRetryableJobError("Invalid progress update");
    }
    const update = await this.db.query(
      `UPDATE async_jobs SET progress=$2,stage=$3,locked_at=$4,updated_at=$4
       WHERE async_job_id=$1 AND status='RUNNING' AND locked_by=$5`,
      [jobId, progress, stage, this.clock.now(), this.options.worker_id],
    );
    if ((update.rowCount ?? 0) !== 1) throw new NonRetryableJobError("Job lease was lost");
  }

  async #heartbeat(jobId: UUID): Promise<void> {
    const update = await this.db.query(
      `UPDATE async_jobs SET locked_at=$2,updated_at=$2
       WHERE async_job_id=$1 AND status='RUNNING' AND locked_by=$3`,
      [jobId, this.clock.now(), this.options.worker_id],
    );
    if ((update.rowCount ?? 0) !== 1) throw new NonRetryableJobError("Job lease was lost");
  }

  async #fail(job: JobRow, error: unknown): Promise<AsyncJobProcessResult> {
    const retryable = isRetryable(error);
    const exhausted = job.attempts >= job.max_attempts;
    const terminal = !retryable || exhausted;
    const message = error instanceof Error ? error.message : "Unknown async job error";
    const code =
      error instanceof RuntimeError || error instanceof ExternalServiceError
        ? error.code
        : error instanceof z.ZodError
          ? "VALIDATION_ERROR"
          : "JOB_HANDLER_FAILED";
    const delaySeconds = this.#baseRetrySeconds * 2 ** Math.max(job.attempts - 1, 0);
    await this.db.transaction(async (tx) => {
      await tx.query(
        `UPDATE async_jobs
         SET status=$2,locked_at=NULL,locked_by=NULL,error_code=$3,error_message_safe=$4,
             next_attempt_at=$5::timestamptz + ($6::text || ' seconds')::interval,
             dead_lettered_at=CASE WHEN $7 THEN $5::timestamptz ELSE NULL END,
             finished_at=CASE WHEN $7 THEN $5::timestamptz ELSE NULL END,
             updated_at=$5,stage=$8
         WHERE async_job_id=$1`,
        [job.async_job_id, terminal ? "FAILED" : "QUEUED", code, message.slice(0, 2000), this.clock.now(), delaySeconds, terminal, terminal ? "Failed" : "Retry scheduled"],
      );
      if (terminal) {
        await tx.query(
          `INSERT INTO audit_events(audit_event_id,user_id,actor_type,event_type,resource_type,resource_id,resource_revision_id,metadata)
           VALUES($1,$2,'SYSTEM','async_job.failed','ASYNC_JOB',$3,$3,$4::jsonb)`,
          [this.ids.uuid(), job.user_id, job.async_job_id, JSON.stringify({ job_type: job.job_type, attempt: job.attempts, error_code: code })],
        );
      }
    });
    return { job_id: job.async_job_id, status: terminal ? "FAILED" : "QUEUED", result_refs: null };
  }
}
