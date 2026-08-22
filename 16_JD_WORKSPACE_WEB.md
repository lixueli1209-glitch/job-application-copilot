# 16 — JD Workspace Web

## Implemented

- Desktop three-column workspace at `/jobs/:jobId/workspace`.
- Source JD, structured requirements, and evidence coverage remain visible together.
- Requirement selection updates `?requirement=` and synchronizes the evidence panel.
- Requirements are grouped by Critical, Important, and Supporting priority.
- Evidence Coverage, Evidence Strength, and Resume Alignment remain separate.
- Unsupported requirements show safe gap actions and never offer generated evidence.
- Sticky tailoring footer preserves truthful gaps as warnings rather than blockers.
- Real mode consumes the authenticated HTTP API; `/jobs/demo/workspace` is an explicitly labelled visual demo.

## Run

```text
pnpm web:dev
```

Open `http://127.0.0.1:4173/jobs/demo/workspace` for the standalone demo. For real jobs, store the local MVP Bearer Token under the session-storage key `jac_api_token`, then open `/jobs/{job_id}/workspace` while the API and worker processes are running.

## Verification

- Production Vite build passes.
- Backend TypeScript strict checking remains green.
- Browser QA at 1440 × 900 confirms the 30/42/28 layout and sticky footer.
- Selecting the unsupported SQL requirement updates the URL and renders the genuine-gap state.
