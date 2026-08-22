import type OpenAI from "openai";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { OpenAIStructuredModel } from "./openai-structured-model.js";

const outputSchema = z.object({ requirements: z.array(z.string()) });

function request() {
  return {
    schema_name: "JD analysis / v1",
    schema: outputSchema,
    system_prompt: "Extract only supported requirements.",
    input: { jd_text: "SQL required" },
    metadata: { user_id: "user-1", operation: "jd_analysis" },
  };
}

function clientWith(parse: ReturnType<typeof vi.fn>): OpenAI {
  return { responses: { parse } } as unknown as OpenAI;
}

describe("OpenAIStructuredModel", () => {
  it("uses strict Zod structured output without storing provider responses", async () => {
    const parsed = { requirements: ["SQL"] };
    const parse = vi.fn().mockResolvedValue({
      id: "resp_1",
      model: "configured-model",
      status: "completed",
      error: null,
      incomplete_details: null,
      output: [],
      output_parsed: parsed,
    });
    const onRun = vi.fn();
    const model = new OpenAIStructuredModel(clientWith(parse), {
      model: "configured-model",
      on_run: onRun,
    });

    await expect(model.generate(request())).resolves.toEqual(parsed);
    const body = parse.mock.calls[0]?.[0];
    expect(body).toMatchObject({
      model: "configured-model",
      store: false,
      instructions: "Extract only supported requirements.",
      input: JSON.stringify({ jd_text: "SQL required" }),
      metadata: { user_id: "user-1", operation: "jd_analysis" },
      text: { format: { type: "json_schema", name: "JD_analysis___v1", strict: true } },
    });
    expect(body.text.format.schema).toBeDefined();
    expect(onRun).toHaveBeenCalledWith({
      response_id: "resp_1",
      model: "configured-model",
      schema_name: "JD_analysis___v1",
    });
  });

  it("marks refusals as non-retryable", async () => {
    const parse = vi.fn().mockResolvedValue({
      id: "resp_2",
      model: "configured-model",
      status: "completed",
      error: null,
      incomplete_details: null,
      output: [{ type: "message", content: [{ type: "refusal", refusal: "Cannot comply" }] }],
      output_parsed: null,
    });
    const model = new OpenAIStructuredModel(clientWith(parse), { model: "configured-model" });

    await expect(model.generate(request())).rejects.toMatchObject({
      code: "OPENAI_REFUSAL",
      retryable: false,
    });
  });

  it("marks rate limits as retryable without exposing provider messages", async () => {
    const parse = vi.fn().mockRejectedValue({ status: 429, message: "sensitive provider detail" });
    const model = new OpenAIStructuredModel(clientWith(parse), { model: "configured-model" });

    await expect(model.generate(request())).rejects.toMatchObject({
      code: "OPENAI_TRANSIENT_ERROR",
      message: "OpenAI request failed and may be retried",
      retryable: true,
      details: { status: 429 },
    });
  });
});
