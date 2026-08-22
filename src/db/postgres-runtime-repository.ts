import type { QueryResultRow } from "pg";
import {
  bulletVersionSchema,
  careerDataRevisionSchema,
  experienceSchema,
  factSchema,
  jobRevisionSchema,
  metricSchema,
  projectSchema,
  skillSchema,
} from "../domain/schemas.js";
import type {
  EvidenceReference,
  EvidenceValidationOutput,
  JDAnalysis,
  JDAnalysisOutput,
  MatchMetrics,
  Requirement,
  RequirementMatch,
  ResumeMatch,
  ResumeMatchOutput,
  ResumeRevision,
  ResumeRevisionItem,
  ResumeRevisionSection,
  TailoringChange,
  TailoringProposal,
  TailoringProposalOutput,
  TailoringRun,
  UUID,
} from "../domain/types.js";
import { RuntimeError } from "../runtime/errors.js";
import type {
  AiRuntimeRepository,
  ApplyProposalTransaction,
  CareerEvidenceSnapshot,
  Clock,
  IdGenerator,
  NewJDAnalysis,
  NewResumeMatch,
  NewTailoringProposal,
  NewTailoringRun,
} from "../runtime/ports.js";
import type { Database, DatabaseSession } from "./client.js";
import { enqueueStalePropagation } from "./outbox.js";

type Row = QueryResultRow & Record<string, unknown>;

function normalize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, normalize(child)]));
  }
  return value;
}

function requiredRow<TRow extends Row>(rows: TRow[], label: string, id: UUID): TRow {
  const row = rows[0];
  if (!row) throw new RuntimeError("REVISION_MISMATCH", `${label} not found`, { id });
  return row;
}

function numberValue(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function jsonValue<T>(value: unknown): T {
  if (typeof value === "string") return JSON.parse(value) as T;
  return value as T;
}

function evidenceFromRow(row: Row): EvidenceReference {
  return {
    type: row.evidence_type as EvidenceReference["type"],
    id: row.evidence_id as UUID,
    revision_or_hash: String(row.evidence_revision_or_hash),
  } as EvidenceReference;
}

async function insertDependency(
  tx: DatabaseSession,
  ids: IdGenerator,
  userId: UUID,
  upstreamType: string,
  upstreamId: UUID,
  downstreamType: string,
  downstreamId: UUID,
): Promise<void> {
  await tx.query(
    `INSERT INTO artifact_dependencies(
       dependency_id,user_id,upstream_type,upstream_revision_id,downstream_type,downstream_revision_id
     ) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT DO NOTHING`,
    [ids.uuid(), userId, upstreamType, upstreamId, downstreamType, downstreamId],
  );
}

async function insertAuditAndOutbox(
  tx: DatabaseSession,
  ids: IdGenerator,
  input: {
    user_id: UUID;
    actor_type: "USER" | "AI" | "SYSTEM";
    actor_user_id: UUID | null;
    event_type: string;
    resource_type: string;
    resource_id: UUID;
    resource_revision_id: UUID | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const metadata = input.metadata ?? {};
  await tx.query(
    `INSERT INTO audit_events(
       audit_event_id,user_id,actor_type,actor_user_id,event_type,resource_type,
       resource_id,resource_revision_id,metadata
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
    [
      ids.uuid(), input.user_id, input.actor_type, input.actor_user_id, input.event_type,
      input.resource_type, input.resource_id, input.resource_revision_id, JSON.stringify(metadata),
    ],
  );
  await tx.query(
    `INSERT INTO outbox_events(outbox_event_id,aggregate_type,aggregate_id,event_type,payload)
     VALUES ($1,$2,$3,$4,$5::jsonb)`,
    [ids.uuid(), input.resource_type, input.resource_id, input.event_type, JSON.stringify({
      resource_revision_id: input.resource_revision_id,
      ...metadata,
    })],
  );
}

export class PostgresAiRuntimeRepository implements AiRuntimeRepository {
  constructor(
    private readonly db: Database,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async get_job_revision(jobRevisionId: UUID) {
    const result = await this.db.query<Row>("SELECT * FROM job_revisions WHERE job_revision_id=$1", [jobRevisionId]);
    return jobRevisionSchema.parse(normalize(requiredRow(result.rows, "Job Revision", jobRevisionId)));
  }

  async get_jd_analysis(analysisId: UUID): Promise<JDAnalysis> {
    const headerResult = await this.db.query<Row>("SELECT * FROM jd_analysis_revisions WHERE jd_analysis_revision_id=$1", [analysisId]);
    const header = requiredRow(headerResult.rows, "JD Analysis", analysisId);
    const [dimensionResult, requirementResult] = await Promise.all([
      this.db.query<Row>("SELECT * FROM jd_priority_dimensions WHERE jd_analysis_revision_id=$1 ORDER BY display_order", [analysisId]),
      this.db.query<Row>("SELECT * FROM job_requirements WHERE jd_analysis_revision_id=$1 ORDER BY display_order", [analysisId]),
    ]);
    return {
      jd_analysis_revision_id: header.jd_analysis_revision_id as UUID,
      job_id: header.job_id as UUID,
      revision_no: Number(header.revision_no),
      parent_revision_id: (header.parent_revision_id as UUID | null) ?? null,
      job_revision_id: header.job_revision_id as UUID,
      status: header.status as JDAnalysis["status"],
      freshness: header.freshness as JDAnalysis["freshness"],
      summary: (header.summary as string | null) ?? null,
      seniority: (header.seniority as string | null) ?? null,
      role_archetype: (header.role_archetype as string | null) ?? null,
      industries: header.industries as string[],
      keywords: header.keywords as string[],
      ai_run_id: (header.ai_run_id as UUID | null) ?? null,
      created_by: header.created_by as JDAnalysis["created_by"],
      priority_dimensions: dimensionResult.rows.map((row) => ({
        dimension_id: row.dimension_id as UUID,
        jd_analysis_revision_id: row.jd_analysis_revision_id as UUID,
        dimension: row.dimension as string,
        weight: numberValue(row.weight),
        display_order: Number(row.display_order),
      })),
      requirements: requirementResult.rows.map((row) => ({
        requirement_id: row.requirement_id as UUID,
        jd_analysis_revision_id: row.jd_analysis_revision_id as UUID,
        category: row.category as Requirement["category"],
        priority: row.priority as Requirement["priority"],
        text: row.text as string,
        normalized_label: (row.normalized_label as string | null) ?? null,
        weight: numberValue(row.weight),
        skills: row.skills as string[],
        tools: row.tools as string[],
        source_span_start: row.source_span_start === null ? null : Number(row.source_span_start),
        source_span_end: row.source_span_end === null ? null : Number(row.source_span_end),
        display_order: Number(row.display_order),
      })),
      created_at: normalize(header.created_at) as string,
    };
  }

  async get_career_evidence(careerRevisionId: UUID): Promise<CareerEvidenceSnapshot> {
    const revisionResult = await this.db.query<Row>("SELECT * FROM career_data_revisions WHERE career_data_revision_id=$1", [careerRevisionId]);
    const revision = careerDataRevisionSchema.parse(normalize(requiredRow(revisionResult.rows, "Career Data Revision", careerRevisionId)));
    const userId = revision.user_id;
    const [experienceRows, factRows, metricRows, projectRows, skillRows, bulletVersionRows, evidenceRows] = await Promise.all([
      this.db.query<Row>("SELECT * FROM experiences WHERE user_id=$1 AND archived_at IS NULL", [userId]),
      this.db.query<Row>("SELECT f.* FROM facts f JOIN experiences e USING(experience_id) WHERE e.user_id=$1 AND f.archived_at IS NULL", [userId]),
      this.db.query<Row>("SELECT m.* FROM metrics m JOIN experiences e USING(experience_id) WHERE e.user_id=$1 AND m.archived_at IS NULL", [userId]),
      this.db.query<Row>("SELECT p.* FROM projects p JOIN experiences e USING(experience_id) WHERE e.user_id=$1 AND p.archived_at IS NULL", [userId]),
      this.db.query<Row>(`SELECT DISTINCT s.* FROM skills s JOIN experience_skills es USING(skill_id) JOIN experiences e USING(experience_id) WHERE e.user_id=$1 AND s.is_active=true`, [userId]),
      this.db.query<Row>(`SELECT bv.* FROM bullet_versions bv JOIN bullets b USING(bullet_id) JOIN experiences e USING(experience_id) WHERE e.user_id=$1`, [userId]),
      this.db.query<Row>(`SELECT bve.* FROM bullet_version_evidence bve JOIN bullet_versions bv USING(bullet_version_id) JOIN bullets b USING(bullet_id) JOIN experiences e USING(experience_id) WHERE e.user_id=$1`, [userId]),
    ]);
    const evidenceByVersion = new Map<UUID, EvidenceReference[]>();
    for (const row of evidenceRows.rows) {
      const versionId = row.bullet_version_id as UUID;
      evidenceByVersion.set(versionId, [...(evidenceByVersion.get(versionId) ?? []), evidenceFromRow(row)]);
    }
    return {
      career_data_revision: revision,
      experiences: experienceRows.rows.map((row) => experienceSchema.parse(normalize(row))),
      facts: factRows.rows.map((row) => factSchema.parse(normalize(row))),
      metrics: metricRows.rows.map((row) => metricSchema.parse(normalize(row))),
      projects: projectRows.rows.map((row) => projectSchema.parse(normalize(row))),
      skills: skillRows.rows.map((row) => skillSchema.parse(normalize(row))),
      bullet_versions: bulletVersionRows.rows.map((row) => bulletVersionSchema.parse({
        ...normalize(row) as object,
        evidence: evidenceByVersion.get(row.bullet_version_id as UUID) ?? [],
      })),
    };
  }

  async get_resume_match(matchId: UUID): Promise<ResumeMatch> {
    const headerResult = await this.db.query<Row>("SELECT * FROM resume_match_revisions WHERE resume_match_revision_id=$1", [matchId]);
    const header = requiredRow(headerResult.rows, "Resume Match", matchId);
    const matchRows = await this.db.query<Row>("SELECT * FROM requirement_matches WHERE resume_match_revision_id=$1", [matchId]);
    const evidenceRows = await this.db.query<Row>(
      `SELECT rme.* FROM requirement_match_evidence rme JOIN requirement_matches rm USING(requirement_match_id) WHERE rm.resume_match_revision_id=$1 ORDER BY rme.rank`,
      [matchId],
    );
    const evidenceByMatch = new Map<UUID, EvidenceReference[]>();
    for (const row of evidenceRows.rows) {
      const requirementMatchId = row.requirement_match_id as UUID;
      evidenceByMatch.set(requirementMatchId, [...(evidenceByMatch.get(requirementMatchId) ?? []), evidenceFromRow(row)]);
    }
    const metrics: MatchMetrics = {
      evidence_coverage: numberValue(header.evidence_coverage),
      evidence_strength: numberValue(header.evidence_strength),
      resume_alignment: header.resume_alignment === null ? null : numberValue(header.resume_alignment),
    };
    return {
      resume_match_revision_id: header.resume_match_revision_id as UUID,
      job_id: header.job_id as UUID,
      revision_no: Number(header.revision_no),
      parent_revision_id: (header.parent_revision_id as UUID | null) ?? null,
      jd_analysis_revision_id: header.jd_analysis_revision_id as UUID,
      career_data_revision_id: header.career_data_revision_id as UUID,
      evaluated_resume_revision_id: (header.evaluated_resume_revision_id as UUID | null) ?? null,
      freshness: header.freshness as ResumeMatch["freshness"],
      metrics,
      warnings: header.warnings as string[],
      ai_run_id: (header.ai_run_id as UUID | null) ?? null,
      requirement_matches: matchRows.rows.map((row): RequirementMatch => ({
        requirement_match_id: row.requirement_match_id as UUID,
        resume_match_revision_id: row.resume_match_revision_id as UUID,
        requirement_id: row.requirement_id as UUID,
        strength: row.strength as RequirementMatch["strength"],
        score: numberValue(row.score),
        explanation: row.explanation as string,
        warnings: row.warnings as string[],
        evidence: evidenceByMatch.get(row.requirement_match_id as UUID) ?? [],
      })),
      created_at: normalize(header.created_at) as string,
    };
  }

  async get_resume_revision(resumeRevisionId: UUID): Promise<ResumeRevision> {
    const headerResult = await this.db.query<Row>("SELECT * FROM resume_revisions WHERE resume_revision_id=$1", [resumeRevisionId]);
    const header = requiredRow(headerResult.rows, "Resume Revision", resumeRevisionId);
    const sectionRows = await this.db.query<Row>("SELECT * FROM resume_revision_sections WHERE resume_revision_id=$1 ORDER BY display_order", [resumeRevisionId]);
    const itemRows = await this.db.query<Row>(`SELECT i.* FROM resume_revision_items i JOIN resume_revision_sections s USING(resume_section_id) WHERE s.resume_revision_id=$1 ORDER BY i.display_order`, [resumeRevisionId]);
    const bulletRows = await this.db.query<Row>(`SELECT rb.* FROM resume_revision_bullets rb JOIN resume_revision_items i USING(resume_item_id) JOIN resume_revision_sections s USING(resume_section_id) WHERE s.resume_revision_id=$1 ORDER BY rb.display_order`, [resumeRevisionId]);
    const bulletsByItem = new Map<UUID, ResumeRevisionItem["bullets"]>();
    for (const row of bulletRows.rows) {
      const itemId = row.resume_item_id as UUID;
      bulletsByItem.set(itemId, [...(bulletsByItem.get(itemId) ?? []), {
        resume_revision_bullet_id: row.resume_revision_bullet_id as UUID,
        resume_item_id: itemId,
        bullet_id: row.bullet_id as UUID,
        bullet_version_id: row.bullet_version_id as UUID,
        display_order: Number(row.display_order),
        visible: row.visible as boolean,
      }]);
    }
    const itemsBySection = new Map<UUID, ResumeRevisionItem[]>();
    for (const row of itemRows.rows) {
      const sectionId = row.resume_section_id as UUID;
      itemsBySection.set(sectionId, [...(itemsBySection.get(sectionId) ?? []), {
        resume_item_id: row.resume_item_id as UUID,
        resume_section_id: sectionId,
        source_type: row.source_type as ResumeRevisionItem["source_type"],
        source_id: (row.source_id as UUID | null) ?? null,
        display_order: Number(row.display_order),
        visible: row.visible as boolean,
        display_fields: jsonValue(row.display_fields),
        bullets: bulletsByItem.get(row.resume_item_id as UUID) ?? [],
      }]);
    }
    const sections: ResumeRevisionSection[] = sectionRows.rows.map((row) => ({
      resume_section_id: row.resume_section_id as UUID,
      resume_revision_id: row.resume_revision_id as UUID,
      section_type: row.section_type as ResumeRevisionSection["section_type"],
      title: row.title as string,
      display_order: Number(row.display_order),
      visible: row.visible as boolean,
      style_overrides: jsonValue(row.style_overrides),
      items: itemsBySection.get(row.resume_section_id as UUID) ?? [],
    }));
    return {
      resume_revision_id: header.resume_revision_id as UUID,
      resume_id: header.resume_id as UUID,
      revision_no: Number(header.revision_no),
      parent_revision_id: (header.parent_revision_id as UUID | null) ?? null,
      source_proposal_revision_id: (header.source_proposal_revision_id as UUID | null) ?? null,
      job_revision_id: (header.job_revision_id as UUID | null) ?? null,
      jd_analysis_revision_id: (header.jd_analysis_revision_id as UUID | null) ?? null,
      resume_match_revision_id: (header.resume_match_revision_id as UUID | null) ?? null,
      career_data_revision_id: header.career_data_revision_id as UUID,
      freshness: header.freshness as ResumeRevision["freshness"],
      actor_type: header.actor_type as ResumeRevision["actor_type"],
      actor_user_id: (header.actor_user_id as UUID | null) ?? null,
      change_summary: (header.change_summary as string | null) ?? null,
      sections,
      created_at: normalize(header.created_at) as string,
    };
  }

  async get_tailoring_proposal(proposalId: UUID): Promise<TailoringProposal> {
    const headerResult = await this.db.query<Row>("SELECT * FROM tailoring_proposal_revisions WHERE tailoring_proposal_revision_id=$1", [proposalId]);
    const header = requiredRow(headerResult.rows, "Tailoring Proposal", proposalId);
    const changeRows = await this.db.query<Row>("SELECT * FROM tailoring_changes WHERE tailoring_proposal_revision_id=$1 ORDER BY display_order", [proposalId]);
    const requirementRows = await this.db.query<Row>(`SELECT tcr.* FROM tailoring_change_requirements tcr JOIN tailoring_changes tc USING(tailoring_change_id) WHERE tc.tailoring_proposal_revision_id=$1`, [proposalId]);
    const evidenceRows = await this.db.query<Row>(`SELECT tce.* FROM tailoring_change_evidence tce JOIN tailoring_changes tc USING(tailoring_change_id) WHERE tc.tailoring_proposal_revision_id=$1`, [proposalId]);
    const requirements = new Map<UUID, UUID[]>();
    for (const row of requirementRows.rows) requirements.set(row.tailoring_change_id as UUID, [...(requirements.get(row.tailoring_change_id as UUID) ?? []), row.requirement_id as UUID]);
    const evidence = new Map<UUID, EvidenceReference[]>();
    for (const row of evidenceRows.rows) evidence.set(row.tailoring_change_id as UUID, [...(evidence.get(row.tailoring_change_id as UUID) ?? []), evidenceFromRow(row)]);
    return {
      tailoring_proposal_revision_id: header.tailoring_proposal_revision_id as UUID,
      tailoring_run_id: header.tailoring_run_id as UUID,
      revision_no: Number(header.revision_no),
      parent_revision_id: (header.parent_revision_id as UUID | null) ?? null,
      freshness: header.freshness as TailoringProposal["freshness"],
      warnings: header.warnings as string[],
      changes: changeRows.rows.map((row): TailoringChange => ({
        tailoring_change_id: row.tailoring_change_id as UUID,
        tailoring_proposal_revision_id: row.tailoring_proposal_revision_id as UUID,
        change_type: row.change_type as TailoringChange["change_type"],
        review_level: row.review_level as TailoringChange["review_level"],
        target_type: row.target_type as TailoringChange["target_type"],
        target_id: (row.target_id as UUID | null) ?? null,
        original_payload: row.original_payload === null ? null : jsonValue(row.original_payload),
        proposed_payload: jsonValue(row.proposed_payload),
        reason: row.reason as string,
        verification_status: row.verification_status as TailoringChange["verification_status"],
        display_order: Number(row.display_order),
        matched_requirement_ids: requirements.get(row.tailoring_change_id as UUID) ?? [],
        evidence: evidence.get(row.tailoring_change_id as UUID) ?? [],
      })),
      created_at: normalize(header.created_at) as string,
    };
  }

  async save_jd_analysis(input: NewJDAnalysis): Promise<JDAnalysis> {
    const output = input.output as JDAnalysisOutput;
    const analysisId = this.ids.uuid();
    await this.db.transaction(async (tx) => {
      const owner = requiredRow((await tx.query<Row>(`SELECT j.user_id FROM jobs j JOIN job_revisions jr USING(job_id) WHERE jr.job_revision_id=$1 FOR UPDATE`, [input.job_revision.job_revision_id])).rows, "Job Revision", input.job_revision.job_revision_id);
      const revisionRow = (await tx.query<Row>("SELECT COALESCE(MAX(revision_no),0)+1 next_revision FROM jd_analysis_revisions WHERE job_id=$1", [input.job_revision.job_id])).rows[0]!;
      const superseded = await tx.query<Row>("UPDATE jd_analysis_revisions SET freshness='OUTDATED' WHERE job_id=$1 AND freshness='CURRENT' RETURNING jd_analysis_revision_id", [input.job_revision.job_id]);
      await tx.query(
        `INSERT INTO jd_analysis_revisions(jd_analysis_revision_id,job_id,revision_no,job_revision_id,status,freshness,summary,seniority,role_archetype,industries,keywords,created_by)
         VALUES($1,$2,$3,$4,'READY','CURRENT',$5,$6,$7,$8,$9,'AI')`,
        [analysisId,input.job_revision.job_id,Number(revisionRow.next_revision),input.job_revision.job_revision_id,output.summary,output.seniority,output.role_archetype,output.industries,output.keywords],
      );
      for (const dimension of output.priority_dimensions) {
        await tx.query(`INSERT INTO jd_priority_dimensions(dimension_id,jd_analysis_revision_id,dimension,weight,display_order) VALUES($1,$2,$3,$4,$5)`, [this.ids.uuid(),analysisId,dimension.dimension,dimension.weight,dimension.display_order]);
      }
      for (const requirement of output.requirements) {
        await tx.query(`INSERT INTO job_requirements(requirement_id,jd_analysis_revision_id,category,priority,text,normalized_label,weight,skills,tools,source_span_start,source_span_end,display_order) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [this.ids.uuid(),analysisId,requirement.category,requirement.priority,requirement.text,requirement.normalized_label,requirement.weight,requirement.skills,requirement.tools,requirement.source_span_start,requirement.source_span_end,requirement.display_order]);
      }
      const userId = owner.user_id as UUID;
      for (const row of superseded.rows) await enqueueStalePropagation(tx, this.ids, { user_id:userId, upstream_type:"JD_ANALYSIS_REVISION", superseded_revision_id:row.jd_analysis_revision_id as UUID, replacement_revision_id:analysisId, reason:"A newer JD Analysis Revision was created" });
      await insertDependency(tx,this.ids,userId,"JOB_REVISION",input.job_revision.job_revision_id,"JD_ANALYSIS_REVISION",analysisId);
      await insertAuditAndOutbox(tx,this.ids,{user_id:userId,actor_type:"AI",actor_user_id:null,event_type:"jd_analysis.generated",resource_type:"JD_ANALYSIS",resource_id:input.job_revision.job_id,resource_revision_id:analysisId});
    });
    return this.get_jd_analysis(analysisId);
  }

  async save_resume_match(input: NewResumeMatch): Promise<ResumeMatch> {
    const output = input.output as ResumeMatchOutput;
    const matchId = this.ids.uuid();
    await this.db.transaction(async (tx) => {
      const owner = requiredRow((await tx.query<Row>("SELECT user_id FROM jobs WHERE job_id=$1 FOR UPDATE", [input.analysis.job_id])).rows,"Job",input.analysis.job_id);
      const revisionRow = (await tx.query<Row>("SELECT COALESCE(MAX(revision_no),0)+1 next_revision FROM resume_match_revisions WHERE job_id=$1", [input.analysis.job_id])).rows[0]!;
      const superseded = await tx.query<Row>("UPDATE resume_match_revisions SET freshness='OUTDATED' WHERE job_id=$1 AND freshness='CURRENT' RETURNING resume_match_revision_id", [input.analysis.job_id]);
      await tx.query(`INSERT INTO resume_match_revisions(resume_match_revision_id,job_id,revision_no,jd_analysis_revision_id,career_data_revision_id,evaluated_resume_revision_id,freshness,evidence_coverage,evidence_strength,resume_alignment,warnings) VALUES($1,$2,$3,$4,$5,$6,'CURRENT',$7,$8,$9,$10)`, [matchId,input.analysis.job_id,Number(revisionRow.next_revision),input.analysis.jd_analysis_revision_id,input.career_data_revision.career_data_revision_id,input.evaluated_resume_revision_id,output.metrics.evidence_coverage,output.metrics.evidence_strength,output.metrics.resume_alignment,output.warnings]);
      for (const requirementMatch of output.requirement_matches) {
        const requirementMatchId = this.ids.uuid();
        await tx.query(`INSERT INTO requirement_matches(requirement_match_id,resume_match_revision_id,requirement_id,strength,score,explanation,warnings) VALUES($1,$2,$3,$4,$5,$6,$7)`, [requirementMatchId,matchId,requirementMatch.requirement_id,requirementMatch.strength,requirementMatch.score,requirementMatch.explanation,requirementMatch.warnings]);
        for (const [rank, evidence] of requirementMatch.evidence.entries()) {
          await tx.query(`INSERT INTO requirement_match_evidence(requirement_match_id,evidence_type,evidence_id,evidence_revision_or_hash,rank,contribution_score) VALUES($1,$2,$3,$4,$5,$6)`, [requirementMatchId,evidence.type,evidence.id,evidence.revision_or_hash,rank,requirementMatch.score]);
        }
      }
      const userId = owner.user_id as UUID;
      for (const row of superseded.rows) await enqueueStalePropagation(tx, this.ids, { user_id:userId, upstream_type:"RESUME_MATCH_REVISION", superseded_revision_id:row.resume_match_revision_id as UUID, replacement_revision_id:matchId, reason:"A newer Resume Match Revision was created" });
      await insertDependency(tx,this.ids,userId,"JD_ANALYSIS_REVISION",input.analysis.jd_analysis_revision_id,"RESUME_MATCH_REVISION",matchId);
      await insertDependency(tx,this.ids,userId,"CAREER_DATA_REVISION",input.career_data_revision.career_data_revision_id,"RESUME_MATCH_REVISION",matchId);
      await insertAuditAndOutbox(tx,this.ids,{user_id:userId,actor_type:"AI",actor_user_id:null,event_type:"resume_match.generated",resource_type:"RESUME_MATCH",resource_id:input.analysis.job_id,resource_revision_id:matchId});
    });
    return this.get_resume_match(matchId);
  }

  async create_tailoring_run(input: NewTailoringRun): Promise<TailoringRun> {
    const runId = this.ids.uuid();
    await this.db.query(`INSERT INTO tailoring_runs(tailoring_run_id,user_id,resume_id,base_resume_revision_id,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id,preferences) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`, [runId,input.career_data_revision.user_id,input.base_resume_revision.resume_id,input.base_resume_revision.resume_revision_id,input.job_revision.job_revision_id,input.analysis.jd_analysis_revision_id,input.match.resume_match_revision_id,input.career_data_revision.career_data_revision_id,JSON.stringify(input.preferences)]);
    return {tailoring_run_id:runId,user_id:input.career_data_revision.user_id,resume_id:input.base_resume_revision.resume_id,base_resume_revision_id:input.base_resume_revision.resume_revision_id,job_revision_id:input.job_revision.job_revision_id,jd_analysis_revision_id:input.analysis.jd_analysis_revision_id,resume_match_revision_id:input.match.resume_match_revision_id,career_data_revision_id:input.career_data_revision.career_data_revision_id,preferences:input.preferences,async_job_id:null,created_at:this.clock.now()};
  }

  async save_tailoring_proposal(input: NewTailoringProposal): Promise<TailoringProposal> {
    const output = input.output as TailoringProposalOutput;
    const validation = input.validation_output as EvidenceValidationOutput;
    const proposalId = this.ids.uuid();
    await this.db.transaction(async (tx) => {
      const runRow = requiredRow((await tx.query<Row>("SELECT * FROM tailoring_runs WHERE tailoring_run_id=$1 FOR UPDATE", [input.run.tailoring_run_id])).rows,"Tailoring Run",input.run.tailoring_run_id);
      const revisionRow = (await tx.query<Row>("SELECT COALESCE(MAX(revision_no),0)+1 next_revision FROM tailoring_proposal_revisions WHERE tailoring_run_id=$1", [input.run.tailoring_run_id])).rows[0]!;
      const superseded = await tx.query<Row>("UPDATE tailoring_proposal_revisions SET freshness='OUTDATED' WHERE tailoring_run_id=$1 AND freshness='CURRENT' RETURNING tailoring_proposal_revision_id", [input.run.tailoring_run_id]);
      await tx.query(`INSERT INTO tailoring_proposal_revisions(tailoring_proposal_revision_id,tailoring_run_id,revision_no,freshness,warnings,validation_output) VALUES($1,$2,$3,'CURRENT',$4,$5::jsonb)`, [proposalId,input.run.tailoring_run_id,Number(revisionRow.next_revision),output.warnings,JSON.stringify(validation)]);
      for (const change of output.changes) {
        const changeId = this.ids.uuid();
        await tx.query(`INSERT INTO tailoring_changes(tailoring_change_id,tailoring_proposal_revision_id,change_type,review_level,target_type,target_id,original_payload,proposed_payload,reason,verification_status,display_order) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11)`, [changeId,proposalId,change.change_type,change.review_level,change.target_type,change.target_id,change.original_payload===null?null:JSON.stringify(change.original_payload),JSON.stringify(change.proposed_payload),change.reason,change.verification_status,change.display_order]);
        for (const requirementId of change.matched_requirement_ids) await tx.query("INSERT INTO tailoring_change_requirements(tailoring_change_id,requirement_id) VALUES($1,$2)",[changeId,requirementId]);
        for (const evidence of change.evidence) await tx.query("INSERT INTO tailoring_change_evidence(tailoring_change_id,evidence_type,evidence_id,evidence_revision_or_hash) VALUES($1,$2,$3,$4)",[changeId,evidence.type,evidence.id,evidence.revision_or_hash]);
      }
      const userId = runRow.user_id as UUID;
      for (const row of superseded.rows) await enqueueStalePropagation(tx, this.ids, { user_id:userId, upstream_type:"TAILORING_PROPOSAL_REVISION", superseded_revision_id:row.tailoring_proposal_revision_id as UUID, replacement_revision_id:proposalId, reason:"A newer Tailoring Proposal Revision was created" });
      for (const [type,id] of [["JOB_REVISION",input.run.job_revision_id],["JD_ANALYSIS_REVISION",input.run.jd_analysis_revision_id],["RESUME_MATCH_REVISION",input.run.resume_match_revision_id],["CAREER_DATA_REVISION",input.run.career_data_revision_id],["RESUME_REVISION",input.run.base_resume_revision_id]] as const) await insertDependency(tx,this.ids,userId,type,id,"TAILORING_PROPOSAL_REVISION",proposalId);
      await insertAuditAndOutbox(tx,this.ids,{user_id:userId,actor_type:"AI",actor_user_id:null,event_type:"tailoring_proposal.generated",resource_type:"TAILORING_PROPOSAL",resource_id:input.run.resume_id,resource_revision_id:proposalId});
    });
    return this.get_tailoring_proposal(proposalId);
  }

  async apply_proposal_transaction(input: ApplyProposalTransaction): Promise<ResumeRevision> {
    const newRevisionId = this.ids.uuid();
    await this.db.transaction(async (tx) => {
      const resumeRow = requiredRow((await tx.query<Row>("SELECT * FROM resumes WHERE resume_id=$1 FOR UPDATE", [input.base_resume_revision.resume_id])).rows,"Resume",input.base_resume_revision.resume_id);
      if (resumeRow.user_id !== input.actor_user_id) throw new RuntimeError("REVISION_MISMATCH", "Actor does not own the Resume");
      if (resumeRow.current_revision_id !== null && resumeRow.current_revision_id !== input.base_resume_revision.resume_revision_id) throw new RuntimeError("REVISION_MISMATCH","Resume current revision changed");
      const proposalRun = requiredRow((await tx.query<Row>(
        `SELECT tr.* FROM tailoring_runs tr
         JOIN tailoring_proposal_revisions tp USING(tailoring_run_id)
         WHERE tp.tailoring_proposal_revision_id=$1 FOR UPDATE`,
        [input.proposal.tailoring_proposal_revision_id],
      )).rows, "Tailoring Proposal", input.proposal.tailoring_proposal_revision_id);
      if (proposalRun.base_resume_revision_id !== input.base_resume_revision.resume_revision_id || proposalRun.resume_id !== input.base_resume_revision.resume_id) {
        throw new RuntimeError("REVISION_MISMATCH", "Proposal was created from a different Resume Revision");
      }
      const revisionRow = (await tx.query<Row>("SELECT COALESCE(MAX(revision_no),0)+1 next_revision FROM resume_revisions WHERE resume_id=$1", [input.base_resume_revision.resume_id])).rows[0]!;
      const superseded = await tx.query<Row>("UPDATE resume_revisions SET freshness='OUTDATED' WHERE resume_id=$1 AND freshness='CURRENT' RETURNING resume_revision_id",[input.base_resume_revision.resume_id]);
      await tx.query(`INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,parent_revision_id,source_proposal_revision_id,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id,freshness,actor_type,actor_user_id,change_summary) SELECT $1,rr.resume_id,$2,rr.resume_revision_id,$3,tr.job_revision_id,tr.jd_analysis_revision_id,tr.resume_match_revision_id,tr.career_data_revision_id,'CURRENT','USER',$4,'Applied tailoring proposal' FROM resume_revisions rr CROSS JOIN tailoring_runs tr WHERE rr.resume_revision_id=$5 AND tr.tailoring_run_id=$6`,[newRevisionId,Number(revisionRow.next_revision),input.proposal.tailoring_proposal_revision_id,input.actor_user_id,input.base_resume_revision.resume_revision_id,input.proposal.tailoring_run_id]);
      const sectionMap = new Map<UUID,UUID>(); const itemMap = new Map<UUID,UUID>();
      for (const section of input.base_resume_revision.sections) { const sectionId=this.ids.uuid(); sectionMap.set(section.resume_section_id,sectionId); await tx.query(`INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order,visible,style_overrides) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,[sectionId,newRevisionId,section.section_type,section.title,section.display_order,section.visible,JSON.stringify(section.style_overrides)]); for(const item of section.items){const itemId=this.ids.uuid();itemMap.set(item.resume_item_id,itemId);await tx.query(`INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,source_id,display_order,visible,display_fields) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,[itemId,sectionId,item.source_type,item.source_id,item.display_order,item.visible,JSON.stringify(item.display_fields)]);for(const bullet of item.bullets)await tx.query(`INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order,visible) VALUES($1,$2,$3,$4,$5,$6)`,[this.ids.uuid(),itemId,bullet.bullet_id,bullet.bullet_version_id,bullet.display_order,bullet.visible]);}}
      const versionByBullet = new Map<UUID,UUID>();
      for(const bullet of input.new_bullet_versions){const versionId=this.ids.uuid();const next=(await tx.query<Row>("SELECT COALESCE(MAX(revision_no),0)+1 next_revision FROM bullet_versions WHERE bullet_id=$1",[bullet.bullet_id])).rows[0]!;await tx.query(`INSERT INTO bullet_versions(bullet_version_id,bullet_id,revision_no,parent_bullet_version_id,text,language,target_role,target_job_revision_id,created_by,created_by_user_id,verification_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'USER',$9,'PASSED')`,[versionId,bullet.bullet_id,Number(next.next_revision),bullet.parent_bullet_version_id,bullet.text,bullet.language,bullet.target_role,bullet.target_job_revision_id,bullet.created_by_user_id]);for(const evidence of bullet.evidence)await tx.query(`INSERT INTO bullet_version_evidence(bullet_version_id,evidence_type,evidence_id,evidence_revision_or_hash) VALUES($1,$2,$3,$4)`,[versionId,evidence.type,evidence.id,evidence.revision_or_hash]);versionByBullet.set(bullet.bullet_id,versionId);}
      for (const decision of input.decisions) {
        const change = input.proposal.changes.find((item) => item.tailoring_change_id === decision.tailoring_change_id)!;
        await tx.query(
          `INSERT INTO tailoring_change_decisions(decision_id,tailoring_change_id,decision,decided_by_user_id,result_resume_revision_id,note,created_at)
           VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [decision.decision_id, decision.tailoring_change_id, decision.decision, decision.decided_by_user_id, newRevisionId, decision.note, decision.created_at],
        );
        if (decision.decision !== "ACCEPTED" && decision.decision !== "CORRECTED") continue;

        if ((change.change_type === "REWRITE" || change.change_type === "ADD_VERSION") && change.target_id) {
          const bulletId = (change.proposed_payload.bullet_id as UUID | undefined) ?? change.target_id;
          const versionId = versionByBullet.get(bulletId);
          if (versionId) {
            const target = await tx.query<Row>(
              `SELECT rb.resume_item_id FROM resume_revision_bullets rb
               JOIN resume_revision_items i USING(resume_item_id)
               JOIN resume_revision_sections s USING(resume_section_id)
               WHERE s.resume_revision_id=$1 AND rb.bullet_id=$2`,
              [newRevisionId, change.target_id],
            );
            if (target.rows[0]) {
              await tx.query("UPDATE resume_revision_bullets SET bullet_version_id=$1 WHERE resume_item_id=$2 AND bullet_id=$3", [versionId, target.rows[0].resume_item_id, change.target_id]);
            } else {
              const firstItem = (await tx.query<Row>(
                `SELECT i.resume_item_id FROM resume_revision_items i
                 JOIN resume_revision_sections s USING(resume_section_id)
                 WHERE s.resume_revision_id=$1 AND s.section_type='EXPERIENCE'
                 ORDER BY s.display_order,i.display_order LIMIT 1`,
                [newRevisionId],
              )).rows[0];
              if (firstItem) {
                await tx.query(
                  `INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order,visible)
                   SELECT $1,$2,$3,$4,COALESCE(MAX(display_order),-1)+1,true FROM resume_revision_bullets WHERE resume_item_id=$2`,
                  [this.ids.uuid(), firstItem.resume_item_id, change.target_id, versionId],
                );
              }
            }
          }
        } else if (change.change_type === "REMOVE" && change.target_id) {
          if (change.target_type === "BULLET") {
            await tx.query(
              `DELETE FROM resume_revision_bullets WHERE resume_item_id IN (
                 SELECT i.resume_item_id FROM resume_revision_items i JOIN resume_revision_sections s USING(resume_section_id)
                 WHERE s.resume_revision_id=$1
               ) AND bullet_id=$2`,
              [newRevisionId, change.target_id],
            );
          } else if (change.target_type === "ITEM") {
            const copiedItemId = itemMap.get(change.target_id);
            if (copiedItemId) {
              await tx.query("DELETE FROM resume_revision_bullets WHERE resume_item_id=$1", [copiedItemId]);
              await tx.query("DELETE FROM resume_revision_items WHERE resume_item_id=$1", [copiedItemId]);
            }
          } else {
            const copiedSectionId = sectionMap.get(change.target_id);
            if (copiedSectionId) {
              await tx.query("DELETE FROM resume_revision_bullets WHERE resume_item_id IN (SELECT resume_item_id FROM resume_revision_items WHERE resume_section_id=$1)", [copiedSectionId]);
              await tx.query("DELETE FROM resume_revision_items WHERE resume_section_id=$1", [copiedSectionId]);
              await tx.query("DELETE FROM resume_revision_sections WHERE resume_section_id=$1", [copiedSectionId]);
            }
          }
        } else if (change.change_type === "REORDER" && change.target_id) {
          const requestedOrder = change.proposed_payload.display_order;
          if (typeof requestedOrder !== "number" || !Number.isInteger(requestedOrder) || requestedOrder < 0) {
            throw new RuntimeError("AI_OUTPUT_INVALID", "REORDER requires a nonnegative integer display_order", { tailoring_change_id: change.tailoring_change_id });
          }
          if (change.target_type === "SECTION") {
            const copiedId = sectionMap.get(change.target_id);
            if (copiedId) {
              const rows = (await tx.query<Row>("SELECT resume_section_id id FROM resume_revision_sections WHERE resume_revision_id=$1 ORDER BY display_order", [newRevisionId])).rows;
              const orderedIds = rows.map((row) => row.id as UUID).filter((id) => id !== copiedId);
              orderedIds.splice(Math.min(requestedOrder, orderedIds.length), 0, copiedId);
              await tx.query("UPDATE resume_revision_sections SET display_order=display_order+1000000 WHERE resume_revision_id=$1", [newRevisionId]);
              for (const [order, id] of orderedIds.entries()) await tx.query("UPDATE resume_revision_sections SET display_order=$1 WHERE resume_section_id=$2", [order, id]);
            }
          } else if (change.target_type === "ITEM") {
            const copiedId = itemMap.get(change.target_id);
            if (copiedId) {
              const parent = requiredRow((await tx.query<Row>("SELECT resume_section_id FROM resume_revision_items WHERE resume_item_id=$1", [copiedId])).rows, "Resume Item", copiedId);
              const rows = (await tx.query<Row>("SELECT resume_item_id id FROM resume_revision_items WHERE resume_section_id=$1 ORDER BY display_order", [parent.resume_section_id])).rows;
              const orderedIds = rows.map((row) => row.id as UUID).filter((id) => id !== copiedId);
              orderedIds.splice(Math.min(requestedOrder, orderedIds.length), 0, copiedId);
              await tx.query("UPDATE resume_revision_items SET display_order=display_order+1000000 WHERE resume_section_id=$1", [parent.resume_section_id]);
              for (const [order, id] of orderedIds.entries()) await tx.query("UPDATE resume_revision_items SET display_order=$1 WHERE resume_item_id=$2", [order, id]);
            }
          } else {
            const target = (await tx.query<Row>(
              `SELECT rb.resume_revision_bullet_id,rb.resume_item_id FROM resume_revision_bullets rb
               JOIN resume_revision_items i USING(resume_item_id) JOIN resume_revision_sections s USING(resume_section_id)
               WHERE s.resume_revision_id=$1 AND rb.bullet_id=$2`,
              [newRevisionId, change.target_id],
            )).rows[0];
            if (target) {
              const rows = (await tx.query<Row>("SELECT resume_revision_bullet_id id FROM resume_revision_bullets WHERE resume_item_id=$1 ORDER BY display_order", [target.resume_item_id])).rows;
              const targetId = target.resume_revision_bullet_id as UUID;
              const orderedIds = rows.map((row) => row.id as UUID).filter((id) => id !== targetId);
              orderedIds.splice(Math.min(requestedOrder, orderedIds.length), 0, targetId);
              await tx.query("UPDATE resume_revision_bullets SET display_order=display_order+1000000 WHERE resume_item_id=$1", [target.resume_item_id]);
              for (const [order, id] of orderedIds.entries()) await tx.query("UPDATE resume_revision_bullets SET display_order=$1 WHERE resume_revision_bullet_id=$2", [order, id]);
            }
          }
        }
      }
      await tx.query("UPDATE resumes SET current_revision_id=$1,status='DRAFT',updated_at=now() WHERE resume_id=$2",[newRevisionId,input.base_resume_revision.resume_id]);
      for (const row of superseded.rows) await enqueueStalePropagation(tx, this.ids, { user_id:input.actor_user_id, upstream_type:"RESUME_REVISION", superseded_revision_id:row.resume_revision_id as UUID, replacement_revision_id:newRevisionId, reason:"A newer Resume Revision was created" });
      await insertDependency(tx,this.ids,input.actor_user_id,"TAILORING_PROPOSAL_REVISION",input.proposal.tailoring_proposal_revision_id,"RESUME_REVISION",newRevisionId);
      await insertAuditAndOutbox(tx,this.ids,{user_id:input.actor_user_id,actor_type:"USER",actor_user_id:input.actor_user_id,event_type:"tailoring_proposal.applied",resource_type:"RESUME",resource_id:input.base_resume_revision.resume_id,resource_revision_id:newRevisionId});
    });
    return this.get_resume_revision(newRevisionId);
  }
}
