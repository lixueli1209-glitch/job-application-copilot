import { readWorkerConfig } from "./config.js";
import { createWorkerSystem } from "./system.js";
import { WorkerSupervisor } from "./supervisor.js";

const config = readWorkerConfig(process.env);
const system = createWorkerSystem(config);
const shutdown = new AbortController();

process.once("SIGINT", () => shutdown.abort());
process.once("SIGTERM", () => shutdown.abort());

const supervisor = new WorkerSupervisor([system.async_jobs, system.stale_propagation], {
  poll_ms: config.poll_ms,
  on_error: (error) => console.error("Worker iteration failed", error),
});

try {
  await supervisor.run(shutdown.signal);
} finally {
  await system.close();
}
