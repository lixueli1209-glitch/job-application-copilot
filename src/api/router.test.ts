import { describe, expect, it, vi } from "vitest";
import type { UUID } from "../domain/types.js";
import { ApiRouter } from "./router.js";

const id = "00000000-0000-4000-8000-000000000001" as UUID;
const service = {
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  getExperienceBank: vi.fn(),
  listJobs: vi.fn(),
  updateJobSource: vi.fn(),
  updateJob: vi.fn(),
  archiveJob: vi.fn(),
  duplicateJob: vi.fn(),
  listResumes: vi.fn(),
  createResume: vi.fn(),
  deleteResume: vi.fn(),
  importResumePdf: vi.fn(),
  reorderResumeItems: vi.fn(),
  addResumeModule: vi.fn(),
  updateResumeModule: vi.fn(),
  deleteResumeModule: vi.fn(),
  confirmResumeImport: vi.fn(),
  getApplicationReadyProfile: vi.fn(),
  createJob: vi.fn(),
  getJob: vi.fn(),
  startAnalysis: vi.fn(),
  startMatch: vi.fn(),
  startTailoring: vi.fn(),
  getAsyncJob: vi.fn(),
  getLatestAnalysis: vi.fn(),
  getLatestMatch: vi.fn(),
  getProposal: vi.fn(),
  getResume: vi.fn(),
  listResumeRevisions: vi.fn(),
  applyProposal: vi.fn(),
  validateResume: vi.fn(),
  editResumeBullet: vi.fn(),
  startResumeExport: vi.fn(),
  getResumeExport: vi.fn(),
};
const router = new ApiRouter(service, "token", id);

describe("ApiRouter", () => {
  it("rejects unauthenticated requests", async () => {
    const response = await router.handle(new Request("http://local/api/jobs"));
    expect(response.status).toBe(401);
  });
  it("lists saved job JDs", async () => {
    service.listJobs.mockResolvedValueOnce({ jobs: [] });
    const response = await router.handle(
      new Request("http://local/api/jobs", {
        headers: { authorization: "Bearer token" },
      }),
    );
    expect(response.status).toBe(200);
    expect(service.listJobs).toHaveBeenCalledWith(id);
  });
  it("routes analysis creation and returns the response envelope", async () => {
    service.startAnalysis.mockResolvedValueOnce({
      async_job_id: id,
      status: "QUEUED",
    });
    const response = await router.handle(
      new Request(`http://local/api/jobs/${id}/analyses`, {
        method: "POST",
        headers: {
          authorization: "Bearer token",
          "content-type": "application/json",
        },
        body: JSON.stringify({ job_version: 1, language: "en", force: false }),
      }),
    );
    expect(response.status).toBe(202);
    expect(service.startAnalysis).toHaveBeenCalledWith(id, id, {
      job_version: 1,
      language: "en",
      force: false,
    });
    expect(await response.json()).toMatchObject({
      data: { async_job_id: id, status: "QUEUED" },
      meta: { request_id: expect.any(String) },
    });
  });
  it("uses a non-conflicting async job polling route", async () => {
    service.getAsyncJob.mockResolvedValueOnce({
      async_job_id: id,
      status: "RUNNING",
    });
    const response = await router.handle(
      new Request(`http://local/api/async-jobs/${id}`, {
        headers: { authorization: "Bearer token" },
      }),
    );
    expect(response.status).toBe(200);
    expect(service.getAsyncJob).toHaveBeenCalledWith(id, id);
  });
  it("routes Resume Editor reads and proposal decisions", async () => {
    service.getResume.mockResolvedValueOnce({
      resume_id: id,
      current_revision: null,
    });
    const read = await router.handle(
      new Request(`http://local/api/resumes/${id}`, {
        headers: { authorization: "Bearer token" },
      }),
    );
    expect(read.status).toBe(200);
    expect(service.getResume).toHaveBeenCalledWith(id, id);
    service.applyProposal.mockResolvedValueOnce({
      resume_revision_id: id,
      revision_no: 2,
    });
    const applied = await router.handle(
      new Request(`http://local/api/tailoring-proposals/${id}/apply`, {
        method: "POST",
        headers: {
          authorization: "Bearer token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          expected_base_resume_revision_id: id,
          decisions: [
            { tailoring_change_id: id, decision: "REJECTED", note: null },
          ],
        }),
      }),
    );
    expect(applied.status).toBe(200);
    expect(service.applyProposal).toHaveBeenCalled();
  });
  it("deletes a resume draft", async () => {
    service.deleteResume.mockResolvedValueOnce({
      resume_id: id,
      deleted: true,
    });
    const response = await router.handle(
      new Request(`http://local/api/resumes/${id}`, {
        method: "DELETE",
        headers: { authorization: "Bearer token" },
      }),
    );
    expect(response.status).toBe(200);
    expect(service.deleteResume).toHaveBeenCalledWith(id, id);
  });
});
