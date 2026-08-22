import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import type { UUID } from "../domain/types.js";
import { applyAllMigrations } from "../db/migrations.js";
import { PGliteDatabase } from "../db/pglite-client.js";
import { createApiHttpServer } from "../api/http-server.js";
import { ApiRouter } from "../api/router.js";
import { WorkspaceService } from "../api/workspace-service.js";
import { DEMO_IDS, seedDemo } from "./demo-seed.js";
import { AsyncJobWorker } from "../jobs/worker.js";
import { createResumeExportHandler } from "../jobs/resume-export-handler.js";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const token = "local-demo-token-2026";
const dataDirectory =
  process.env.JAC_DATA_DIR ??
  resolve(process.cwd(), ".local-data", "job-copilot");
await mkdir(dirname(dataDirectory), { recursive: true });
const pglite = new PGlite(dataDirectory);
const initialized = await pglite.query<{ exists: boolean }>(
  "SELECT EXISTS(SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='users') exists",
);
if (!initialized.rows[0]?.exists) {
  await applyAllMigrations(pglite);
  await seedDemo(pglite);
}
const database = new PGliteDatabase(pglite);
const service = new WorkspaceService(
  database,
  { uuid: () => randomUUID() as UUID },
  { now: () => new Date().toISOString() },
);
const ids = { uuid: () => randomUUID() as UUID };
const clock = { now: () => new Date().toISOString() };
const worker = new AsyncJobWorker(
  database,
  { RESUME_EXPORT: createResumeExportHandler(database) },
  ids,
  clock,
  { worker_id: "local-demo-export" },
);
const workerTimer = setInterval(() => void worker.process_next(), 150);
const server = createApiHttpServer(
  new ApiRouter(service, token, DEMO_IDS.user as UUID),
);
await new Promise<void>((resolve, reject) => {
  server.once("error", reject);
  server.listen(3000, resolve);
});
console.log(
  `Local API: http://127.0.0.1:3000\nPersistent data: ${dataDirectory}\nResume: ${DEMO_IDS.resume}\nProposal: ${DEMO_IDS.proposal}`,
);
const stop = async () => {
  clearInterval(workerTimer);
  server.close();
  await database.close();
};
process.once("SIGINT", () => void stop());
process.once("SIGTERM", () => void stop());
