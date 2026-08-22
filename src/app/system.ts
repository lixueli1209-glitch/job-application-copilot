import { randomUUID } from "node:crypto";
import OpenAI from "openai";
import type { UUID } from "../domain/types.js";
import { PgDatabase } from "../db/client.js";
import { PostgresAiRuntimeRepository } from "../db/postgres-runtime-repository.js";
import { createRuntimeJobHandlers } from "../jobs/runtime-handlers.js";
import { AsyncJobWorker } from "../jobs/worker.js";
import { OpenAIStructuredModel } from "../providers/openai-structured-model.js";
import type { Clock, IdGenerator } from "../runtime/ports.js";
import { AiRuntime } from "../runtime/runtime.js";
import { StalePropagationWorker } from "../workers/stale-propagation.js";
import type { WorkerConfig } from "./config.js";

class SystemIds implements IdGenerator {
  uuid(): UUID {
    return randomUUID() as UUID;
  }
}

class SystemClock implements Clock {
  now(): string {
    return new Date().toISOString();
  }
}

export interface WorkerSystem {
  async_jobs: AsyncJobWorker;
  stale_propagation: StalePropagationWorker;
  close(): Promise<void>;
}

export function createWorkerSystem(config: WorkerConfig): WorkerSystem {
  const database = new PgDatabase({ connectionString: config.database_url, max: config.database_pool_max });
  const ids = new SystemIds();
  const clock = new SystemClock();
  const repository = new PostgresAiRuntimeRepository(database, ids, clock);
  const client = new OpenAI({ apiKey: config.openai_api_key });
  const model = new OpenAIStructuredModel(client, { model: config.openai_model });
  const runtime = new AiRuntime({ model, repository, ids, clock });

  return {
    async_jobs: new AsyncJobWorker(database, createRuntimeJobHandlers(runtime,database), ids, clock, {
      worker_id: `${config.worker_id}:jobs`,
    }),
    stale_propagation: new StalePropagationWorker(database, ids, clock, {
      worker_id: `${config.worker_id}:stale`,
    }),
    close: () => database.close(),
  };
}
