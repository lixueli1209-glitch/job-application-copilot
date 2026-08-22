# 14 — Production Runtime Composition

## Outcome

The implemented AI Runtime is now composed into one production worker process:

```text
PostgreSQL async_jobs ─┐
                      ├─ WorkerSupervisor
stale outbox events ──┘        │
                               ├─ AiRuntime
                               ├─ PostgresAiRuntimeRepository
                               └─ OpenAIStructuredModel
```

Only `JD_ANALYSIS`, `EXPERIENCE_MATCH`, and `RESUME_TAILORING` are registered. Known but unimplemented job types continue to fail explicitly rather than pretending to succeed.

## Required environment

| Variable | Required | Default |
|---|---:|---|
| `DATABASE_URL` | Yes | — |
| `OPENAI_API_KEY` | Yes | — |
| `OPENAI_MODEL` | Yes | — |
| `WORKER_ID` | No | `ai-worker-1` |
| `WORKER_POLL_MS` | No | `1000` |
| `DATABASE_POOL_MAX` | No | `10` |

The model is deliberately explicit. Deployments choose a tested model without a code release or an ambiguous “latest” alias.

## Lifecycle

1. Validate configuration before opening external connections.
2. Build one shared PostgreSQL pool.
3. Inject the official OpenAI client through the provider-neutral model port.
4. Poll both async jobs and stale-propagation events.
5. Isolate an iteration failure so one queue cannot starve the other.
6. Stop on `SIGINT` or `SIGTERM`, finish the active iteration, then close PostgreSQL.

Database migrations are a separate deployment step. The worker never mutates the schema during startup.

## Build and start

```text
pnpm build
pnpm worker
```

No live provider request is made merely by starting the process; a request occurs only after an eligible AI job is claimed.
