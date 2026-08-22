# 13 — OpenAI Structured Model Adapter

## Scope

This slice connects the existing provider-neutral `StructuredModel` port to the OpenAI Responses API. It does not change product behavior and does not make live API calls during tests.

## Contract

- The caller must configure a model explicitly. The adapter has no implicit “latest model” default.
- `responses.parse` receives the Skill system prompt and JSON-serialized domain input.
- `zodTextFormat` converts the Skill output Zod schema into strict Structured Outputs.
- Provider response storage is disabled with `store: false`.
- `output_parsed` is returned as `unknown`; the existing Skill runner remains the final validation owner.
- An optional `on_run` hook records only response ID, resolved model, and schema name. Prompt and career-data content are not emitted by the adapter.

## Failure policy

| Condition | Code | Retry |
|---|---|---:|
| Timeout, connection failure, 408, 409, 429, 5xx | `OPENAI_TRANSIENT_ERROR` | Yes |
| Other HTTP rejection | `OPENAI_REQUEST_REJECTED` | No |
| Provider response error | `OPENAI_RESPONSE_FAILED` | Yes |
| Incomplete response | `OPENAI_RESPONSE_INCOMPLETE` | Yes |
| Safety refusal | `OPENAI_REFUSAL` | No |
| Completed response without parsed output | `OPENAI_OUTPUT_MISSING` | No |

`AsyncJobWorker` now respects this explicit retry policy. Persisted error messages are safe adapter summaries rather than raw provider messages.

## Runtime wiring

Production composition creates the official `OpenAI` client outside the domain/runtime layer and injects it into `OpenAIStructuredModel` together with the selected model. API keys stay in deployment secrets and never enter domain records or job payloads.

## Verification

Offline tests mock only the Responses client boundary and verify strict schema wiring, `store: false`, schema-name normalization, run metadata, refusal handling, and rate-limit retry classification.
