import { describe, expect, it } from "vitest";
import { readApiConfig, readWorkerConfig } from "./config.js";

describe("readWorkerConfig", () => {
  it("validates secrets and applies operational defaults", () => {
    expect(
      readWorkerConfig({ DATABASE_URL: "postgres://db", OPENAI_API_KEY: "secret", OPENAI_MODEL: "chosen-model" }),
    ).toEqual({
      database_url: "postgres://db",
      database_pool_max: 10,
      openai_api_key: "secret",
      openai_model: "chosen-model",
      worker_id: "ai-worker-1",
      poll_ms: 1_000,
    });
  });

  it("rejects missing required configuration", () => {
    expect(() => readWorkerConfig({ DATABASE_URL: "postgres://db" })).toThrow();
  });
});

describe("readApiConfig",()=>{
  it("requires server-owned authentication identity",()=>{expect(readApiConfig({DATABASE_URL:"postgres://db",API_AUTH_TOKEN:"1234567890abcdef",API_USER_ID:"00000000-0000-4000-8000-000000000001"})).toMatchObject({port:3000,user_id:"00000000-0000-4000-8000-000000000001"});});
});
