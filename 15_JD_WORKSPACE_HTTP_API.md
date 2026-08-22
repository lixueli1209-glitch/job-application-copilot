# 15 — JD Workspace HTTP API

The first authenticated HTTP boundary now exposes the existing asynchronous runtime without duplicating its business rules.

## Routes

| Method | Path | Result |
|---|---|---|
| POST | `/api/jobs` | Create Job and immutable Job Revision v1 |
| GET | `/api/jobs/{job_id}` | Read current Job revision |
| POST | `/api/jobs/{job_id}/analyses` | Idempotently enqueue JD Analysis |
| GET | `/api/jobs/{job_id}/analyses/latest` | Read latest persisted analysis |
| POST | `/api/jobs/{job_id}/matches` | Idempotently enqueue Experience Match |
| GET | `/api/jobs/{job_id}/matches/latest` | Read latest persisted match |
| GET | `/api/async-jobs/{async_job_id}` | Poll progress/result/error |
| POST | `/api/resumes/{resume_id}/tailoring-proposals` | Idempotently enqueue tailoring |
| GET | `/api/tailoring-proposals/{proposal_id}` | Read proposal and changes |

The original draft used `GET /jobs/{job_id}` for both Job detail and async-job polling. The implementation resolves that collision with `/api/async-jobs/{async_job_id}`.

## Boundary rules

- Bearer authentication is checked before routing.
- The authenticated user ID is injected by server composition, never accepted from request JSON.
- Every database read is tenant-scoped.
- UUIDs and bodies are validated before service execution.
- Canonical URL duplication returns `409 JOB_ALREADY_EXISTS` with the existing Job ID.
- Repeated identical AI commands reuse queued, running, or successful jobs unless `force=true`.
- Internal/provider details are never returned in unexpected-error responses.

## Start

After applying the three SQL migrations, configure `DATABASE_URL`, `API_AUTH_TOKEN`, and `API_USER_ID`, then run:

```text
pnpm build
pnpm api
```

`API_PORT` defaults to `3000`. The AI worker remains a separate process (`pnpm worker`) so HTTP latency and model-task throughput can scale independently.
