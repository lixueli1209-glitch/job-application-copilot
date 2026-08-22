export interface ApiEnvelope<T> {
  data: T;
  meta: { request_id: string };
}
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const localToken =
    location.hostname === "127.0.0.1" || location.hostname === "localhost"
      ? "local-demo-token-2026"
      : "";
  const token = sessionStorage.getItem("jac_api_token") ?? localToken;
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  const body = (await response.json()) as
    ApiEnvelope<T> | { error: { code: string; message: string } };
  if (!response.ok && "error" in body)
    throw new ApiError(body.error.code, body.error.message, response.status);
  return (body as ApiEnvelope<T>).data;
}

export interface ResumeRevisionRef {
  resume_revision_id: string;
  revision_no: number;
  freshness: "CURRENT" | "STALE" | "OUTDATED";
}
export interface ResumeResource {
  resume_id: string;
  name: string;
  language: string;
  target_role: string | null;
  template_id: string;
  status: string;
  current_revision_id: string | null;
  current_revision: ResumeRevisionRef | null;
}
export interface ResumeValidationResult {
  resume_revision_id: string;
  status: "PASSED" | "PENDING" | "FAILED";
  unsupported_claim_count: number;
  needs_review_count: number;
  estimated_pages: number;
  has_overflow: boolean;
  issues: Array<{ code: string; severity: string; message: string }>;
}
export interface ProposalDecisionInput {
  tailoring_change_id: string;
  decision: "ACCEPTED" | "REJECTED" | "CORRECTED" | "REMOVED";
  note?: string | null;
  corrected_bullet?: unknown;
}
export interface ResumeRevisionSummary {
  resume_revision_id: string;
  revision_no: number;
  parent_revision_id: string | null;
  source_proposal_revision_id: string | null;
  freshness: string;
  actor_type: string;
  change_summary: string | null;
  created_at: string;
  is_current: boolean;
  validation_count: number;
}

export const resumeApi = {
  get: (resumeId: string) => api<ResumeResource>(`/api/resumes/${resumeId}`),
  revisions: (resumeId: string) =>
    api<{ resume_id: string; revisions: ResumeRevisionSummary[] }>(
      `/api/resumes/${resumeId}/revisions`,
    ),
  applyProposal: (
    proposalId: string,
    baseRevisionId: string,
    decisions: ProposalDecisionInput[],
  ) =>
    api<ResumeRevisionRef>(`/api/tailoring-proposals/${proposalId}/apply`, {
      method: "POST",
      body: JSON.stringify({
        expected_base_resume_revision_id: baseRevisionId,
        decisions,
      }),
    }),
  validate: (resumeId: string, resumeRevisionId: string) =>
    api<ResumeValidationResult>(`/api/resumes/${resumeId}/validations`, {
      method: "POST",
      body: JSON.stringify({
        resume_revision_id: resumeRevisionId,
        checks: ["EVIDENCE", "METRICS", "SKILLS", "LAYOUT"],
      }),
    }),
  editBullet: (
    resumeId: string,
    bulletId: string,
    resumeRevisionId: string,
    text: string,
  ) =>
    api<ResumeResource>(
      `/api/resumes/${resumeId}/bullets/${bulletId}/versions`,
      {
        method: "POST",
        body: JSON.stringify({
          expected_resume_revision_id: resumeRevisionId,
          text,
          language: "zh-CN",
        }),
      },
    ),
  startExport: (
    resumeId: string,
    resumeRevisionId: string,
    validationId: string,
  ) =>
    api<any>(`/api/resumes/${resumeId}/exports`, {
      method: "POST",
      body: JSON.stringify({
        resume_revision_id: resumeRevisionId,
        resume_validation_id: validationId,
        format: "PDF",
      }),
    }),
  asyncJob: (jobId: string) => api<any>(`/api/async-jobs/${jobId}`),
  exportResult: (exportId: string) =>
    api<any>(`/api/resume-exports/${exportId}`),
  reorder: (resumeId: string, resumeRevisionId: string, itemIds: string[]) =>
    api<ResumeResource>(`/api/resumes/${resumeId}/reorder-items`, {
      method: "POST",
      body: JSON.stringify({
        expected_resume_revision_id: resumeRevisionId,
        item_ids: itemIds,
      }),
    }),
  addModule: (
    resumeId: string,
    resumeRevisionId: string,
    input: {
      company: string;
      role: string;
      date: string | null;
      section_title: string;
      bullet_text: string;
    },
  ) =>
    api<any>(`/api/resumes/${resumeId}/modules`, {
      method: "POST",
      body: JSON.stringify({
        expected_resume_revision_id: resumeRevisionId,
        ...input,
      }),
    }),
  updateModule: (
    resumeId: string,
    itemId: string,
    resumeRevisionId: string,
    input: {
      company: string;
      role: string;
      date: string | null;
      section_title: string;
    },
  ) =>
    api<any>(`/api/resumes/${resumeId}/modules/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify({
        expected_resume_revision_id: resumeRevisionId,
        ...input,
      }),
    }),
  deleteModule: (resumeId: string, itemId: string, resumeRevisionId: string) =>
    api<any>(`/api/resumes/${resumeId}/modules/${itemId}`, {
      method: "DELETE",
      body: JSON.stringify({ expected_resume_revision_id: resumeRevisionId }),
    }),
  confirmImport: (resumeId: string, resumeRevisionId: string) =>
    api<any>(`/api/resumes/${resumeId}/confirm-import`, {
      method: "POST",
      body: JSON.stringify({ expected_resume_revision_id: resumeRevisionId }),
    }),
};
