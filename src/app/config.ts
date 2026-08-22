import { z } from "zod";

const workerEnvironmentSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    OPENAI_API_KEY: z.string().min(1),
    OPENAI_MODEL: z.string().min(1),
    WORKER_ID: z.string().min(1).default("ai-worker-1"),
    WORKER_POLL_MS: z.coerce.number().int().min(50).max(60_000).default(1_000),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  })
  .passthrough();

export interface WorkerConfig {
  database_url: string;
  database_pool_max: number;
  openai_api_key: string;
  openai_model: string;
  worker_id: string;
  poll_ms: number;
}

export function readWorkerConfig(environment: NodeJS.ProcessEnv): WorkerConfig {
  const parsed = workerEnvironmentSchema.parse(environment);
  return {
    database_url: parsed.DATABASE_URL,
    database_pool_max: parsed.DATABASE_POOL_MAX,
    openai_api_key: parsed.OPENAI_API_KEY,
    openai_model: parsed.OPENAI_MODEL,
    worker_id: parsed.WORKER_ID,
    poll_ms: parsed.WORKER_POLL_MS,
  };
}

const apiEnvironmentSchema = z.object({
  DATABASE_URL: z.string().min(1),
  API_AUTH_TOKEN: z.string().min(16),
  API_USER_ID: z.string().uuid(),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
}).passthrough();

export interface ApiConfig {
  database_url:string; database_pool_max:number; auth_token:string; user_id:string; port:number;
}

export function readApiConfig(environment:NodeJS.ProcessEnv):ApiConfig{
  const parsed=apiEnvironmentSchema.parse(environment);
  return {database_url:parsed.DATABASE_URL,database_pool_max:parsed.DATABASE_POOL_MAX,auth_token:parsed.API_AUTH_TOKEN,user_id:parsed.API_USER_ID,port:parsed.API_PORT};
}
