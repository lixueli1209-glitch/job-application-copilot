import type { QueryResultRow } from "pg";
import type { UUID } from "../domain/types.js";
import type { Database } from "../db/client.js";
import { staleEventPayloadSchema } from "../db/outbox.js";
import type { Clock, IdGenerator } from "../runtime/ports.js";

interface OutboxRow extends QueryResultRow {
  outbox_event_id: UUID;
  aggregate_type: string;
  aggregate_id: UUID;
  event_type: string;
  payload: unknown;
  attempts: number;
}

interface DescendantRow extends QueryResultRow {
  artifact_type: string;
  artifact_revision_id: UUID;
}

const FRESHNESS_TABLES: Readonly<Record<string, { table: string; id: string }>> = {
  JD_ANALYSIS_REVISION: { table: "jd_analysis_revisions", id: "jd_analysis_revision_id" },
  RESUME_MATCH_REVISION: { table: "resume_match_revisions", id: "resume_match_revision_id" },
  TAILORING_PROPOSAL_REVISION: { table: "tailoring_proposal_revisions", id: "tailoring_proposal_revision_id" },
  RESUME_REVISION: { table: "resume_revisions", id: "resume_revision_id" },
  DYNAMIC_ANSWER_REVISION: { table: "dynamic_answer_revisions", id: "dynamic_answer_revision_id" },
};

export interface StalePropagationWorkerOptions {
  worker_id: string;
  lock_timeout_seconds?: number;
  max_attempts?: number;
  base_retry_seconds?: number;
}

export interface StalePropagationResult {
  event_id: UUID;
  affected_count: number;
  affected: Array<{ artifact_type: string; artifact_revision_id: UUID }>;
}

export class StalePropagationWorker {
  readonly #lockTimeoutSeconds: number;
  readonly #maxAttempts: number;
  readonly #baseRetrySeconds: number;

  constructor(
    private readonly db: Database,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly options: StalePropagationWorkerOptions,
  ) {
    this.#lockTimeoutSeconds = options.lock_timeout_seconds ?? 300;
    this.#maxAttempts = options.max_attempts ?? 5;
    this.#baseRetrySeconds = options.base_retry_seconds ?? 5;
  }

  async process_next(): Promise<StalePropagationResult | null> {
    const claimed = await this.#claimNext();
    if (!claimed) return null;

    try {
      return await this.db.transaction(async (tx) => {
        const payload = staleEventPayloadSchema.parse(
          typeof claimed.payload === "string" ? JSON.parse(claimed.payload) : claimed.payload,
        );
        const descendants = await tx.query<DescendantRow>(
          `WITH RECURSIVE descendants(artifact_type,artifact_revision_id) AS (
             SELECT downstream_type,downstream_revision_id
             FROM artifact_dependencies
             WHERE upstream_type=$1 AND upstream_revision_id=$2
             UNION
             SELECT ad.downstream_type,ad.downstream_revision_id
             FROM artifact_dependencies ad
             JOIN descendants d
               ON ad.upstream_type=d.artifact_type
              AND ad.upstream_revision_id=d.artifact_revision_id
           )
           SELECT DISTINCT artifact_type,artifact_revision_id FROM descendants`,
          [payload.upstream_type, payload.superseded_revision_id],
        );

        const affected: StalePropagationResult["affected"] = [];
        for (const descendant of descendants.rows) {
          const target = FRESHNESS_TABLES[descendant.artifact_type];
          if (!target) continue;
          const update = await tx.query(
            `UPDATE ${target.table}
             SET freshness='STALE'
             WHERE ${target.id}=$1 AND freshness='CURRENT'`,
            [descendant.artifact_revision_id],
          );
          if ((update.rowCount ?? 0) > 0) affected.push(descendant);
        }

        const owner = await tx.query<{ user_id: UUID } & QueryResultRow>(
          "SELECT user_id FROM artifact_dependencies WHERE upstream_type=$1 AND upstream_revision_id=$2 LIMIT 1",
          [payload.upstream_type, payload.superseded_revision_id],
        );
        if (owner.rows[0]) {
          await tx.query(
            `INSERT INTO audit_events(
               audit_event_id,user_id,actor_type,event_type,resource_type,resource_id,resource_revision_id,reason,metadata
             ) VALUES($1,$2,'SYSTEM','artifacts.invalidated',$3,$4,$4,$5,$6::jsonb)`,
            [
              this.ids.uuid(),
              owner.rows[0].user_id,
              payload.upstream_type,
              payload.superseded_revision_id,
              payload.reason,
              JSON.stringify({ replacement_revision_id: payload.replacement_revision_id, affected_count: affected.length }),
            ],
          );
        }
        await tx.query(
          `UPDATE outbox_events
           SET processed_at=$2,locked_at=NULL,locked_by=NULL,last_error=NULL
           WHERE outbox_event_id=$1 AND locked_by=$3`,
          [claimed.outbox_event_id, this.clock.now(), this.options.worker_id],
        );
        return { event_id: claimed.outbox_event_id, affected_count: affected.length, affected };
      });
    } catch (error) {
      await this.#recordFailure(claimed, error);
      throw error;
    }
  }

  async #claimNext(): Promise<OutboxRow | null> {
    return this.db.transaction(async (tx) => {
      const result = await tx.query<OutboxRow>(
        `WITH candidate AS (
           SELECT outbox_event_id
           FROM outbox_events
           WHERE event_type='artifact.upstream_revised'
             AND processed_at IS NULL
             AND dead_lettered_at IS NULL
             AND next_attempt_at <= $1
             AND (locked_at IS NULL OR locked_at < $1::timestamptz - ($2::text || ' seconds')::interval)
           ORDER BY created_at
           FOR UPDATE SKIP LOCKED
           LIMIT 1
         )
         UPDATE outbox_events o
         SET locked_at=$1,locked_by=$3,attempts=o.attempts+1
         FROM candidate
         WHERE o.outbox_event_id=candidate.outbox_event_id
         RETURNING o.*`,
        [this.clock.now(), this.#lockTimeoutSeconds, this.options.worker_id],
      );
      return result.rows[0] ?? null;
    });
  }

  async #recordFailure(event: OutboxRow, error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : "Unknown stale propagation error";
    const exhausted = event.attempts >= this.#maxAttempts;
    const delaySeconds = this.#baseRetrySeconds * 2 ** Math.max(event.attempts - 1, 0);
    await this.db.query(
      `UPDATE outbox_events
       SET locked_at=NULL,locked_by=NULL,last_error=$2,
           next_attempt_at=$3::timestamptz + ($4::text || ' seconds')::interval,
           dead_lettered_at=CASE WHEN $5 THEN $3::timestamptz ELSE NULL END
       WHERE outbox_event_id=$1 AND processed_at IS NULL`,
      [event.outbox_event_id, message.slice(0, 2000), this.clock.now(), delaySeconds, exhausted],
    );
  }
}
