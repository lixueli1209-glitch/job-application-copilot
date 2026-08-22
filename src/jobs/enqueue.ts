import type { UUID } from "../domain/types.js";
import type { DatabaseSession } from "../db/client.js";
import type { Clock, IdGenerator } from "../runtime/ports.js";
import { asyncJobCommandSchema, type AsyncJobCommand } from "./contracts.js";

export interface EnqueueJobInput {
  user_id: UUID;
  command: AsyncJobCommand;
  max_attempts?: number;
}

export async function enqueueAsyncJob(
  tx: DatabaseSession,
  ids: IdGenerator,
  clock: Clock,
  input: EnqueueJobInput,
): Promise<UUID> {
  const command = asyncJobCommandSchema.parse(input.command);
  const jobId = ids.uuid();
  await tx.query(
    `INSERT INTO async_jobs(
       async_job_id,user_id,job_type,status,progress,stage,input_refs,max_attempts,next_attempt_at
     ) VALUES($1,$2,$3,'QUEUED',0,'Queued',$4::jsonb,$5,$6)`,
    [jobId, input.user_id, command.job_type, JSON.stringify(command.input_refs), input.max_attempts ?? 5, clock.now()],
  );
  return jobId;
}
