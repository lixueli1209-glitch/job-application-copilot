import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { ExternalServiceError } from "../runtime/errors.js";
import type { StructuredGenerationRequest, StructuredModel } from "../runtime/ports.js";

export interface OpenAIStructuredModelRun {
  response_id: string;
  model: string;
  schema_name: string;
}

export interface OpenAIStructuredModelOptions {
  model: string;
  on_run?: (run: OpenAIStructuredModelRun) => void | Promise<void>;
}

function schemaName(value: string): string {
  const normalized = value.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  return normalized || "structured_output";
}

function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

function providerError(error: unknown): ExternalServiceError {
  if (error instanceof ExternalServiceError) return error;
  const status = statusOf(error);
  const retryable = status === undefined || status === 408 || status === 409 || status === 429 || status >= 500;
  return new ExternalServiceError(
    retryable ? "OPENAI_TRANSIENT_ERROR" : "OPENAI_REQUEST_REJECTED",
    retryable ? "OpenAI request failed and may be retried" : "OpenAI request was rejected",
    retryable,
    status === undefined ? {} : { status },
  );
}

export class OpenAIStructuredModel implements StructuredModel {
  constructor(
    private readonly client: OpenAI,
    private readonly options: OpenAIStructuredModelOptions,
  ) {
    if (!options.model.trim()) throw new Error("OpenAI model is required");
  }

  async generate<TSchema extends z.ZodType>(request: StructuredGenerationRequest<TSchema>): Promise<unknown> {
    const name = schemaName(request.schema_name);
    try {
      const response = await this.client.responses.parse({
        model: this.options.model,
        store: false,
        instructions: request.system_prompt,
        input: JSON.stringify(request.input),
        metadata: request.metadata,
        text: { format: zodTextFormat(request.schema, name) },
      });

      if (response.error) {
        throw new ExternalServiceError("OPENAI_RESPONSE_FAILED", "OpenAI could not generate a response", true, {
          response_id: response.id,
          provider_code: response.error.code,
        });
      }
      if (response.status === "incomplete") {
        throw new ExternalServiceError("OPENAI_RESPONSE_INCOMPLETE", "OpenAI response was incomplete", true, {
          response_id: response.id,
          reason: response.incomplete_details?.reason,
        });
      }
      if (response.output_parsed === null) {
        const refused = response.output.some(
          (item) => item.type === "message" && item.content.some((content) => content.type === "refusal"),
        );
        throw new ExternalServiceError(
          refused ? "OPENAI_REFUSAL" : "OPENAI_OUTPUT_MISSING",
          refused ? "OpenAI refused the structured generation request" : "OpenAI returned no parsed structured output",
          false,
          { response_id: response.id },
        );
      }

      await this.options.on_run?.({ response_id: response.id, model: response.model, schema_name: name });
      return response.output_parsed;
    } catch (error) {
      throw providerError(error);
    }
  }
}
