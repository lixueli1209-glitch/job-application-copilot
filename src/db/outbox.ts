import { z } from "zod";
import type { UUID } from "../domain/types.js";
import type { IdGenerator } from "../runtime/ports.js";
import type { DatabaseSession } from "./client.js";

export const staleEventPayloadSchema = z
  .object({
    upstream_type: z.string().trim().min(1),
    superseded_revision_id: z.string().uuid(),
    replacement_revision_id: z.string().uuid().nullable(),
    reason: z.string().trim().min(1),
  })
  .strict();

export type StaleEventPayload = z.infer<typeof staleEventPayloadSchema>;

export interface EnqueueStaleEventInput extends StaleEventPayload {
  user_id: UUID;
}

export async function enqueueStalePropagation(
  tx: DatabaseSession,
  ids: IdGenerator,
  input: EnqueueStaleEventInput,
): Promise<UUID> {
  const eventId = ids.uuid();
  const payload = staleEventPayloadSchema.parse({
    upstream_type: input.upstream_type,
    superseded_revision_id: input.superseded_revision_id,
    replacement_revision_id: input.replacement_revision_id,
    reason: input.reason,
  });
  await tx.query(
    `INSERT INTO outbox_events(
       outbox_event_id,aggregate_type,aggregate_id,event_type,payload
     ) VALUES($1,$2,$3,'artifact.upstream_revised',$4::jsonb)`,
    [eventId, input.upstream_type, input.superseded_revision_id, JSON.stringify(payload)],
  );
  return eventId;
}
