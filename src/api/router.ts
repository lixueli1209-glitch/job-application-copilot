import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { UUID } from "../domain/types.js";
import {
  ApiConflictError,
  ApiNotFoundError,
  ApiVersionConflictError,
  type WorkspaceService,
} from "./workspace-service.js";

type WorkspaceApi = Pick<
  WorkspaceService,
  | "getProfile"
  | "updateProfile"
  | "getExperienceBank"
  | "listJobs"
  | "updateJobSource"
  | "updateJob"
  | "archiveJob"
  | "duplicateJob"
  | "listResumes"
  | "createResume"
  | "deleteResume"
  | "importResumePdf"
  | "reorderResumeItems"
  | "addResumeModule"
  | "updateResumeModule"
  | "deleteResumeModule"
  | "confirmResumeImport"
  | "getApplicationReadyProfile"
  | "createJob"
  | "getJob"
  | "startAnalysis"
  | "startMatch"
  | "startTailoring"
  | "getAsyncJob"
  | "getLatestAnalysis"
  | "getLatestMatch"
  | "getProposal"
  | "getResume"
  | "listResumeRevisions"
  | "applyProposal"
  | "validateResume"
  | "editResumeBullet"
  | "startResumeExport"
  | "getResumeExport"
>;

const uuid = z.string().uuid() as z.ZodType<UUID>;
const jsonHeaders = { "content-type": "application/json; charset=utf-8" };
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: jsonHeaders });

export class ApiRouter {
  constructor(
    private readonly service: WorkspaceApi,
    private readonly authToken: string,
    private readonly userId: UUID,
  ) {}

  async handle(request: Request): Promise<Response> {
    const requestId = randomUUID();
    try {
      if (request.headers.get("authorization") !== `Bearer ${this.authToken}`)
        return reply(401, {
          error: {
            code: "UNAUTHORIZED",
            message: "Authentication required",
            details: {},
            retryable: false,
          },
          meta: { request_id: requestId },
        });
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/$/, "");
      let match: RegExpMatchArray | null;
      let data: unknown;
      let status = 200;
      if (request.method === "GET" && path === "/api/profile") {
        data = await this.service.getProfile(this.userId);
      } else if (request.method === "PATCH" && path === "/api/profile") {
        data = await this.service.updateProfile(
          this.userId,
          await request.json(),
        );
      } else if (request.method === "GET" && path === "/api/experience-bank") {
        data = await this.service.getExperienceBank(this.userId);
      } else if (request.method === "GET" && path === "/api/jobs") {
        data = await this.service.listJobs(this.userId);
      } else if (request.method === "GET" && path === "/api/resumes") {
        data = await this.service.listResumes(this.userId);
      } else if (request.method === "POST" && path === "/api/resumes") {
        data = await this.service.createResume(
          this.userId,
          await request.json(),
        );
        status = 201;
      } else if (
        request.method === "DELETE" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)$/))
      ) {
        data = await this.service.deleteResume(
          this.userId,
          uuid.parse(match[1]),
        );
      } else if (request.method === "POST" && path === "/api/resume-imports") {
        data = await this.service.importResumePdf(
          this.userId,
          await request.json(),
        );
        status = 201;
      } else if (
        request.method === "GET" &&
        path === "/api/application-ready-profile"
      ) {
        const resumeId = url.searchParams.get("resume_id");
        data = await this.service.getApplicationReadyProfile(
          this.userId,
          resumeId ? uuid.parse(resumeId) : undefined,
        );
      } else if (request.method === "POST" && path === "/api/jobs") {
        data = await this.service.createJob(this.userId, await request.json());
        status = 201;
      } else if (
        request.method === "PATCH" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)\/source$/))
      ) {
        data = await this.service.updateJobSource(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
      } else if (
        request.method === "PATCH" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)$/))
      ) {
        data = await this.service.updateJob(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
      } else if (
        request.method === "DELETE" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)$/))
      ) {
        data = await this.service.archiveJob(this.userId, uuid.parse(match[1]));
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)\/duplicate$/))
      ) {
        data = await this.service.duplicateJob(
          this.userId,
          uuid.parse(match[1]),
        );
        status = 201;
      } else if (
        request.method === "GET" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)$/))
      ) {
        data = await this.service.getJob(this.userId, uuid.parse(match[1]));
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)\/analyses$/))
      ) {
        data = await this.service.startAnalysis(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
        status = 202;
      } else if (
        request.method === "GET" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)\/analyses\/latest$/))
      ) {
        data = await this.service.getLatestAnalysis(
          this.userId,
          uuid.parse(match[1]),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)\/matches$/))
      ) {
        data = await this.service.startMatch(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
        status = 202;
      } else if (
        request.method === "GET" &&
        (match = path.match(/^\/api\/jobs\/([^/]+)\/matches\/latest$/))
      ) {
        data = await this.service.getLatestMatch(
          this.userId,
          uuid.parse(match[1]),
        );
      } else if (
        request.method === "GET" &&
        (match = path.match(/^\/api\/async-jobs\/([^/]+)$/))
      ) {
        data = await this.service.getAsyncJob(
          this.userId,
          uuid.parse(match[1]),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/tailoring-proposals$/))
      ) {
        data = await this.service.startTailoring(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
        status = 202;
      } else if (
        request.method === "GET" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)$/))
      ) {
        data = await this.service.getResume(this.userId, uuid.parse(match[1]));
      } else if (
        request.method === "GET" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/revisions$/))
      ) {
        data = await this.service.listResumeRevisions(
          this.userId,
          uuid.parse(match[1]),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/reorder-items$/))
      ) {
        data = await this.service.reorderResumeItems(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/modules$/))
      ) {
        data = await this.service.addResumeModule(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
        status = 201;
      } else if (
        request.method === "PATCH" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/modules\/([^/]+)$/))
      ) {
        data = await this.service.updateResumeModule(
          this.userId,
          uuid.parse(match[1]),
          uuid.parse(match[2]),
          await request.json(),
        );
      } else if (
        request.method === "DELETE" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/modules\/([^/]+)$/))
      ) {
        data = await this.service.deleteResumeModule(
          this.userId,
          uuid.parse(match[1]),
          uuid.parse(match[2]),
          await request.json(),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/confirm-import$/))
      ) {
        data = await this.service.confirmResumeImport(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/exports$/))
      ) {
        data = await this.service.startResumeExport(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
        status = 202;
      } else if (
        request.method === "GET" &&
        (match = path.match(/^\/api\/resume-exports\/([^/]+)$/))
      ) {
        data = await this.service.getResumeExport(
          this.userId,
          uuid.parse(match[1]),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/resumes\/([^/]+)\/validations$/))
      ) {
        data = await this.service.validateResume(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(
          /^\/api\/resumes\/([^/]+)\/bullets\/([^/]+)\/versions$/,
        ))
      ) {
        data = await this.service.editResumeBullet(
          this.userId,
          uuid.parse(match[1]),
          uuid.parse(match[2]),
          await request.json(),
        );
        status = 201;
      } else if (
        request.method === "GET" &&
        (match = path.match(/^\/api\/tailoring-proposals\/([^/]+)$/))
      ) {
        data = await this.service.getProposal(
          this.userId,
          uuid.parse(match[1]),
        );
      } else if (
        request.method === "POST" &&
        (match = path.match(/^\/api\/tailoring-proposals\/([^/]+)\/apply$/))
      ) {
        data = await this.service.applyProposal(
          this.userId,
          uuid.parse(match[1]),
          await request.json(),
        );
      } else
        return reply(404, {
          error: {
            code: "ROUTE_NOT_FOUND",
            message: "Route not found",
            details: {},
            retryable: false,
          },
          meta: { request_id: requestId },
        });
      return reply(status, { data, meta: { request_id: requestId } });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "PDF_TEXT_NOT_EXTRACTABLE"
      )
        return reply(422, {
          error: {
            code: "PDF_TEXT_NOT_EXTRACTABLE",
            message:
              "该 PDF 未检测到可复制文字，可能是扫描图片；请上传文字版 PDF",
            details: { ocr_required: true },
            retryable: false,
          },
          meta: { request_id: requestId },
        });
      if (error instanceof Error && error.message === "INVALID_PDF")
        return reply(400, {
          error: {
            code: "INVALID_PDF",
            message: "文件不是有效的 PDF",
            details: {},
            retryable: false,
          },
          meta: { request_id: requestId },
        });
      if (error instanceof z.ZodError)
        return reply(400, {
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed",
            details: { issues: error.issues },
            retryable: false,
          },
          meta: { request_id: requestId },
        });
      if (error instanceof ApiConflictError)
        return reply(409, {
          error: {
            code: error.code,
            message: error.message,
            details: { existing_job_id: error.existing_job_id },
            retryable: false,
          },
          meta: { request_id: requestId },
        });
      if (error instanceof ApiVersionConflictError)
        return reply(409, {
          error: {
            code: error.code,
            message: error.message,
            details: {},
            retryable: false,
          },
          meta: { request_id: requestId },
        });
      if (error instanceof ApiNotFoundError)
        return reply(404, {
          error: {
            code: error.code,
            message: error.message,
            details: {},
            retryable: false,
          },
          meta: { request_id: requestId },
        });
      return reply(500, {
        error: {
          code: "INTERNAL_ERROR",
          message: "Internal server error",
          details: {},
          retryable: true,
        },
        meta: { request_id: requestId },
      });
    }
  }
}
