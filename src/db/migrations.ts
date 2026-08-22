import { readFile } from "node:fs/promises";
import type { QueryResult, QueryResultRow } from "pg";

export interface SqlClient {
  query<TResult extends QueryResultRow = QueryResultRow>(sql: string, params?: readonly unknown[]): Promise<QueryResult<TResult>>;
}

export interface SqlScriptClient {
  exec(sql: string): Promise<unknown>;
}

export async function readInitialMigration(): Promise<string> {
  const migrationUrl = new URL("../../migrations/001_core_domain.sql", import.meta.url);
  return readFile(migrationUrl, "utf8");
}

export async function readOutboxWorkerMigration(): Promise<string> {
  const migrationUrl = new URL("../../migrations/002_outbox_worker.sql", import.meta.url);
  return readFile(migrationUrl, "utf8");
}

export async function readAsyncJobRunnerMigration(): Promise<string> {
  const migrationUrl = new URL("../../migrations/003_async_job_runner.sql", import.meta.url);
  return readFile(migrationUrl, "utf8");
}

export async function readProfileCompletenessMigration(): Promise<string> {
  const migrationUrl = new URL("../../migrations/004_profile_completeness.sql", import.meta.url);
  return readFile(migrationUrl, "utf8");
}

export async function readResumeImportsMigration(): Promise<string> {
  const migrationUrl = new URL("../../migrations/005_resume_imports.sql", import.meta.url);
  return readFile(migrationUrl, "utf8");
}

export async function applyInitialMigration(client: SqlScriptClient): Promise<void> {
  await client.exec(await readInitialMigration());
}

export async function applyAllMigrations(client: SqlScriptClient): Promise<void> {
  await applyInitialMigration(client);
  await client.exec(await readOutboxWorkerMigration());
  await client.exec(await readAsyncJobRunnerMigration());
  await client.exec(await readProfileCompletenessMigration());
  await client.exec(await readResumeImportsMigration());
}
