import type {
  ActorType,
  ApplicationFieldSourceType,
  ApplicationFieldType,
  ApplicationStatus,
  ArtifactFreshness,
  AsyncJobStatus,
  AsyncJobType,
  ChangeDecision,
  ChangeReviewLevel,
  ChangeType,
  DatePrecision,
  EvidenceType,
  ExperienceType,
  ExportFormat,
  FactType,
  FieldMappingLevel,
  FieldReviewState,
  JobAnalysisStatus,
  MatchStrength,
  RecordSourceType,
  RequirementCategory,
  RequirementPriority,
  ResumeItemSourceType,
  ResumeSectionType,
  ResumeStatus,
  SkillCategory,
  TailoringTargetType,
  ValidationIssueSeverity,
  ValidationStatus,
  VerificationState,
} from "./enums.js";

export type UUID = string;
export type ISODate = string;
export type ISODateTime = string;
export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };
export type UnitInterval = number;

export interface Timestamped {
  created_at: ISODateTime;
}

export interface MutableTimestamped extends Timestamped {
  updated_at: ISODateTime;
}

export interface VersionedMutable {
  version: number;
}

export interface Archivable {
  archived_at: ISODateTime | null;
}

export interface User extends MutableTimestamped {
  user_id: UUID;
  auth_subject: string;
  primary_email: string;
  locale: string;
  timezone: string;
  status: "ACTIVE" | "DISABLED";
}

export interface Profile extends MutableTimestamped, VersionedMutable {
  user_id: UUID;
  first_name: string;
  last_name: string;
  preferred_name: string | null;
  phone: string | null;
  email: string | null;
  location_text: string | null;
  gender: string | null;
  date_of_birth: ISODate | null;
  work_status: string | null;
  highest_degree: string | null;
  current_company: string | null;
  id_type: string | null;
  id_number_ciphertext: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  personal_website: string | null;
}

export interface JobPreference extends MutableTimestamped, VersionedMutable {
  user_id: UUID;
  current_salary_amount: string | null;
  current_salary_currency: string | null;
  expected_salary_amount: string | null;
  expected_salary_currency: string | null;
  expected_locations: string[];
  target_roles: string[];
  target_industries: string[];
  employment_types: string[];
  available_date: ISODate | null;
}

export interface Education extends MutableTimestamped, VersionedMutable, Archivable {
  education_id: UUID;
  user_id: UUID;
  school: string;
  degree: string;
  major: string | null;
  location_text: string | null;
  start_date: ISODate | null;
  start_precision: DatePrecision;
  end_date: ISODate | null;
  end_precision: DatePrecision;
  is_current: boolean;
  gpa_value: string | null;
  gpa_scale: string | null;
  ranking_text: string | null;
  courses: string[];
  honors: string[];
  source_type: RecordSourceType;
  verification_state: VerificationState;
}

export interface Experience extends MutableTimestamped, VersionedMutable, Archivable {
  experience_id: UUID;
  user_id: UUID;
  experience_type: ExperienceType;
  organization: string | null;
  position: string;
  location_text: string | null;
  start_date: ISODate | null;
  start_precision: DatePrecision;
  end_date: ISODate | null;
  end_precision: DatePrecision;
  is_current: boolean;
  summary: string | null;
  source_type: RecordSourceType;
  verification_state: VerificationState;
}

export interface Fact extends Timestamped, Archivable {
  fact_id: UUID;
  experience_id: UUID;
  fact_type: FactType;
  content: string;
  source_type: RecordSourceType;
  source_locator: string | null;
  verification_state: VerificationState;
  verified_at: ISODateTime | null;
  verified_by_user_id: UUID | null;
  supersedes_fact_id: UUID | null;
}

export interface Metric extends Timestamped, Archivable {
  metric_id: UUID;
  experience_id: UUID;
  metric_name: string;
  value_numeric: string | null;
  value_text: string | null;
  unit: string;
  period_start: ISODate | null;
  period_end: ISODate | null;
  context: string | null;
  source_type: RecordSourceType;
  source_locator: string | null;
  verification_state: VerificationState;
  verified_at: ISODateTime | null;
  verified_by_user_id: UUID | null;
  supersedes_metric_id: UUID | null;
}

export interface Project extends MutableTimestamped, VersionedMutable, Archivable {
  project_id: UUID;
  experience_id: UUID;
  name: string;
  role: string | null;
  start_date: ISODate | null;
  end_date: ISODate | null;
  description: string | null;
  verification_state: VerificationState;
}

export interface Skill extends Timestamped {
  skill_id: UUID;
  canonical_name: string;
  category: SkillCategory;
  aliases: string[];
  is_active: boolean;
}

export interface ExperienceSkill extends Timestamped {
  experience_skill_id: UUID;
  experience_id: UUID;
  skill_id: UUID;
  evidence_type: EvidenceType;
  evidence_id: UUID;
  confidence: UnitInterval;
  verification_state: VerificationState;
}

export type EvidenceReference =
  | { type: "FACT"; id: UUID; revision_or_hash: string }
  | { type: "METRIC"; id: UUID; revision_or_hash: string }
  | { type: "PROJECT"; id: UUID; revision_or_hash: string }
  | { type: "SKILL"; id: UUID; revision_or_hash: string };

export interface EvidenceReferenceDetail {
  reference: EvidenceReference;
  experience_id: UUID;
  label: string;
  verified: boolean;
}

export interface Bullet extends Timestamped, Archivable {
  bullet_id: UUID;
  experience_id: UUID;
  semantic_label: string | null;
}

export interface BulletVersion extends Timestamped {
  bullet_version_id: UUID;
  bullet_id: UUID;
  revision_no: number;
  parent_bullet_version_id: UUID | null;
  text: string;
  language: string;
  target_role: string | null;
  target_function: string | null;
  target_job_revision_id: UUID | null;
  keywords: string[];
  created_by: ActorType;
  created_by_user_id: UUID | null;
  ai_run_id: UUID | null;
  verification_status: ValidationStatus;
  evidence: EvidenceReference[];
}

export interface CareerDataRevision extends Timestamped {
  career_data_revision_id: UUID;
  user_id: UUID;
  revision_no: number;
  parent_revision_id: UUID | null;
  change_summary: string;
  changed_entity_type: string;
  changed_entity_id: UUID;
  actor_type: ActorType;
  actor_user_id: UUID | null;
}

export interface Job extends Timestamped, Archivable {
  job_id: UUID;
  user_id: UUID;
  canonical_url: string | null;
  source_platform: string | null;
}

export interface JobRevision extends Timestamped {
  job_revision_id: UUID;
  job_id: UUID;
  revision_no: number;
  parent_revision_id: UUID | null;
  company: string;
  position: string;
  location_text: string | null;
  source_url: string | null;
  jd_raw: string;
  language: string | null;
  content_hash: string;
  created_by: ActorType;
}

export interface PriorityDimension {
  dimension_id: UUID;
  jd_analysis_revision_id: UUID;
  dimension: string;
  weight: UnitInterval;
  display_order: number;
}

export interface Requirement {
  requirement_id: UUID;
  jd_analysis_revision_id: UUID;
  category: RequirementCategory;
  priority: RequirementPriority;
  text: string;
  normalized_label: string | null;
  weight: UnitInterval;
  skills: string[];
  tools: string[];
  source_span_start: number | null;
  source_span_end: number | null;
  display_order: number;
}

export interface JDAnalysis extends Timestamped {
  jd_analysis_revision_id: UUID;
  job_id: UUID;
  revision_no: number;
  parent_revision_id: UUID | null;
  job_revision_id: UUID;
  status: JobAnalysisStatus;
  freshness: ArtifactFreshness;
  summary: string | null;
  seniority: string | null;
  role_archetype: string | null;
  industries: string[];
  keywords: string[];
  ai_run_id: UUID | null;
  created_by: ActorType;
  priority_dimensions: PriorityDimension[];
  requirements: Requirement[];
}

export interface MatchMetrics {
  evidence_coverage: UnitInterval;
  evidence_strength: UnitInterval;
  resume_alignment: UnitInterval | null;
}

export interface RequirementMatch {
  requirement_match_id: UUID;
  resume_match_revision_id: UUID;
  requirement_id: UUID;
  strength: MatchStrength;
  score: UnitInterval;
  explanation: string;
  warnings: string[];
  evidence: EvidenceReference[];
}

export interface ResumeMatch extends Timestamped {
  resume_match_revision_id: UUID;
  job_id: UUID;
  revision_no: number;
  parent_revision_id: UUID | null;
  jd_analysis_revision_id: UUID;
  career_data_revision_id: UUID;
  evaluated_resume_revision_id: UUID | null;
  freshness: ArtifactFreshness;
  metrics: MatchMetrics;
  warnings: string[];
  ai_run_id: UUID | null;
  requirement_matches: RequirementMatch[];
}

export interface Resume extends MutableTimestamped, Archivable {
  resume_id: UUID;
  user_id: UUID;
  name: string;
  language: string;
  target_role: string | null;
  target_job_id: UUID | null;
  template_id: string;
  status: ResumeStatus;
  current_revision_id: UUID | null;
}

export interface ResumeRevisionBullet {
  resume_revision_bullet_id: UUID;
  resume_item_id: UUID;
  bullet_id: UUID;
  bullet_version_id: UUID;
  display_order: number;
  visible: boolean;
}

export interface ResumeRevisionItem {
  resume_item_id: UUID;
  resume_section_id: UUID;
  source_type: ResumeItemSourceType;
  source_id: UUID | null;
  display_order: number;
  visible: boolean;
  display_fields: JsonObject;
  bullets: ResumeRevisionBullet[];
}

export interface ResumeRevisionSection {
  resume_section_id: UUID;
  resume_revision_id: UUID;
  section_type: ResumeSectionType;
  title: string;
  display_order: number;
  visible: boolean;
  style_overrides: JsonObject;
  items: ResumeRevisionItem[];
}

export interface ResumeRevision extends Timestamped {
  resume_revision_id: UUID;
  resume_id: UUID;
  revision_no: number;
  parent_revision_id: UUID | null;
  source_proposal_revision_id: UUID | null;
  job_revision_id: UUID | null;
  jd_analysis_revision_id: UUID | null;
  resume_match_revision_id: UUID | null;
  career_data_revision_id: UUID;
  freshness: ArtifactFreshness;
  actor_type: ActorType;
  actor_user_id: UUID | null;
  change_summary: string | null;
  sections: ResumeRevisionSection[];
}

export interface TailoringPreferences {
  target_pages: number;
  language: string;
  tone: string;
  include_experience_ids: UUID[];
  exclude_experience_ids: UUID[];
}

export interface TailoringRun extends Timestamped {
  tailoring_run_id: UUID;
  user_id: UUID;
  resume_id: UUID;
  base_resume_revision_id: UUID;
  job_revision_id: UUID;
  jd_analysis_revision_id: UUID;
  resume_match_revision_id: UUID;
  career_data_revision_id: UUID;
  preferences: TailoringPreferences;
  async_job_id: UUID | null;
}

export interface TailoringChange {
  tailoring_change_id: UUID;
  tailoring_proposal_revision_id: UUID;
  change_type: ChangeType;
  review_level: ChangeReviewLevel;
  target_type: TailoringTargetType;
  target_id: UUID | null;
  original_payload: JsonObject | null;
  proposed_payload: JsonObject;
  reason: string;
  verification_status: ValidationStatus;
  display_order: number;
  matched_requirement_ids: UUID[];
  evidence: EvidenceReference[];
}

export interface TailoringProposal extends Timestamped {
  tailoring_proposal_revision_id: UUID;
  tailoring_run_id: UUID;
  revision_no: number;
  parent_revision_id: UUID | null;
  freshness: ArtifactFreshness;
  warnings: string[];
  changes: TailoringChange[];
}

export interface TailoringDecision extends Timestamped {
  decision_id: UUID;
  tailoring_change_id: UUID;
  decision: ChangeDecision;
  decided_by_user_id: UUID;
  result_resume_revision_id: UUID | null;
  note: string | null;
}

export interface ValidationIssue {
  validation_issue_id: UUID;
  resume_validation_id: UUID;
  code: string;
  severity: ValidationIssueSeverity;
  message: string;
  target_type: string | null;
  target_id: UUID | null;
  evidence: EvidenceReference | null;
  acknowledged_at: ISODateTime | null;
  acknowledged_by_user_id: UUID | null;
}

export interface ValidationResult extends Timestamped {
  resume_validation_id: UUID;
  resume_revision_id: UUID;
  status: ValidationStatus;
  unsupported_claim_count: number;
  needs_review_count: number;
  estimated_pages: number | null;
  has_overflow: boolean;
  validator_version: string;
  async_job_id: UUID | null;
  issues: ValidationIssue[];
}

export interface ResumeExport extends Timestamped {
  resume_export_id: UUID;
  resume_revision_id: UUID;
  resume_validation_id: UUID;
  format: ExportFormat;
  storage_key: string | null;
  content_hash: string | null;
  async_job_id: UUID;
  created_by_user_id: UUID;
}

export interface Application extends MutableTimestamped, VersionedMutable, Archivable {
  application_id: UUID;
  user_id: UUID;
  job_id: UUID;
  job_revision_id: UUID;
  resume_id: UUID | null;
  resume_revision_id: UUID | null;
  platform: string | null;
  status: ApplicationStatus;
  submitted_at: ISODateTime | null;
}

export interface ApplicationFieldOption {
  label: string;
  value: string;
}

export interface ApplicationField extends VersionedMutable, MutableTimestamped {
  application_field_id: UUID;
  application_id: UUID;
  page_url: string;
  dom_fingerprint: string;
  label: string | null;
  field_type: ApplicationFieldType;
  semantic_type: string | null;
  is_required: boolean;
  options: ApplicationFieldOption[];
  mapping_level: FieldMappingLevel;
  mapped_source_type: ApplicationFieldSourceType | null;
  mapped_source_id: UUID | null;
  confidence: UnitInterval | null;
  proposed_value_ciphertext: string | null;
  review_state: FieldReviewState;
}

export interface DynamicAnswer extends Timestamped {
  dynamic_answer_revision_id: UUID;
  application_field_id: UUID;
  revision_no: number;
  parent_revision_id: UUID | null;
  question: string;
  question_type: string | null;
  answer: string;
  job_revision_id: UUID;
  career_data_revision_id: UUID;
  freshness: ArtifactFreshness;
  created_by: ActorType;
  user_edited: boolean;
  ai_run_id: UUID | null;
  evidence: EvidenceReference[];
}

export interface AsyncJob<TInputRefs extends JsonObject = JsonObject, TResultRefs extends JsonObject = JsonObject>
  extends MutableTimestamped {
  async_job_id: UUID;
  user_id: UUID;
  job_type: AsyncJobType;
  status: AsyncJobStatus;
  progress: number;
  stage: string | null;
  input_refs: TInputRefs;
  result_refs: TResultRefs | null;
  error_code: string | null;
  error_message_safe: string | null;
  model_provider: string | null;
  model_name: string | null;
  model_run_id: string | null;
  prompt_version: string | null;
  started_at: ISODateTime | null;
  finished_at: ISODateTime | null;
}

export interface ArtifactDependency extends Timestamped {
  dependency_id: UUID;
  user_id: UUID;
  upstream_type: string;
  upstream_revision_id: UUID;
  downstream_type: string;
  downstream_revision_id: UUID;
}

export interface AuditEvent extends Timestamped {
  audit_event_id: UUID;
  user_id: UUID;
  actor_type: ActorType;
  actor_user_id: UUID | null;
  event_type: string;
  resource_type: string;
  resource_id: UUID;
  resource_revision_id: UUID | null;
  reason: string | null;
  metadata: JsonObject;
}

/** Strict structured output expected from the JD Analysis skill. */
export interface JDAnalysisOutput {
  summary: string;
  seniority: string | null;
  role_archetype: string | null;
  industries: string[];
  keywords: string[];
  priority_dimensions: Array<Pick<PriorityDimension, "dimension" | "weight" | "display_order">>;
  requirements: Array<
    Pick<
      Requirement,
      | "category"
      | "priority"
      | "text"
      | "normalized_label"
      | "weight"
      | "skills"
      | "tools"
      | "source_span_start"
      | "source_span_end"
      | "display_order"
    >
  >;
}

/** Strict structured output expected from the Experience Matching skill. */
export interface ResumeMatchOutput {
  metrics: MatchMetrics;
  requirement_matches: Array<
    Pick<RequirementMatch, "requirement_id" | "strength" | "score" | "explanation" | "warnings" | "evidence">
  >;
  warnings: string[];
}

/** Strict structured output expected from the Resume Tailoring skill. */
export interface TailoringProposalOutput {
  warnings: string[];
  changes: Array<
    Pick<
      TailoringChange,
      | "change_type"
      | "review_level"
      | "target_type"
      | "target_id"
      | "original_payload"
      | "proposed_payload"
      | "reason"
      | "verification_status"
      | "display_order"
      | "matched_requirement_ids"
      | "evidence"
    >
  >;
}

/** Strict structured output expected from evidence validation. */
export interface EvidenceValidationOutput {
  status: ValidationStatus;
  unsupported_claim_count: number;
  needs_review_count: number;
  issues: Array<
    Pick<ValidationIssue, "code" | "severity" | "message" | "target_type" | "target_id" | "evidence">
  >;
}
