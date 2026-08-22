import { createHash } from "node:crypto";
import type { QueryResultRow } from "pg";
import { z } from "zod";
import type { UUID } from "../domain/types.js";
import { tailoringPreferencesSchema } from "../domain/schemas.js";
import type { Database } from "../db/client.js";
import { enqueueAsyncJob } from "../jobs/enqueue.js";
import type { Clock, IdGenerator } from "../runtime/ports.js";
import { PostgresAiRuntimeRepository } from "../db/postgres-runtime-repository.js";
import { applyProposalReview } from "../runtime/review.js";
import { extractPdfText, resumeLines } from "./pdf-text.js";

const uuid = z.string().uuid() as z.ZodType<UUID>;

export const createJobSchema = z
  .object({
    company: z.string().trim().min(1),
    position: z.string().trim().min(1),
    location: z.string().trim().min(1).nullable().optional(),
    source: z.string().trim().min(1).nullable().optional(),
    url: z.string().url().nullable().optional(),
    jd_raw: z.string().trim().min(1),
    language: z.string().trim().min(1).nullable().optional(),
  })
  .strict();
export const updateJobSourceSchema = z
  .object({ source_url: z.string().url().nullable() })
  .strict();
export const updateJobSchema = createJobSchema
  .extend({ expected_version: z.number().int().positive() })
  .strict();

export const startAnalysisSchema = z
  .object({
    job_version: z.number().int().positive(),
    language: z.string().optional(),
    force: z.boolean().default(false),
  })
  .strict();
export const startMatchSchema = z
  .object({
    analysis_id: uuid,
    career_data_revision: uuid,
    evaluated_resume_revision_id: uuid.nullable().default(null),
    force: z.boolean().default(false),
  })
  .strict();
export const startTailoringSchema = z
  .object({
    job_revision_id: uuid,
    analysis_id: uuid,
    match_id: uuid,
    career_data_revision: uuid,
    base_resume_revision_id: uuid,
    preferences: tailoringPreferencesSchema,
    force: z.boolean().default(false),
  })
  .strict();
export const applyProposalSchema = z
  .object({
    expected_base_resume_revision_id: uuid,
    decisions: z
      .array(
        z
          .object({
            tailoring_change_id: uuid,
            decision: z.enum(["ACCEPTED", "REJECTED", "CORRECTED", "REMOVED"]),
            note: z.string().nullable().default(null),
            corrected_bullet: z.unknown().optional(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export const validateResumeSchema = z
  .object({
    resume_revision_id: uuid,
    checks: z
      .array(z.enum(["EVIDENCE", "METRICS", "SKILLS", "LAYOUT"]))
      .default(["EVIDENCE", "METRICS", "SKILLS", "LAYOUT"]),
  })
  .strict();
export const editResumeBulletSchema = z
  .object({
    expected_resume_revision_id: uuid,
    text: z.string().trim().min(1),
    language: z.string().trim().min(1).optional(),
  })
  .strict();
export const startResumeExportSchema = z
  .object({
    resume_revision_id: uuid,
    resume_validation_id: uuid,
    format: z.literal("PDF"),
  })
  .strict();
export const createResumeSchema = z
  .object({
    name: z.string().trim().min(1),
    language: z.string().trim().min(1).default("zh-CN"),
    target_role: z.string().trim().nullable().default(null),
    template_id: z.string().trim().min(1).default("clear-professional"),
  })
  .strict();
export const importResumePdfSchema = z
  .object({
    file_name: z.string().trim().min(1).max(180),
    mime_type: z.literal("application/pdf"),
    content_base64: z.string().min(8).max(14_000_000),
  })
  .strict();
export const reorderResumeItemsSchema = z
  .object({ expected_resume_revision_id: uuid, item_ids: z.array(uuid).min(1) })
  .strict();
export const addResumeModuleSchema = z
  .object({
    expected_resume_revision_id: uuid,
    company: z.string().trim().min(1),
    role: z.string().trim().min(1),
    date: z.string().trim().nullable().default(null),
    section_title: z.string().trim().min(1).default("工作经历"),
    bullet_text: z.string().trim().min(1),
  })
  .strict();
export const updateResumeModuleSchema = z
  .object({
    expected_resume_revision_id: uuid,
    company: z.string().trim().min(1),
    role: z.string().trim().min(1),
    date: z.string().trim().nullable().default(null),
    section_title: z.string().trim().min(1),
  })
  .strict();
export const deleteResumeModuleSchema = z
  .object({ expected_resume_revision_id: uuid })
  .strict();
export const confirmResumeImportSchema = z
  .object({ expected_resume_revision_id: uuid })
  .strict();
const nullableText = z.string().trim().nullable();
const datedEntry = z
  .object({
    id: uuid.optional(),
    start_date: nullableText,
    end_date: nullableText,
  })
  .strict();
const experienceEntry = datedEntry
  .extend({
    organization: z.string().trim().min(1),
    position: z.string().trim().min(1),
    summary: nullableText,
  })
  .strict();
const educationEntry = datedEntry
  .extend({
    school: z.string().trim().min(1),
    major: nullableText,
    degree: z.string().trim().min(1),
  })
  .strict();
const projectEntry = datedEntry
  .extend({
    name: z.string().trim().min(1),
    role: nullableText,
    description: nullableText,
    responsibilities: nullableText,
  })
  .strict();
const languageEntry = z
  .object({
    id: uuid.optional(),
    language_name: z.string().trim().min(1),
    overall_level: nullableText,
    listening_speaking_level: nullableText,
    reading_writing_level: nullableText,
  })
  .strict();
const awardEntry = z
  .object({
    id: uuid.optional(),
    title: z.string().trim().min(1),
    issuer: nullableText,
    awarded_on: nullableText,
    description: nullableText,
  })
  .strict();
export const updateProfileSchema = z
  .object({
    version: z.number().int().positive(),
    first_name: z.string().trim().min(1),
    last_name: z.string().trim().min(1),
    preferred_name: nullableText,
    phone: nullableText,
    email: z.string().email().nullable(),
    location_text: nullableText,
    gender: nullableText.optional().default(null),
    date_of_birth: nullableText.optional().default(null),
    work_status: nullableText,
    highest_degree: nullableText,
    current_company: nullableText,
    id_type: nullableText.optional().default(null),
    self_description: nullableText.optional().default(null),
    linkedin_url: z.string().url().nullable(),
    github_url: z.string().url().nullable(),
    portfolio_url: z.string().url().nullable(),
    personal_website: z.string().url().nullable(),
    preferences: z
      .object({
        current_salary_amount: z
          .number()
          .nonnegative()
          .nullable()
          .optional()
          .default(null),
        current_salary_currency: z
          .string()
          .length(3)
          .nullable()
          .optional()
          .default(null),
        expected_salary_amount: z
          .number()
          .nonnegative()
          .nullable()
          .optional()
          .default(null),
        expected_salary_currency: z
          .string()
          .length(3)
          .nullable()
          .optional()
          .default(null),
        expected_locations: z.array(z.string()),
        target_roles: z.array(z.string()),
        target_industries: z.array(z.string()),
        employment_types: z.array(z.string()),
        available_date: z.string().nullable(),
      })
      .strict(),
    work_experiences: z.array(experienceEntry).optional(),
    internships: z.array(experienceEntry).optional(),
    education: z.array(educationEntry).optional(),
    projects: z.array(projectEntry).optional(),
    languages: z.array(languageEntry).optional(),
    awards: z.array(awardEntry).optional(),
  })
  .strict();

interface Row extends QueryResultRow {
  [key: string]: unknown;
}

interface ImportedResumeBlock {
  title: string;
  company: string;
  role: string;
  date_text: string | null;
  section_title: string;
  bullets: string[];
}

export function groupImportedResumeLines(
  lines: string[],
): ImportedResumeBlock[] {
  const datePattern =
    /(?:19|20)\d{2}[./年-]\d{1,2}(?:月)?\s*(?:—|–|-|至|~)\s*(?:(?:19|20)\d{2}[./年-]\d{1,2}(?:月)?|至今|现在)/i;
  const headings =
    /^(个人信息|求职意向|工作经历|工作经验|实习经历|教育背景|教育经历|项目经验|技能|专业技能|语言能力|自我评价|获奖经历|experience|employment|education|projects?|skills?)$/i;
  const starts = lines
    .map((line, index) =>
      datePattern.test(line) && line.length <= 220 ? index : -1,
    )
    .filter((index) => index >= 0);
  if (!starts.length) {
    const bullets = lines
      .filter((line) => !headings.test(line) && !/@/.test(line))
      .slice(0, 24);
    return bullets.length
      ? [
          {
            title: "PDF 导入内容（待确认）",
            company: "PDF 导入（待确认）",
            role: "请核对公司、职位与日期",
            date_text: null,
            section_title: "经历",
            bullets,
          },
        ]
      : [];
  }
  return starts
    .map((start, position) => {
      const header = lines[start]!,
        end = starts[position + 1] ?? lines.length,
        date = header.match(datePattern)?.[0] ?? null,
        withoutDate = header
          .replace(datePattern, "")
          .trim()
          .replace(/[｜|·]+$/g, "")
          .trim(),
        companyMatch = withoutDate.match(
          /^(.+?(?:公司|集团|大学|学院|研究院|中心|事务所|工作室))/,
        ),
        company =
          companyMatch?.[1]?.trim() ||
          withoutDate.split(/\s{2,}|[｜|]/)[0]?.trim() ||
          "待确认机构",
        role =
          withoutDate
            .slice(company.length)
            .replace(/^[\s｜|·:：-]+/, "")
            .trim() || "职位待确认",
        section_title = /大学|学院|学校|教育/.test(header)
          ? "教育背景"
          : /实习/.test(header)
            ? "实习经历"
            : /项目/.test(header)
              ? "项目经验"
              : "工作经历",
        bullets = lines
          .slice(start + 1, end)
          .filter(
            (line) =>
              !headings.test(line) && line !== header && line.length >= 4,
          )
          .slice(0, 16);
      return {
        title: header,
        company,
        role,
        date_text: date,
        section_title,
        bullets,
      };
    })
    .filter((block) => block.company || block.bullets.length);
}

export class ApiConflictError extends Error {
  readonly code = "JOB_ALREADY_EXISTS";
  constructor(readonly existing_job_id: UUID) {
    super("A job with this canonical URL already exists");
  }
}
export class ApiNotFoundError extends Error {
  readonly code = "NOT_FOUND";
}
export class ApiVersionConflictError extends Error {
  readonly code = "VERSION_CONFLICT";
  constructor() {
    super("The resume has changed since it was opened");
  }
}

export class WorkspaceService {
  readonly #runtimeRepository: PostgresAiRuntimeRepository;
  constructor(
    private readonly db: Database,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {
    this.#runtimeRepository = new PostgresAiRuntimeRepository(db, ids, clock);
  }

  async createJob(userId: UUID, raw: unknown) {
    const input = createJobSchema.parse(raw);
    const jobId = this.ids.uuid();
    const revisionId = this.ids.uuid();
    const contentHash = createHash("sha256").update(input.jd_raw).digest("hex");
    try {
      await this.db.transaction(async (tx) => {
        await tx.query(
          "INSERT INTO jobs(job_id,user_id,canonical_url,source_platform) VALUES($1,$2,$3,$4)",
          [jobId, userId, input.url ?? null, input.source ?? null],
        );
        await tx.query(
          `INSERT INTO job_revisions(job_revision_id,job_id,revision_no,company,position,location_text,source_url,jd_raw,language,content_hash,created_by)
          VALUES($1,$2,1,$3,$4,$5,$6,$7,$8,$9,'USER')`,
          [
            revisionId,
            jobId,
            input.company,
            input.position,
            input.location ?? null,
            input.url ?? null,
            input.jd_raw,
            input.language ?? null,
            contentHash,
          ],
        );
      });
    } catch (error) {
      if (input.url) {
        const existing = await this.db.query<{ job_id: UUID } & QueryResultRow>(
          "SELECT job_id FROM jobs WHERE user_id=$1 AND canonical_url=$2 AND archived_at IS NULL",
          [userId, input.url],
        );
        if (existing.rows[0])
          throw new ApiConflictError(existing.rows[0].job_id);
      }
      throw error;
    }
    return this.getJob(userId, jobId);
  }

  async listJobs(userId: UUID) {
    const jobs = (
      await this.db.query<Row>(
        `SELECT j.job_id,j.source_platform,j.created_at,jr.job_revision_id,jr.revision_no,jr.company,jr.position,jr.location_text,jr.source_url,jr.language,jr.created_at revision_created_at,(SELECT count(*) FROM jd_analysis_revisions a WHERE a.job_id=j.job_id)::int analysis_count FROM jobs j JOIN LATERAL(SELECT * FROM job_revisions r WHERE r.job_id=j.job_id ORDER BY r.revision_no DESC LIMIT 1) jr ON true WHERE j.user_id=$1 AND j.archived_at IS NULL ORDER BY jr.created_at DESC`,
        [userId],
      )
    ).rows;
    return { jobs };
  }

  async updateJobSource(userId: UUID, jobId: UUID, raw: unknown) {
    const input = updateJobSourceSchema.parse(raw),
      current = (
        await this.db.query<Row>(
          `SELECT jr.* FROM job_revisions jr JOIN jobs j USING(job_id) WHERE jr.job_id=$1 AND j.user_id=$2 AND j.archived_at IS NULL ORDER BY jr.revision_no DESC LIMIT 1`,
          [jobId, userId],
        )
      ).rows[0];
    if (!current) throw new ApiNotFoundError("Job not found");
    if ((current.source_url ?? null) === input.source_url)
      return this.getJob(userId, jobId);
    const revisionId = this.ids.uuid(),
      next = Number(current.revision_no) + 1,
      hash = createHash("sha256")
        .update(`${current.jd_raw}\nSOURCE:${input.source_url ?? ""}`)
        .digest("hex"),
      now = this.clock.now();
    await this.db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO job_revisions(job_revision_id,job_id,revision_no,parent_revision_id,company,position,location_text,source_url,jd_raw,language,content_hash,created_by,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'USER',$12)`,
        [
          revisionId,
          jobId,
          next,
          current.job_revision_id,
          current.company,
          current.position,
          current.location_text,
          input.source_url,
          current.jd_raw,
          current.language,
          hash,
          now,
        ],
      );
      await tx.query(
        "UPDATE jobs SET canonical_url=$3 WHERE job_id=$1 AND user_id=$2",
        [jobId, userId, input.source_url],
      );
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,'job.source_url.updated','JOB',$3,$4,$5::jsonb,$6)`,
        [
          this.ids.uuid(),
          userId,
          jobId,
          revisionId,
          JSON.stringify({ source_url: input.source_url }),
          now,
        ],
      );
    });
    return this.getJob(userId, jobId);
  }

  async updateJob(userId: UUID, jobId: UUID, raw: unknown) {
    const input = updateJobSchema.parse(raw),
      current = (
        await this.db.query<Row>(
          `SELECT jr.*,j.source_platform FROM job_revisions jr JOIN jobs j USING(job_id) WHERE jr.job_id=$1 AND j.user_id=$2 AND j.archived_at IS NULL ORDER BY jr.revision_no DESC LIMIT 1`,
          [jobId, userId],
        )
      ).rows[0];
    if (!current) throw new ApiNotFoundError("Job not found");
    if (Number(current.revision_no) !== input.expected_version)
      throw new ApiVersionConflictError();
    const revisionId = this.ids.uuid(),
      hash = createHash("sha256")
        .update(
          JSON.stringify({
            jd: input.jd_raw,
            company: input.company,
            position: input.position,
            url: input.url,
          }),
        )
        .digest("hex"),
      now = this.clock.now();
    await this.db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO job_revisions(job_revision_id,job_id,revision_no,parent_revision_id,company,position,location_text,source_url,jd_raw,language,content_hash,created_by,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'USER',$12)`,
        [
          revisionId,
          jobId,
          input.expected_version + 1,
          current.job_revision_id,
          input.company,
          input.position,
          input.location ?? null,
          input.url ?? null,
          input.jd_raw,
          input.language ?? current.language,
          hash,
          now,
        ],
      );
      await tx.query(
        "UPDATE jobs SET canonical_url=$3,source_platform=$4 WHERE job_id=$1 AND user_id=$2",
        [
          jobId,
          userId,
          input.url ?? null,
          input.source ?? current.source_platform,
        ],
      );
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,'job.updated','JOB',$3,$4,'{}',$5)`,
        [this.ids.uuid(), userId, jobId, revisionId, now],
      );
    });
    return this.getJob(userId, jobId);
  }
  async archiveJob(userId: UUID, jobId: UUID) {
    const now = this.clock.now(),
      result = await this.db.query(
        "UPDATE jobs SET archived_at=$3 WHERE job_id=$1 AND user_id=$2 AND archived_at IS NULL",
        [jobId, userId, now],
      );
    if ((result.rowCount ?? 0) !== 1)
      throw new ApiNotFoundError("Job not found");
    return { job_id: jobId, archived: true };
  }
  async duplicateJob(userId: UUID, jobId: UUID) {
    const current = await this.getJob(userId, jobId);
    return this.createJob(userId, {
      company: `${current.company}（副本）`,
      position: current.position,
      location: current.location_text,
      source: current.source_platform,
      url: null,
      jd_raw: current.jd_raw,
      language: current.language,
    });
  }

  async getProfile(userId: UUID) {
    const profile = (
      await this.db.query<Row>("SELECT * FROM profiles WHERE user_id=$1", [
        userId,
      ])
    ).rows[0];
    if (!profile) throw new ApiNotFoundError("Profile not found");
    const preferences =
      (
        await this.db.query<Row>(
          "SELECT * FROM job_preferences WHERE user_id=$1",
          [userId],
        )
      ).rows[0] ?? null;
    const education = (
      await this.db.query<Row>(
        "SELECT education_id id,school,degree,major,start_date,end_date FROM educations WHERE user_id=$1 AND archived_at IS NULL ORDER BY start_date DESC NULLS LAST",
        [userId],
      )
    ).rows;
    const workExperiences = (
      await this.db.query<Row>(
        "SELECT experience_id id,organization,position,start_date,end_date,summary FROM experiences WHERE user_id=$1 AND experience_type='WORK' AND archived_at IS NULL ORDER BY start_date DESC NULLS LAST",
        [userId],
      )
    ).rows;
    const internships = (
      await this.db.query<Row>(
        "SELECT experience_id id,organization,position,start_date,end_date,summary FROM experiences WHERE user_id=$1 AND experience_type='INTERNSHIP' AND archived_at IS NULL ORDER BY start_date DESC NULLS LAST",
        [userId],
      )
    ).rows;
    const projects = (
      await this.db.query<Row>(
        "SELECT e.experience_id id,p.name,p.role,p.start_date,p.end_date,p.description,e.summary responsibilities FROM experiences e JOIN projects p ON p.experience_id=e.experience_id AND p.archived_at IS NULL WHERE e.user_id=$1 AND e.experience_type='PROJECT' AND e.archived_at IS NULL ORDER BY p.start_date DESC NULLS LAST",
        [userId],
      )
    ).rows;
    const languages = (
      await this.db.query<Row>(
        "SELECT language_proficiency_id id,language_name,overall_level,listening_speaking_level,reading_writing_level FROM language_proficiencies WHERE user_id=$1 AND archived_at IS NULL ORDER BY created_at",
        [userId],
      )
    ).rows;
    const awards = (
      await this.db.query<Row>(
        "SELECT award_id id,title,issuer,awarded_on,description FROM awards WHERE user_id=$1 AND archived_at IS NULL ORDER BY awarded_on DESC NULLS LAST",
        [userId],
      )
    ).rows;
    const career =
      (
        await this.db.query<Row>(
          "SELECT career_data_revision_id,revision_no,change_summary,created_at FROM career_data_revisions WHERE user_id=$1 ORDER BY revision_no DESC LIMIT 1",
          [userId],
        )
      ).rows[0] ?? null;
    return {
      profile,
      preferences,
      education,
      work_experiences: workExperiences,
      internships,
      projects,
      languages,
      awards,
      career_data_revision: career,
    };
  }

  async updateProfile(userId: UUID, raw: unknown) {
    const input = updateProfileSchema.parse(raw);
    const revisionId = this.ids.uuid();
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const update = await tx.query(
        `UPDATE profiles SET first_name=$3,last_name=$4,preferred_name=$5,phone=$6,email=$7,location_text=$8,gender=$9,date_of_birth=$10,work_status=$11,highest_degree=$12,current_company=$13,id_type=$14,self_description=$15,linkedin_url=$16,github_url=$17,portfolio_url=$18,personal_website=$19,version=version+1,updated_at=$20 WHERE user_id=$1 AND version=$2`,
        [
          userId,
          input.version,
          input.first_name,
          input.last_name,
          input.preferred_name,
          input.phone,
          input.email,
          input.location_text,
          input.gender,
          input.date_of_birth,
          input.work_status,
          input.highest_degree,
          input.current_company,
          input.id_type,
          input.self_description,
          input.linkedin_url,
          input.github_url,
          input.portfolio_url,
          input.personal_website,
          now,
        ],
      );
      if ((update.rowCount ?? 0) !== 1) throw new ApiVersionConflictError();
      await tx.query(
        `INSERT INTO job_preferences(user_id,current_salary_amount,current_salary_currency,expected_salary_amount,expected_salary_currency,expected_locations,target_roles,target_industries,employment_types,available_date) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(user_id) DO UPDATE SET current_salary_amount=EXCLUDED.current_salary_amount,current_salary_currency=EXCLUDED.current_salary_currency,expected_salary_amount=EXCLUDED.expected_salary_amount,expected_salary_currency=EXCLUDED.expected_salary_currency,expected_locations=EXCLUDED.expected_locations,target_roles=EXCLUDED.target_roles,target_industries=EXCLUDED.target_industries,employment_types=EXCLUDED.employment_types,available_date=EXCLUDED.available_date,version=job_preferences.version+1,updated_at=$11`,
        [
          userId,
          input.preferences.current_salary_amount,
          input.preferences.current_salary_amount === null
            ? null
            : input.preferences.current_salary_currency,
          input.preferences.expected_salary_amount,
          input.preferences.expected_salary_amount === null
            ? null
            : input.preferences.expected_salary_currency,
          input.preferences.expected_locations,
          input.preferences.target_roles,
          input.preferences.target_industries,
          input.preferences.employment_types,
          input.preferences.available_date,
          now,
        ],
      );
      const syncExperiences = async (
        items: typeof input.work_experiences,
        type: "WORK" | "INTERNSHIP",
      ) => {
        if (!items) return;
        const kept: UUID[] = [];
        for (const item of items) {
          const id = item.id ?? this.ids.uuid();
          kept.push(id);
          if (item.id) {
            const result = await tx.query(
              "UPDATE experiences SET organization=$3,position=$4,start_date=$5,end_date=$6,summary=$7,version=version+1,updated_at=$8 WHERE experience_id=$1 AND user_id=$2 AND experience_type=$9",
              [
                id,
                userId,
                item.organization,
                item.position,
                item.start_date,
                item.end_date,
                item.summary,
                now,
                type,
              ],
            );
            if ((result.rowCount ?? 0) !== 1)
              throw new ApiNotFoundError("Experience not found");
          } else
            await tx.query(
              "INSERT INTO experiences(experience_id,user_id,experience_type,organization,position,start_date,end_date,summary) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
              [
                id,
                userId,
                type,
                item.organization,
                item.position,
                item.start_date,
                item.end_date,
                item.summary,
              ],
            );
        }
        await tx.query(
          "UPDATE experiences SET archived_at=$3 WHERE user_id=$1 AND experience_type=$2 AND archived_at IS NULL AND NOT (experience_id=ANY($4::uuid[]))",
          [userId, type, now, kept],
        );
      };
      await syncExperiences(input.work_experiences, "WORK");
      await syncExperiences(input.internships, "INTERNSHIP");
      if (input.education) {
        const kept: UUID[] = [];
        for (const item of input.education) {
          const id = item.id ?? this.ids.uuid();
          kept.push(id);
          if (item.id) {
            const result = await tx.query(
              "UPDATE educations SET school=$3,major=$4,degree=$5,start_date=$6,end_date=$7,version=version+1,updated_at=$8 WHERE education_id=$1 AND user_id=$2",
              [
                id,
                userId,
                item.school,
                item.major,
                item.degree,
                item.start_date,
                item.end_date,
                now,
              ],
            );
            if ((result.rowCount ?? 0) !== 1)
              throw new ApiNotFoundError("Education not found");
          } else
            await tx.query(
              "INSERT INTO educations(education_id,user_id,school,major,degree,start_date,end_date) VALUES($1,$2,$3,$4,$5,$6,$7)",
              [
                id,
                userId,
                item.school,
                item.major,
                item.degree,
                item.start_date,
                item.end_date,
              ],
            );
        }
        await tx.query(
          "UPDATE educations SET archived_at=$2 WHERE user_id=$1 AND archived_at IS NULL AND NOT (education_id=ANY($3::uuid[]))",
          [userId, now, kept],
        );
      }
      if (input.languages) {
        const kept: UUID[] = [];
        for (const item of input.languages) {
          const id = item.id ?? this.ids.uuid();
          kept.push(id);
          if (item.id)
            await tx.query(
              "UPDATE language_proficiencies SET language_name=$3,overall_level=$4,listening_speaking_level=$5,reading_writing_level=$6,version=version+1,updated_at=$7 WHERE language_proficiency_id=$1 AND user_id=$2",
              [
                id,
                userId,
                item.language_name,
                item.overall_level,
                item.listening_speaking_level,
                item.reading_writing_level,
                now,
              ],
            );
          else
            await tx.query(
              "INSERT INTO language_proficiencies(language_proficiency_id,user_id,language_name,overall_level,listening_speaking_level,reading_writing_level) VALUES($1,$2,$3,$4,$5,$6)",
              [
                id,
                userId,
                item.language_name,
                item.overall_level,
                item.listening_speaking_level,
                item.reading_writing_level,
              ],
            );
        }
        await tx.query(
          "UPDATE language_proficiencies SET archived_at=$2 WHERE user_id=$1 AND archived_at IS NULL AND NOT (language_proficiency_id=ANY($3::uuid[]))",
          [userId, now, kept],
        );
      }
      if (input.awards) {
        const kept: UUID[] = [];
        for (const item of input.awards) {
          const id = item.id ?? this.ids.uuid();
          kept.push(id);
          if (item.id)
            await tx.query(
              "UPDATE awards SET title=$3,issuer=$4,awarded_on=$5,description=$6,version=version+1,updated_at=$7 WHERE award_id=$1 AND user_id=$2",
              [
                id,
                userId,
                item.title,
                item.issuer,
                item.awarded_on,
                item.description,
                now,
              ],
            );
          else
            await tx.query(
              "INSERT INTO awards(award_id,user_id,title,issuer,awarded_on,description) VALUES($1,$2,$3,$4,$5,$6)",
              [
                id,
                userId,
                item.title,
                item.issuer,
                item.awarded_on,
                item.description,
              ],
            );
        }
        await tx.query(
          "UPDATE awards SET archived_at=$2 WHERE user_id=$1 AND archived_at IS NULL AND NOT (award_id=ANY($3::uuid[]))",
          [userId, now, kept],
        );
      }
      if (input.projects) {
        const kept: UUID[] = [];
        for (const item of input.projects) {
          const experienceId = item.id ?? this.ids.uuid();
          kept.push(experienceId);
          if (item.id) {
            await tx.query(
              "UPDATE experiences SET organization=$3,position=$4,start_date=$5,end_date=$6,summary=$7,version=version+1,updated_at=$8 WHERE experience_id=$1 AND user_id=$2 AND experience_type='PROJECT'",
              [
                experienceId,
                userId,
                item.name,
                item.role ?? "项目成员",
                item.start_date,
                item.end_date,
                item.responsibilities,
                now,
              ],
            );
            await tx.query(
              "UPDATE projects SET name=$2,role=$3,start_date=$4,end_date=$5,description=$6,version=version+1,updated_at=$7 WHERE experience_id=$1 AND archived_at IS NULL",
              [
                experienceId,
                item.name,
                item.role,
                item.start_date,
                item.end_date,
                item.description,
                now,
              ],
            );
          } else {
            await tx.query(
              "INSERT INTO experiences(experience_id,user_id,experience_type,organization,position,start_date,end_date,summary) VALUES($1,$2,'PROJECT',$3,$4,$5,$6,$7)",
              [
                experienceId,
                userId,
                item.name,
                item.role ?? "项目成员",
                item.start_date,
                item.end_date,
                item.responsibilities,
              ],
            );
            await tx.query(
              "INSERT INTO projects(project_id,experience_id,name,role,start_date,end_date,description) VALUES($1,$2,$3,$4,$5,$6,$7)",
              [
                this.ids.uuid(),
                experienceId,
                item.name,
                item.role,
                item.start_date,
                item.end_date,
                item.description,
              ],
            );
          }
        }
        await tx.query(
          "UPDATE experiences SET archived_at=$2 WHERE user_id=$1 AND experience_type='PROJECT' AND archived_at IS NULL AND NOT (experience_id=ANY($3::uuid[]))",
          [userId, now, kept],
        );
      }
      const latest = (
        await tx.query<Row>(
          "SELECT COALESCE(MAX(revision_no),0)+1 n FROM career_data_revisions WHERE user_id=$1",
          [userId],
        )
      ).rows[0]!;
      await tx.query(
        `INSERT INTO career_data_revisions(career_data_revision_id,user_id,revision_no,change_summary,changed_entity_type,changed_entity_id,actor_type,created_at) VALUES($1,$2,$3,'更新完整个人档案','PROFILE',$2,'USER',$4)`,
        [revisionId, userId, Number(latest.n), now],
      );
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,'profile.updated','PROFILE',$2,$3,'{}',$4)`,
        [this.ids.uuid(), userId, revisionId, now],
      );
    });
    return this.getProfile(userId);
  }

  async getJob(userId: UUID, jobId: UUID) {
    const result = await this.db.query<Row>(
      `SELECT j.job_id,j.canonical_url,j.source_platform,j.created_at,r.job_revision_id,r.revision_no,r.company,r.position,r.location_text,r.source_url,r.jd_raw,r.language,r.created_at updated_at
      FROM jobs j JOIN LATERAL (SELECT * FROM job_revisions WHERE job_id=j.job_id ORDER BY revision_no DESC LIMIT 1) r ON true WHERE j.job_id=$1 AND j.user_id=$2`,
      [jobId, userId],
    );
    const row = result.rows[0];
    if (!row) throw new ApiNotFoundError("Job not found");
    return row;
  }

  async startAnalysis(userId: UUID, jobId: UUID, raw: unknown) {
    const input = startAnalysisSchema.parse(raw);
    const revision = await this.db.query<
      { job_revision_id: UUID } & QueryResultRow
    >(
      "SELECT r.job_revision_id FROM job_revisions r JOIN jobs j USING(job_id) WHERE j.job_id=$1 AND j.user_id=$2 AND r.revision_no=$3",
      [jobId, userId, input.job_version],
    );
    const jobRevisionId = revision.rows[0]?.job_revision_id;
    if (!jobRevisionId) throw new ApiNotFoundError("Job revision not found");
    return this.enqueueUnique(
      userId,
      "JD_ANALYSIS",
      { job_revision_id: jobRevisionId },
      input.force,
    );
  }

  async startMatch(userId: UUID, jobId: UUID, raw: unknown) {
    const input = startMatchSchema.parse(raw);
    await this.#assertJobOwner(userId, jobId);
    const analysis = await this.#runtimeRepository.get_jd_analysis(
      input.analysis_id,
    );
    if (analysis.job_id !== jobId)
      throw new ApiNotFoundError("Analysis not found for job");
    return this.enqueueUnique(
      userId,
      "EXPERIENCE_MATCH",
      {
        jd_analysis_revision_id: input.analysis_id,
        career_data_revision_id: input.career_data_revision,
        evaluated_resume_revision_id: input.evaluated_resume_revision_id,
      },
      input.force,
    );
  }

  async startTailoring(userId: UUID, resumeId: UUID, raw: unknown) {
    const input = startTailoringSchema.parse(raw);
    const owned = await this.db.query(
      "SELECT 1 FROM resumes WHERE resume_id=$1 AND user_id=$2",
      [resumeId, userId],
    );
    if (!owned.rows[0]) throw new ApiNotFoundError("Resume not found");
    return this.enqueueUnique(
      userId,
      "RESUME_TAILORING",
      {
        job_revision_id: input.job_revision_id,
        jd_analysis_revision_id: input.analysis_id,
        resume_match_revision_id: input.match_id,
        career_data_revision_id: input.career_data_revision,
        base_resume_revision_id: input.base_resume_revision_id,
        preferences: input.preferences,
      },
      input.force,
    );
  }

  async getAsyncJob(userId: UUID, asyncJobId: UUID) {
    const result = await this.db.query<Row>(
      "SELECT async_job_id,job_type,status,progress,stage,result_refs,error_code,error_message_safe,created_at,updated_at FROM async_jobs WHERE async_job_id=$1 AND user_id=$2",
      [asyncJobId, userId],
    );
    const row = result.rows[0];
    if (!row) throw new ApiNotFoundError("Async job not found");
    return row;
  }

  async getLatestAnalysis(userId: UUID, jobId: UUID) {
    await this.#assertJobOwner(userId, jobId);
    const r = await this.db.query<{ id: UUID } & QueryResultRow>(
      "SELECT jd_analysis_revision_id id FROM jd_analysis_revisions WHERE job_id=$1 ORDER BY revision_no DESC LIMIT 1",
      [jobId],
    );
    if (!r.rows[0]) throw new ApiNotFoundError("Analysis not found");
    return this.#runtimeRepository.get_jd_analysis(r.rows[0].id);
  }
  async getLatestMatch(userId: UUID, jobId: UUID) {
    await this.#assertJobOwner(userId, jobId);
    const r = await this.db.query<{ id: UUID } & QueryResultRow>(
      "SELECT resume_match_revision_id id FROM resume_match_revisions WHERE job_id=$1 ORDER BY revision_no DESC LIMIT 1",
      [jobId],
    );
    if (!r.rows[0]) throw new ApiNotFoundError("Match not found");
    return this.#runtimeRepository.get_resume_match(r.rows[0].id);
  }
  async getProposal(userId: UUID, proposalId: UUID) {
    const owned = await this.db.query(
      "SELECT 1 FROM tailoring_proposal_revisions p JOIN tailoring_runs r USING(tailoring_run_id) WHERE p.tailoring_proposal_revision_id=$1 AND r.user_id=$2",
      [proposalId, userId],
    );
    if (!owned.rows[0]) throw new ApiNotFoundError("Proposal not found");
    return this.#runtimeRepository.get_tailoring_proposal(proposalId);
  }

  async getResume(userId: UUID, resumeId: UUID) {
    const result = await this.db.query<Row>(
      "SELECT * FROM resumes WHERE resume_id=$1 AND user_id=$2 AND archived_at IS NULL",
      [resumeId, userId],
    );
    const resume = result.rows[0];
    if (!resume) throw new ApiNotFoundError("Resume not found");
    const revisionId = resume.current_revision_id as UUID | null;
    if (!revisionId) return { ...resume, current_revision: null };
    const revision =
      await this.#runtimeRepository.get_resume_revision(revisionId);
    const details = await this.db.query<Row>(
      `SELECT rb.resume_revision_bullet_id,bv.text,bv.verification_status,
      COALESCE(jsonb_agg(jsonb_build_object('type',bve.evidence_type,'id',bve.evidence_id)) FILTER (WHERE bve.evidence_id IS NOT NULL),'[]'::jsonb) evidence
      FROM resume_revision_bullets rb JOIN bullet_versions bv USING(bullet_version_id)
      LEFT JOIN bullet_version_evidence bve USING(bullet_version_id)
      JOIN resume_revision_items ri USING(resume_item_id) JOIN resume_revision_sections rs USING(resume_section_id)
      WHERE rs.resume_revision_id=$1 GROUP BY rb.resume_revision_bullet_id,bv.text,bv.verification_status`,
      [revisionId],
    );
    const detailById = new Map(
      details.rows.map((row) => [
        row.resume_revision_bullet_id,
        {
          text: row.text,
          verification_status: row.verification_status,
          evidence: row.evidence,
        },
      ]),
    );
    const hydrated = {
      ...revision,
      sections: revision.sections.map((section) => ({
        ...section,
        items: section.items.map((item) => ({
          ...item,
          bullets: item.bullets.map((bullet) => ({
            ...bullet,
            ...detailById.get(bullet.resume_revision_bullet_id),
          })),
        })),
      })),
    };
    const imported =
      (
        await this.db.query<Row>(
          `SELECT resume_import_id,file_name,file_size,extracted_text,parser_version,parse_warnings,created_at FROM resume_imports WHERE resume_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 1`,
          [resumeId, userId],
        )
      ).rows[0] ?? null;
    return { ...resume, current_revision: hydrated, resume_import: imported };
  }

  async getExperienceBank(userId: UUID) {
    const experiences = (
      await this.db.query<Row>(
        `SELECT e.experience_id,e.experience_type,e.organization,e.position,e.location_text,e.start_date,e.end_date,e.is_current,e.summary,e.verification_state,
      COALESCE((SELECT count(*) FROM facts f WHERE f.experience_id=e.experience_id AND f.archived_at IS NULL),0)::int fact_count,
      COALESCE((SELECT count(*) FROM metrics m WHERE m.experience_id=e.experience_id AND m.archived_at IS NULL),0)::int metric_count,
      COALESCE((SELECT count(*) FROM projects p WHERE p.experience_id=e.experience_id AND p.archived_at IS NULL),0)::int project_count
      FROM experiences e WHERE e.user_id=$1 AND e.archived_at IS NULL ORDER BY e.start_date DESC NULLS LAST`,
        [userId],
      )
    ).rows;
    const facts = (
      await this.db.query<Row>(
        `SELECT f.fact_id,f.experience_id,f.fact_type,f.content,f.verification_state FROM facts f JOIN experiences e USING(experience_id) WHERE e.user_id=$1 AND f.archived_at IS NULL ORDER BY f.created_at`,
        [userId],
      )
    ).rows;
    const metrics = (
      await this.db.query<Row>(
        `SELECT m.metric_id,m.experience_id,m.metric_name,m.value_numeric,m.value_text,m.unit,m.context,m.verification_state FROM metrics m JOIN experiences e USING(experience_id) WHERE e.user_id=$1 AND m.archived_at IS NULL ORDER BY m.created_at`,
        [userId],
      )
    ).rows;
    return {
      experiences: experiences.map((experience) => ({
        ...experience,
        facts: facts.filter(
          (x) => x.experience_id === experience.experience_id,
        ),
        metrics: metrics.filter(
          (x) => x.experience_id === experience.experience_id,
        ),
      })),
      summary: {
        total: experiences.length,
        verified: experiences.filter((x) => x.verification_state === "VERIFIED")
          .length,
        facts: facts.length,
        metrics: metrics.length,
      },
    };
  }

  async listResumes(userId: UUID) {
    const resumes = (
      await this.db.query<Row>(
        `SELECT r.resume_id,r.name,r.language,r.target_role,r.template_id,r.status,r.current_revision_id,r.created_at,r.updated_at,rr.revision_no,rr.freshness,
    COALESCE((SELECT count(*) FROM resume_revisions all_rr WHERE all_rr.resume_id=r.resume_id),0)::int revision_count,
    (SELECT rv.status FROM resume_validations rv WHERE rv.resume_revision_id=r.current_revision_id ORDER BY rv.created_at DESC LIMIT 1) validation_status,
    j.latest_company target_company,j.latest_position target_position
    FROM resumes r LEFT JOIN resume_revisions rr ON rr.resume_revision_id=r.current_revision_id
    LEFT JOIN LATERAL(SELECT jr.company latest_company,jr.position latest_position FROM job_revisions jr WHERE jr.job_id=r.target_job_id ORDER BY jr.revision_no DESC LIMIT 1) j ON true
    WHERE r.user_id=$1 AND r.archived_at IS NULL ORDER BY r.updated_at DESC`,
        [userId],
      )
    ).rows;
    return { resumes };
  }

  async deleteResume(userId: UUID, resumeId: UUID) {
    const now = this.clock.now();
    const result = await this.db.query(
      "UPDATE resumes SET archived_at=$3,updated_at=$3 WHERE resume_id=$1 AND user_id=$2 AND archived_at IS NULL",
      [resumeId, userId, now],
    );
    if ((result.rowCount ?? 0) !== 1)
      throw new ApiNotFoundError("Resume not found");
    await this.db.query(
      `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,metadata,created_at) VALUES($1,$2,'USER',$2,'resume.archived','RESUME',$3,'{}',$4)`,
      [this.ids.uuid(), userId, resumeId, now],
    );
    return { resume_id: resumeId, deleted: true };
  }

  async createResume(userId: UUID, raw: unknown) {
    const input = createResumeSchema.parse(raw),
      resumeId = this.ids.uuid(),
      revisionId = this.ids.uuid(),
      now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const career = (
        await tx.query<Row>(
          "SELECT career_data_revision_id FROM career_data_revisions WHERE user_id=$1 ORDER BY revision_no DESC LIMIT 1",
          [userId],
        )
      ).rows[0];
      if (!career) throw new ApiNotFoundError("Career data revision not found");
      await tx.query(
        `INSERT INTO resumes(resume_id,user_id,name,language,target_role,template_id,status,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,'DRAFT',$7,$7)`,
        [
          resumeId,
          userId,
          input.name,
          input.language,
          input.target_role,
          input.template_id,
          now,
        ],
      );
      await tx.query(
        `INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,career_data_revision_id,freshness,actor_type,actor_user_id,change_summary,created_at) VALUES($1,$2,1,$3,'CURRENT','USER',$4,'创建空白简历',$5)`,
        [revisionId, resumeId, career.career_data_revision_id, userId, now],
      );
      await tx.query(
        "UPDATE resumes SET current_revision_id=$1 WHERE resume_id=$2",
        [revisionId, resumeId],
      );
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,'resume.created','RESUME',$3,$4,'{}',$5)`,
        [this.ids.uuid(), userId, resumeId, revisionId, now],
      );
    });
    return this.getResume(userId, resumeId);
  }

  async importResumePdf(userId: UUID, raw: unknown) {
    const input = importResumePdfSchema.parse(raw),
      pdf = Buffer.from(input.content_base64, "base64");
    if (pdf.length === 0 || pdf.length > 10_000_000)
      throw new ApiVersionConflictError();
    const parsed = await extractPdfText(pdf),
      lines = resumeLines(parsed.text),
      resumeId = this.ids.uuid(),
      revisionId = this.ids.uuid(),
      importId = this.ids.uuid(),
      sectionId = this.ids.uuid(),
      now = this.clock.now();
    const name =
      input.file_name.replace(/\.pdf$/i, "").trim() || "PDF 导入简历";
    const blocks = groupImportedResumeLines(lines);
    if (!blocks.length) throw new Error("PDF_TEXT_NOT_EXTRACTABLE");
    await this.db.transaction(async (tx) => {
      const career = (
        await tx.query<Row>(
          "SELECT career_data_revision_id FROM career_data_revisions WHERE user_id=$1 ORDER BY revision_no DESC LIMIT 1",
          [userId],
        )
      ).rows[0];
      if (!career) throw new ApiNotFoundError("Career data revision not found");
      await tx.query(
        `INSERT INTO resumes(resume_id,user_id,name,language,template_id,status,created_at,updated_at) VALUES($1,$2,$3,'zh-CN','clear-professional','DRAFT',$4,$4)`,
        [resumeId, userId, name, now],
      );
      await tx.query(
        `INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,career_data_revision_id,freshness,actor_type,actor_user_id,change_summary,created_at) VALUES($1,$2,1,$3,'CURRENT','SYSTEM',$4,'从原始 PDF 解析生成',$5)`,
        [revisionId, resumeId, career.career_data_revision_id, userId, now],
      );
      await tx.query(
        "UPDATE resumes SET current_revision_id=$1 WHERE resume_id=$2",
        [revisionId, resumeId],
      );
      await tx.query(
        `INSERT INTO resume_imports(resume_import_id,user_id,resume_id,resume_revision_id,file_name,mime_type,file_size,content_hash,original_pdf,extracted_text,parser_version,parse_warnings,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pdfjs-v2',$11,$12)`,
        [
          importId,
          userId,
          resumeId,
          revisionId,
          input.file_name,
          input.mime_type,
          pdf.length,
          createHash("sha256").update(pdf).digest("hex"),
          pdf,
          parsed.text,
          parsed.warnings,
          now,
        ],
      );
      await tx.query(
        `INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order) VALUES($1,$2,'EXPERIENCE','PDF 解析内容',0)`,
        [sectionId, revisionId],
      );
      for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
        const block = blocks[blockIndex]!,
          experienceId = this.ids.uuid(),
          itemId = this.ids.uuid();
        await tx.query(
          `INSERT INTO experiences(experience_id,user_id,experience_type,organization,position,summary,source_type,verification_state,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,'RESUME_IMPORT','UNVERIFIED',$7,$7)`,
          [
            experienceId,
            userId,
            block.section_title === "实习经历"
              ? "INTERNSHIP"
              : block.section_title === "项目经验"
                ? "PROJECT"
                : "WORK",
            block.company,
            block.role,
            block.bullets.join("\n"),
            now,
          ],
        );
        await tx.query(
          `INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,source_id,display_order,display_fields) VALUES($1,$2,'EXPERIENCE',$3,$4,$5::jsonb)`,
          [
            itemId,
            sectionId,
            experienceId,
            blockIndex,
            JSON.stringify({
              company: block.company,
              role: block.role,
              date: block.date_text,
              section_title: block.section_title,
              original_heading: block.title,
              import_file_name: input.file_name,
            }),
          ],
        );
        const blockBullets = block.bullets.length
          ? block.bullets
          : ["请根据原始 PDF 补充该段经历描述"];
        for (let index = 0; index < blockBullets.length; index++) {
          const bulletId = this.ids.uuid(),
            versionId = this.ids.uuid(),
            factId = this.ids.uuid();
          await tx.query(
            "INSERT INTO facts(fact_id,experience_id,fact_type,content,source_type,verification_state,created_at) VALUES($1,$2,'RESPONSIBILITY',$3,'RESUME_IMPORT','UNVERIFIED',$4)",
            [factId, experienceId, blockBullets[index], now],
          );
          await tx.query(
            "INSERT INTO bullets(bullet_id,experience_id,semantic_label,created_at) VALUES($1,$2,'PDF 导入要点',$3)",
            [bulletId, experienceId, now],
          );
          await tx.query(
            `INSERT INTO bullet_versions(bullet_version_id,bullet_id,revision_no,text,language,created_by,created_by_user_id,verification_status,created_at) VALUES($1,$2,1,$3,'zh-CN','SYSTEM',$4,'PENDING',$5)`,
            [versionId, bulletId, blockBullets[index], userId, now],
          );
          await tx.query(
            "INSERT INTO bullet_version_evidence(bullet_version_id,evidence_type,evidence_id,evidence_revision_or_hash) VALUES($1,'FACT',$2,$3)",
            [
              versionId,
              factId,
              createHash("sha256").update(blockBullets[index]!).digest("hex"),
            ],
          );
          await tx.query(
            "INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order) VALUES($1,$2,$3,$4,$5)",
            [this.ids.uuid(), itemId, bulletId, versionId, index],
          );
        }
      }
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,'resume.imported','RESUME',$3,$4,$5::jsonb,$6)`,
        [
          this.ids.uuid(),
          userId,
          resumeId,
          revisionId,
          JSON.stringify({
            resume_import_id: importId,
            file_name: input.file_name,
            warnings: parsed.warnings,
          }),
          now,
        ],
      );
    });
    return {
      ...(await this.getResume(userId, resumeId)),
      resume_import_id: importId,
      parse_warnings: parsed.warnings,
      extracted_line_count: lines.length,
    };
  }

  async addResumeModule(userId: UUID, resumeId: UUID, raw: unknown) {
    const input = addResumeModuleSchema.parse(raw);
    return this.#reviseResumeModules(
      userId,
      resumeId,
      input.expected_resume_revision_id,
      { kind: "ADD", input },
    );
  }
  async updateResumeModule(
    userId: UUID,
    resumeId: UUID,
    itemId: UUID,
    raw: unknown,
  ) {
    const input = updateResumeModuleSchema.parse(raw);
    return this.#reviseResumeModules(
      userId,
      resumeId,
      input.expected_resume_revision_id,
      { kind: "UPDATE", itemId, input },
    );
  }
  async deleteResumeModule(
    userId: UUID,
    resumeId: UUID,
    itemId: UUID,
    raw: unknown,
  ) {
    const input = deleteResumeModuleSchema.parse(raw);
    return this.#reviseResumeModules(
      userId,
      resumeId,
      input.expected_resume_revision_id,
      { kind: "DELETE", itemId },
    );
  }

  async confirmResumeImport(userId: UUID, resumeId: UUID, raw: unknown) {
    const input = confirmResumeImportSchema.parse(raw),
      base = await this.#runtimeRepository.get_resume_revision(
        input.expected_resume_revision_id,
      ),
      owned = (
        await this.db.query<Row>(
          "SELECT current_revision_id FROM resumes WHERE resume_id=$1 AND user_id=$2 AND archived_at IS NULL",
          [resumeId, userId],
        )
      ).rows[0];
    if (!owned || base.resume_id !== resumeId)
      throw new ApiNotFoundError("Resume not found");
    if (owned.current_revision_id !== input.expected_resume_revision_id)
      throw new ApiVersionConflictError();
    const newRevisionId = this.ids.uuid(),
      now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const next = Number(
        (
          await tx.query<Row>(
            "SELECT COALESCE(MAX(revision_no),0)+1 n FROM resume_revisions WHERE resume_id=$1",
            [resumeId],
          )
        ).rows[0]!.n,
      );
      await tx.query(
        "UPDATE resume_revisions SET freshness='OUTDATED' WHERE resume_revision_id=$1",
        [base.resume_revision_id],
      );
      await tx.query(
        `INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,parent_revision_id,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id,freshness,actor_type,actor_user_id,change_summary,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'CURRENT','USER',$9,'确认 PDF 导入内容',$10)`,
        [
          newRevisionId,
          resumeId,
          next,
          base.resume_revision_id,
          base.job_revision_id,
          base.jd_analysis_revision_id,
          base.resume_match_revision_id,
          base.career_data_revision_id,
          userId,
          now,
        ],
      );
      for (const section of base.sections) {
        const sectionId = this.ids.uuid();
        await tx.query(
          `INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order,visible,style_overrides) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
          [
            sectionId,
            newRevisionId,
            section.section_type,
            section.title,
            section.display_order,
            section.visible,
            JSON.stringify(section.style_overrides),
          ],
        );
        for (const item of section.items) {
          const itemId = this.ids.uuid();
          await tx.query(
            `INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,source_id,display_order,visible,display_fields) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
            [
              itemId,
              sectionId,
              item.source_type,
              item.source_id,
              item.display_order,
              item.visible,
              JSON.stringify(item.display_fields),
            ],
          );
          for (const bullet of item.bullets) {
            const old = (
              await tx.query<Row>(
                "SELECT * FROM bullet_versions WHERE bullet_version_id=$1",
                [bullet.bullet_version_id],
              )
            ).rows[0];
            if (!old) continue;
            let versionId = bullet.bullet_version_id;
            if (old.verification_status !== "PASSED") {
              versionId = this.ids.uuid();
              const versionNo = Number(
                (
                  await tx.query<Row>(
                    "SELECT COALESCE(MAX(revision_no),0)+1 n FROM bullet_versions WHERE bullet_id=$1",
                    [bullet.bullet_id],
                  )
                ).rows[0]!.n,
              );
              await tx.query(
                `INSERT INTO bullet_versions(bullet_version_id,bullet_id,revision_no,parent_bullet_version_id,text,language,target_role,target_function,target_job_revision_id,created_by,created_by_user_id,verification_status,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'USER',$10,'PASSED',$11)`,
                [
                  versionId,
                  bullet.bullet_id,
                  versionNo,
                  bullet.bullet_version_id,
                  old.text,
                  old.language,
                  old.target_role,
                  old.target_function,
                  old.target_job_revision_id,
                  userId,
                  now,
                ],
              );
              await tx.query(
                `INSERT INTO bullet_version_evidence(bullet_version_id,evidence_type,evidence_id,evidence_revision_or_hash,claim_span_start,claim_span_end) SELECT $1,evidence_type,evidence_id,evidence_revision_or_hash,claim_span_start,claim_span_end FROM bullet_version_evidence WHERE bullet_version_id=$2`,
                [versionId, bullet.bullet_version_id],
              );
            }
            await tx.query(
              `INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order,visible) VALUES($1,$2,$3,$4,$5,$6)`,
              [
                this.ids.uuid(),
                itemId,
                bullet.bullet_id,
                versionId,
                bullet.display_order,
                bullet.visible,
              ],
            );
          }
        }
      }
      await tx.query(
        `UPDATE experiences SET verification_state='VERIFIED',version=version+1,updated_at=$2 WHERE user_id=$1 AND source_type='RESUME_IMPORT' AND archived_at IS NULL`,
        [userId, now],
      );
      await tx.query(
        `UPDATE facts SET verification_state='VERIFIED',verified_by_user_id=$2,verified_at=$3 FROM experiences e WHERE facts.experience_id=e.experience_id AND e.user_id=$1 AND facts.source_type='RESUME_IMPORT'`,
        [userId, userId, now],
      );
      await tx.query(
        "UPDATE resumes SET current_revision_id=$1,status='DRAFT',updated_at=$2 WHERE resume_id=$3",
        [newRevisionId, now, resumeId],
      );
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,'resume.import.confirmed','RESUME',$3,$4,'{}',$5)`,
        [this.ids.uuid(), userId, resumeId, newRevisionId, now],
      );
    });
    return this.getResume(userId, resumeId);
  }

  async #reviseResumeModules(
    userId: UUID,
    resumeId: UUID,
    expected: UUID,
    action: any,
  ) {
    const base = await this.#runtimeRepository.get_resume_revision(expected);
    if (base.resume_id !== resumeId)
      throw new ApiNotFoundError("Resume revision not found");
    const owned = (
      await this.db.query<Row>(
        "SELECT current_revision_id FROM resumes WHERE resume_id=$1 AND user_id=$2 AND archived_at IS NULL",
        [resumeId, userId],
      )
    ).rows[0];
    if (!owned) throw new ApiNotFoundError("Resume not found");
    if (owned.current_revision_id !== expected)
      throw new ApiVersionConflictError();
    const known = new Set(
      base.sections.flatMap((section) =>
        section.items.map((item) => item.resume_item_id),
      ),
    );
    if (action.kind !== "ADD" && !known.has(action.itemId))
      throw new ApiNotFoundError("Resume module not found");
    const newRevisionId = this.ids.uuid(),
      now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const next = Number(
        (
          await tx.query<Row>(
            "SELECT COALESCE(MAX(revision_no),0)+1 n FROM resume_revisions WHERE resume_id=$1",
            [resumeId],
          )
        ).rows[0]!.n,
      );
      await tx.query(
        "UPDATE resume_revisions SET freshness='OUTDATED' WHERE resume_revision_id=$1",
        [expected],
      );
      await tx.query(
        `INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,parent_revision_id,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id,freshness,actor_type,actor_user_id,change_summary,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'CURRENT','USER',$9,$10,$11)`,
        [
          newRevisionId,
          resumeId,
          next,
          expected,
          base.job_revision_id,
          base.jd_analysis_revision_id,
          base.resume_match_revision_id,
          base.career_data_revision_id,
          userId,
          action.kind === "ADD"
            ? "新增简历模块"
            : action.kind === "UPDATE"
              ? "修改简历模块"
              : "删除简历模块",
          now,
        ],
      );
      let targetSectionId: UUID | null = null;
      for (const section of base.sections) {
        const sectionId = this.ids.uuid();
        if (section.section_type === "EXPERIENCE" && !targetSectionId)
          targetSectionId = sectionId;
        await tx.query(
          `INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order,visible,style_overrides) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
          [
            sectionId,
            newRevisionId,
            section.section_type,
            section.title,
            section.display_order,
            section.visible,
            JSON.stringify(section.style_overrides),
          ],
        );
        for (const item of section.items) {
          if (action.kind === "DELETE" && item.resume_item_id === action.itemId)
            continue;
          const newItemId = this.ids.uuid(),
            fields =
              action.kind === "UPDATE" && item.resume_item_id === action.itemId
                ? {
                    ...item.display_fields,
                    company: action.input.company,
                    role: action.input.role,
                    date: action.input.date,
                    section_title: action.input.section_title,
                  }
                : item.display_fields;
          await tx.query(
            `INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,source_id,display_order,visible,display_fields) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
            [
              newItemId,
              sectionId,
              item.source_type,
              item.source_id,
              item.display_order,
              item.visible,
              JSON.stringify(fields),
            ],
          );
          for (const bullet of item.bullets)
            await tx.query(
              `INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order,visible) VALUES($1,$2,$3,$4,$5,$6)`,
              [
                this.ids.uuid(),
                newItemId,
                bullet.bullet_id,
                bullet.bullet_version_id,
                bullet.display_order,
                bullet.visible,
              ],
            );
        }
      }
      if (action.kind === "ADD") {
        if (!targetSectionId) {
          targetSectionId = this.ids.uuid();
          await tx.query(
            `INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order) VALUES($1,$2,'EXPERIENCE',$3,$4)`,
            [
              targetSectionId,
              newRevisionId,
              action.input.section_title,
              base.sections.length,
            ],
          );
        }
        const experienceId = this.ids.uuid(),
          itemId = this.ids.uuid(),
          factId = this.ids.uuid(),
          bulletId = this.ids.uuid(),
          versionId = this.ids.uuid();
        await tx.query(
          `INSERT INTO experiences(experience_id,user_id,experience_type,organization,position,summary,source_type,verification_state,created_at,updated_at) VALUES($1,$2,'WORK',$3,$4,$5,'USER','UNVERIFIED',$6,$6)`,
          [
            experienceId,
            userId,
            action.input.company,
            action.input.role,
            action.input.bullet_text,
            now,
          ],
        );
        await tx.query(
          `INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,source_id,display_order,display_fields) VALUES($1,$2,'EXPERIENCE',$3,$4,$5::jsonb)`,
          [
            itemId,
            targetSectionId,
            experienceId,
            known.size,
            JSON.stringify({
              company: action.input.company,
              role: action.input.role,
              date: action.input.date,
              section_title: action.input.section_title,
            }),
          ],
        );
        await tx.query(
          "INSERT INTO facts(fact_id,experience_id,fact_type,content,source_type,verification_state,created_at) VALUES($1,$2,'RESPONSIBILITY',$3,'USER','UNVERIFIED',$4)",
          [factId, experienceId, action.input.bullet_text, now],
        );
        await tx.query(
          "INSERT INTO bullets(bullet_id,experience_id,semantic_label,created_at) VALUES($1,$2,'用户新增要点',$3)",
          [bulletId, experienceId, now],
        );
        await tx.query(
          `INSERT INTO bullet_versions(bullet_version_id,bullet_id,revision_no,text,language,created_by,created_by_user_id,verification_status,created_at) VALUES($1,$2,1,$3,'zh-CN','USER',$4,'PENDING',$5)`,
          [versionId, bulletId, action.input.bullet_text, userId, now],
        );
        await tx.query(
          "INSERT INTO bullet_version_evidence(bullet_version_id,evidence_type,evidence_id,evidence_revision_or_hash) VALUES($1,'FACT',$2,$3)",
          [
            versionId,
            factId,
            createHash("sha256").update(action.input.bullet_text).digest("hex"),
          ],
        );
        await tx.query(
          "INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order) VALUES($1,$2,$3,$4,0)",
          [this.ids.uuid(), itemId, bulletId, versionId],
        );
      }
      await tx.query(
        "UPDATE resumes SET current_revision_id=$1,status='DRAFT',updated_at=$2 WHERE resume_id=$3",
        [newRevisionId, now, resumeId],
      );
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,$3,'RESUME',$4,$5,$6::jsonb,$7)`,
        [
          this.ids.uuid(),
          userId,
          `resume.module.${action.kind.toLowerCase()}`,
          resumeId,
          newRevisionId,
          JSON.stringify({ item_id: action.itemId ?? null }),
          now,
        ],
      );
    });
    return this.getResume(userId, resumeId);
  }

  async reorderResumeItems(userId: UUID, resumeId: UUID, raw: unknown) {
    const input = reorderResumeItemsSchema.parse(raw),
      base = await this.#runtimeRepository.get_resume_revision(
        input.expected_resume_revision_id,
      );
    if (base.resume_id !== resumeId)
      throw new ApiNotFoundError("Resume revision not found");
    const owned = await this.db.query<Row>(
      "SELECT current_revision_id FROM resumes WHERE resume_id=$1 AND user_id=$2 AND archived_at IS NULL",
      [resumeId, userId],
    );
    if (
      owned.rows[0]?.current_revision_id !== input.expected_resume_revision_id
    )
      throw new ApiVersionConflictError();
    const allItems = base.sections.flatMap((section) => section.items),
      known = new Set(allItems.map((item) => item.resume_item_id));
    if (
      input.item_ids.length !== known.size ||
      input.item_ids.some((id) => !known.has(id))
    )
      throw new ApiVersionConflictError();
    const rank = new Map(input.item_ids.map((id, index) => [id, index])),
      newRevisionId = this.ids.uuid(),
      now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const next = Number(
        (
          await tx.query<Row>(
            "SELECT COALESCE(MAX(revision_no),0)+1 n FROM resume_revisions WHERE resume_id=$1",
            [resumeId],
          )
        ).rows[0]!.n,
      );
      await tx.query(
        "UPDATE resume_revisions SET freshness='OUTDATED' WHERE resume_revision_id=$1",
        [base.resume_revision_id],
      );
      await tx.query(
        `INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,parent_revision_id,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id,freshness,actor_type,actor_user_id,change_summary,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'CURRENT','USER',$9,'调整经历优先级',$10)`,
        [
          newRevisionId,
          resumeId,
          next,
          base.resume_revision_id,
          base.job_revision_id,
          base.jd_analysis_revision_id,
          base.resume_match_revision_id,
          base.career_data_revision_id,
          userId,
          now,
        ],
      );
      for (const section of base.sections) {
        const sectionId = this.ids.uuid();
        await tx.query(
          `INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order,visible,style_overrides) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
          [
            sectionId,
            newRevisionId,
            section.section_type,
            section.title,
            section.display_order,
            section.visible,
            JSON.stringify(section.style_overrides),
          ],
        );
        const ordered = [...section.items].sort(
          (a, b) =>
            (rank.get(a.resume_item_id) ?? 0) -
            (rank.get(b.resume_item_id) ?? 0),
        );
        for (let index = 0; index < ordered.length; index++) {
          const item = ordered[index]!,
            itemId = this.ids.uuid();
          await tx.query(
            `INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,source_id,display_order,visible,display_fields) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
            [
              itemId,
              sectionId,
              item.source_type,
              item.source_id,
              index,
              item.visible,
              JSON.stringify(item.display_fields),
            ],
          );
          for (const bullet of item.bullets)
            await tx.query(
              `INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order,visible) VALUES($1,$2,$3,$4,$5,$6)`,
              [
                this.ids.uuid(),
                itemId,
                bullet.bullet_id,
                bullet.bullet_version_id,
                bullet.display_order,
                bullet.visible,
              ],
            );
        }
      }
      await tx.query(
        "UPDATE resumes SET current_revision_id=$1,status='DRAFT',updated_at=$2 WHERE resume_id=$3",
        [newRevisionId, now, resumeId],
      );
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,'resume.reordered','RESUME',$3,$4,'{}',$5)`,
        [this.ids.uuid(), userId, resumeId, newRevisionId, now],
      );
    });
    return this.getResume(userId, resumeId);
  }

  async getApplicationReadyProfile(userId: UUID, resumeId?: UUID) {
    const profileData = await this.getProfile(userId),
      library = await this.listResumes(userId);
    const selectedId =
      resumeId ?? (library.resumes[0]?.resume_id as UUID | undefined);
    const resume = selectedId ? await this.getResume(userId, selectedId) : null;
    const profile = profileData.profile as Row,
      preferences = profileData.preferences as Row | null;
    const careerId = profileData.career_data_revision?.career_data_revision_id;
    const resumeRevision = resume?.current_revision as any;
    const synchronized =
      !resumeRevision || resumeRevision.career_data_revision_id === careerId;
    const fullName = `${profile.last_name ?? ""}${profile.first_name ?? ""}`;
    const salary = (value: unknown) =>
      value === null || value === undefined ? null : String(value);
    const fields = [
      {
        semantic_type: "full_name",
        label: "姓名",
        value: fullName,
        source: "PROFILE",
        sensitive: false,
      },
      {
        semantic_type: "phone",
        label: "手机号码",
        value: profile.phone,
        source: "PROFILE",
        sensitive: true,
      },
      {
        semantic_type: "email",
        label: "邮箱",
        value: profile.email,
        source: "PROFILE",
        sensitive: true,
      },
      {
        semantic_type: "gender",
        label: "性别",
        value: profile.gender,
        source: "PROFILE",
        sensitive: true,
      },
      {
        semantic_type: "date_of_birth",
        label: "出生日期",
        value: profile.date_of_birth,
        source: "PROFILE",
        sensitive: true,
      },
      {
        semantic_type: "location",
        label: "所在地",
        value: profile.location_text,
        source: "PROFILE",
        sensitive: false,
      },
      {
        semantic_type: "highest_degree",
        label: "最高学历",
        value: profile.highest_degree,
        source: "PROFILE",
        sensitive: false,
      },
      {
        semantic_type: "current_company",
        label: "最近公司",
        value: profile.current_company,
        source: "PROFILE",
        sensitive: false,
      },
      {
        semantic_type: "current_salary",
        label: "当前薪资",
        value: salary(preferences?.current_salary_amount),
        source: "JOB_PREFERENCE",
        sensitive: true,
      },
      {
        semantic_type: "expected_salary",
        label: "期望薪资",
        value: salary(preferences?.expected_salary_amount),
        source: "JOB_PREFERENCE",
        sensitive: true,
      },
      {
        semantic_type: "expected_locations",
        label: "期望城市",
        value: Array.isArray(preferences?.expected_locations)
          ? preferences?.expected_locations.join("，")
          : preferences?.expected_locations,
        source: "JOB_PREFERENCE",
        sensitive: false,
      },
      {
        semantic_type: "self_description",
        label: "自我描述",
        value: profile.self_description,
        source: "PROFILE",
        sensitive: false,
      },
    ];
    return {
      profile: {
        full_name: fullName,
        phone: profile.phone,
        email: profile.email,
        gender: profile.gender,
        date_of_birth: profile.date_of_birth,
        location_text: profile.location_text,
        work_status: profile.work_status,
        highest_degree: profile.highest_degree,
        current_company: profile.current_company,
        self_description: profile.self_description,
      },
      preferences,
      education: profileData.education,
      work_experiences: profileData.work_experiences,
      internships: profileData.internships,
      projects: profileData.projects,
      languages: profileData.languages,
      awards: profileData.awards,
      resume,
      resumes: library.resumes,
      career_data_revision: profileData.career_data_revision,
      sync: {
        synchronized,
        career_data_revision_id: careerId,
        resume_career_data_revision_id:
          resumeRevision?.career_data_revision_id ?? null,
        resume_freshness: resumeRevision?.freshness ?? null,
      },
      autofill_fields: fields,
      missing_fields: fields
        .filter((field) => field.value === null || field.value === "")
        .map((field) => field.semantic_type),
    };
  }

  async listResumeRevisions(userId: UUID, resumeId: UUID) {
    const owned = await this.db.query(
      "SELECT 1 FROM resumes WHERE resume_id=$1 AND user_id=$2 AND archived_at IS NULL",
      [resumeId, userId],
    );
    if (!owned.rows[0]) throw new ApiNotFoundError("Resume not found");
    const result = await this.db.query<Row>(
      `SELECT rr.resume_revision_id,rr.revision_no,rr.parent_revision_id,rr.source_proposal_revision_id,rr.freshness,rr.actor_type,rr.change_summary,rr.created_at,
      (r.current_revision_id=rr.resume_revision_id) is_current,
      COALESCE((SELECT count(*) FROM resume_validations rv WHERE rv.resume_revision_id=rr.resume_revision_id),0)::int validation_count
      FROM resume_revisions rr JOIN resumes r USING(resume_id) WHERE rr.resume_id=$1 ORDER BY rr.revision_no DESC`,
      [resumeId],
    );
    return { resume_id: resumeId, revisions: result.rows };
  }

  async startResumeExport(userId: UUID, resumeId: UUID, raw: unknown) {
    const input = startResumeExportSchema.parse(raw);
    const validation = await this.db.query<Row>(
      `SELECT rv.* FROM resume_validations rv JOIN resume_revisions rr USING(resume_revision_id) JOIN resumes r USING(resume_id) WHERE rv.resume_validation_id=$1 AND rv.resume_revision_id=$2 AND rr.resume_id=$3 AND r.user_id=$4`,
      [input.resume_validation_id, input.resume_revision_id, resumeId, userId],
    );
    const row = validation.rows[0];
    if (!row) throw new ApiNotFoundError("Resume validation not found");
    if (row.status !== "PASSED" && row.status !== "PASSED_WITH_WARNINGS")
      throw new ApiVersionConflictError();
    if (Number(row.unsupported_claim_count) > 0)
      throw new ApiVersionConflictError();
    const exportId = this.ids.uuid();
    const jobId = await this.db.transaction(async (tx) => {
      const id = await enqueueAsyncJob(tx, this.ids, this.clock, {
        user_id: userId,
        command: {
          job_type: "RESUME_EXPORT",
          input_refs: {
            resume_revision_id: input.resume_revision_id,
            resume_validation_id: input.resume_validation_id,
            format: "PDF",
          },
        },
      });
      await tx.query(
        `INSERT INTO resume_exports(resume_export_id,resume_revision_id,resume_validation_id,format,async_job_id,created_by_user_id) VALUES($1,$2,$3,'PDF',$4,$5)`,
        [
          exportId,
          input.resume_revision_id,
          input.resume_validation_id,
          id,
          userId,
        ],
      );
      return id;
    });
    return this.getAsyncJob(userId, jobId);
  }

  async getResumeExport(userId: UUID, exportId: UUID) {
    const result = await this.db.query<Row>(
      `SELECT re.resume_export_id,re.resume_revision_id,re.format,re.storage_key,re.content_hash,re.created_at,aj.status,aj.error_code FROM resume_exports re JOIN async_jobs aj USING(async_job_id) WHERE re.resume_export_id=$1 AND aj.user_id=$2`,
      [exportId, userId],
    );
    const row = result.rows[0];
    if (!row) throw new ApiNotFoundError("Resume export not found");
    return {
      ...row,
      download_url: row.status === "SUCCEEDED" ? row.storage_key : null,
      storage_key: undefined,
    };
  }

  async applyProposal(userId: UUID, proposalId: UUID, raw: unknown) {
    const input = applyProposalSchema.parse(raw);
    const owned = await this.db.query(
      "SELECT 1 FROM tailoring_proposal_revisions p JOIN tailoring_runs r USING(tailoring_run_id) WHERE p.tailoring_proposal_revision_id=$1 AND r.user_id=$2",
      [proposalId, userId],
    );
    if (!owned.rows[0]) throw new ApiNotFoundError("Proposal not found");
    return applyProposalReview(this.#runtimeRepository, this.ids, this.clock, {
      tailoring_proposal_revision_id: proposalId,
      expected_base_resume_revision_id: input.expected_base_resume_revision_id,
      actor_user_id: userId,
      decisions: input.decisions as never,
    });
  }

  async validateResume(userId: UUID, resumeId: UUID, raw: unknown) {
    const input = validateResumeSchema.parse(raw);
    const owned = await this.db.query(
      "SELECT 1 FROM resume_revisions rr JOIN resumes r USING(resume_id) WHERE rr.resume_revision_id=$1 AND rr.resume_id=$2 AND r.user_id=$3",
      [input.resume_revision_id, resumeId, userId],
    );
    if (!owned.rows[0]) throw new ApiNotFoundError("Resume revision not found");
    const counts = await this.db.query<Row>(
      `SELECT
      count(*) FILTER (WHERE bv.verification_status='FAILED')::int unsupported_claim_count,
      count(*) FILTER (WHERE bv.verification_status='PENDING')::int needs_review_count
      FROM resume_revision_bullets rb JOIN resume_revision_items ri USING(resume_item_id)
      JOIN resume_revision_sections rs USING(resume_section_id) JOIN bullet_versions bv USING(bullet_version_id)
      WHERE rs.resume_revision_id=$1 AND rb.visible AND ri.visible AND rs.visible`,
      [input.resume_revision_id],
    );
    const row = counts.rows[0] ?? {};
    const unsupported = Number(row.unsupported_claim_count ?? 0);
    const needsReview = Number(row.needs_review_count ?? 0);
    const status =
      unsupported > 0 ? "FAILED" : needsReview > 0 ? "PENDING" : "PASSED";
    const validationId = this.ids.uuid();
    const issues = unsupported
      ? [
          {
            code: "UNSUPPORTED_CLAIM",
            severity: "BLOCKING",
            message: "简历中存在未经证据支持的声明",
          },
        ]
      : [];
    await this.db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO resume_validations(resume_validation_id,resume_revision_id,status,unsupported_claim_count,needs_review_count,estimated_pages,has_overflow,validator_version,created_at)
        VALUES($1,$2,$3,$4,$5,2,false,'evidence-v1',$6)`,
        [
          validationId,
          input.resume_revision_id,
          status,
          unsupported,
          needsReview,
          this.clock.now(),
        ],
      );
      for (const issue of issues)
        await tx.query(
          `INSERT INTO resume_validation_issues(validation_issue_id,resume_validation_id,code,severity,message,target_type)
        VALUES($1,$2,$3,$4,$5,'RESUME_REVISION')`,
          [
            this.ids.uuid(),
            validationId,
            issue.code,
            issue.severity,
            issue.message,
          ],
        );
      await tx.query(
        `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at)
        VALUES($1,$2,'USER',$2,'resume.validated','RESUME',$3,$4,$5::jsonb,$6)`,
        [
          this.ids.uuid(),
          userId,
          resumeId,
          input.resume_revision_id,
          JSON.stringify({
            validation_id: validationId,
            status,
            checks: input.checks,
          }),
          this.clock.now(),
        ],
      );
    });
    return {
      resume_validation_id: validationId,
      resume_revision_id: input.resume_revision_id,
      status,
      unsupported_claim_count: unsupported,
      needs_review_count: needsReview,
      estimated_pages: 2,
      has_overflow: false,
      checks: input.checks,
      issues,
    };
  }

  async editResumeBullet(
    userId: UUID,
    resumeId: UUID,
    bulletId: UUID,
    raw: unknown,
  ) {
    const input = editResumeBulletSchema.parse(raw);
    const base = await this.#runtimeRepository.get_resume_revision(
      input.expected_resume_revision_id,
    );
    if (base.resume_id !== resumeId)
      throw new ApiNotFoundError("Resume revision not found");
    const owned = await this.db.query<Row>(
      "SELECT current_revision_id FROM resumes WHERE resume_id=$1 AND user_id=$2 AND archived_at IS NULL",
      [resumeId, userId],
    );
    if (!owned.rows[0]) throw new ApiNotFoundError("Resume not found");
    if (owned.rows[0].current_revision_id !== input.expected_resume_revision_id)
      throw new ApiVersionConflictError();
    const target = await this.db.query<Row>(
      `SELECT rb.bullet_version_id,bv.language,bv.target_role,bv.target_function,bv.target_job_revision_id
      FROM resume_revision_bullets rb JOIN resume_revision_items ri USING(resume_item_id) JOIN resume_revision_sections rs USING(resume_section_id)
      JOIN bullet_versions bv USING(bullet_version_id) WHERE rs.resume_revision_id=$1 AND rb.bullet_id=$2`,
      [input.expected_resume_revision_id, bulletId],
    );
    const source = target.rows[0];
    if (!source) throw new ApiNotFoundError("Resume bullet not found");
    const newVersionId = this.ids.uuid();
    const newRevisionId = this.ids.uuid();
    await this.db.transaction(async (tx) => {
      const versionNo = Number(
        (
          await tx.query<Row>(
            "SELECT COALESCE(MAX(revision_no),0)+1 n FROM bullet_versions WHERE bullet_id=$1",
            [bulletId],
          )
        ).rows[0]!.n,
      );
      await tx.query(
        `INSERT INTO bullet_versions(bullet_version_id,bullet_id,revision_no,parent_bullet_version_id,text,language,target_role,target_function,target_job_revision_id,created_by,created_by_user_id,verification_status,created_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'USER',$10,'PENDING',$11)`,
        [
          newVersionId,
          bulletId,
          versionNo,
          source.bullet_version_id,
          input.text,
          input.language ?? source.language,
          source.target_role,
          source.target_function,
          source.target_job_revision_id,
          userId,
          this.clock.now(),
        ],
      );
      await tx.query(
        `INSERT INTO bullet_version_evidence(bullet_version_id,evidence_type,evidence_id,evidence_revision_or_hash,claim_span_start,claim_span_end)
        SELECT $1,evidence_type,evidence_id,evidence_revision_or_hash,claim_span_start,claim_span_end FROM bullet_version_evidence WHERE bullet_version_id=$2`,
        [newVersionId, source.bullet_version_id],
      );
      const nextRevision = Number(
        (
          await tx.query<Row>(
            "SELECT COALESCE(MAX(revision_no),0)+1 n FROM resume_revisions WHERE resume_id=$1",
            [resumeId],
          )
        ).rows[0]!.n,
      );
      await tx.query(
        "UPDATE resume_revisions SET freshness='OUTDATED' WHERE resume_revision_id=$1",
        [base.resume_revision_id],
      );
      await tx.query(
        `INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,parent_revision_id,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id,freshness,actor_type,actor_user_id,change_summary,created_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,'CURRENT','USER',$9,'Edited Bullet Version',$10)`,
        [
          newRevisionId,
          resumeId,
          nextRevision,
          base.resume_revision_id,
          base.job_revision_id,
          base.jd_analysis_revision_id,
          base.resume_match_revision_id,
          base.career_data_revision_id,
          userId,
          this.clock.now(),
        ],
      );
      for (const section of base.sections) {
        const sectionId = this.ids.uuid();
        await tx.query(
          `INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order,visible,style_overrides) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
          [
            sectionId,
            newRevisionId,
            section.section_type,
            section.title,
            section.display_order,
            section.visible,
            JSON.stringify(section.style_overrides),
          ],
        );
        for (const item of section.items) {
          const itemId = this.ids.uuid();
          await tx.query(
            `INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,source_id,display_order,visible,display_fields) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,
            [
              itemId,
              sectionId,
              item.source_type,
              item.source_id,
              item.display_order,
              item.visible,
              JSON.stringify(item.display_fields),
            ],
          );
          for (const bullet of item.bullets)
            await tx.query(
              `INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order,visible) VALUES($1,$2,$3,$4,$5,$6)`,
              [
                this.ids.uuid(),
                itemId,
                bullet.bullet_id,
                bullet.bullet_id === bulletId
                  ? newVersionId
                  : bullet.bullet_version_id,
                bullet.display_order,
                bullet.visible,
              ],
            );
        }
      }
      await tx.query(
        "UPDATE resumes SET current_revision_id=$1,status='DRAFT',updated_at=$2 WHERE resume_id=$3",
        [newRevisionId, this.clock.now(), resumeId],
      );
      await tx.query(
        `INSERT INTO artifact_dependencies(dependency_id,user_id,upstream_type,upstream_revision_id,downstream_type,downstream_revision_id) VALUES($1,$2,'BULLET_VERSION',$3,'RESUME_REVISION',$4)`,
        [this.ids.uuid(), userId, newVersionId, newRevisionId],
      );
      for (const [eventType, resourceType, resourceId, revisionId] of [
        ["bullet_version.created", "BULLET", bulletId, newVersionId],
        ["resume.updated", "RESUME", resumeId, newRevisionId],
      ] as const)
        await tx.query(
          `INSERT INTO audit_events(audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,resource_id,resource_revision_id,metadata,created_at) VALUES($1,$2,'USER',$2,$3,$4,$5,$6,'{}',$7)`,
          [
            this.ids.uuid(),
            userId,
            eventType,
            resourceType,
            resourceId,
            revisionId,
            this.clock.now(),
          ],
        );
    });
    return this.getResume(userId, resumeId);
  }

  async #assertJobOwner(userId: UUID, jobId: UUID) {
    const r = await this.db.query(
      "SELECT 1 FROM jobs WHERE job_id=$1 AND user_id=$2",
      [jobId, userId],
    );
    if (!r.rows[0]) throw new ApiNotFoundError("Job not found");
  }
  async enqueueUnique(
    userId: UUID,
    jobType: "JD_ANALYSIS" | "EXPERIENCE_MATCH" | "RESUME_TAILORING",
    inputRefs: Record<string, unknown>,
    force: boolean,
  ) {
    if (!force) {
      const existing = await this.db.query<
        { async_job_id: UUID } & QueryResultRow
      >(
        "SELECT async_job_id FROM async_jobs WHERE user_id=$1 AND job_type=$2 AND input_refs=$3::jsonb AND status IN ('QUEUED','RUNNING','SUCCEEDED') ORDER BY created_at DESC LIMIT 1",
        [userId, jobType, JSON.stringify(inputRefs)],
      );
      if (existing.rows[0])
        return this.getAsyncJob(userId, existing.rows[0].async_job_id);
    }
    const id = await this.db.transaction((tx) =>
      enqueueAsyncJob(tx, this.ids, this.clock, {
        user_id: userId,
        command: { job_type: jobType, input_refs: inputRefs } as never,
      }),
    );
    return this.getAsyncJob(userId, id);
  }
}
