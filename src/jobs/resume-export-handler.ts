import {createHash} from "node:crypto";
import type {QueryResultRow} from "pg";
import type {Database} from "../db/client.js";
import {createResumePdf} from "../exports/pdf.js";
import {resumeExportJobInputSchema} from "./contracts.js";
import type {AsyncJobHandler} from "./worker.js";

export const createResumeExportHandler=(db:Database):AsyncJobHandler=>async(input,context)=>{
  const parsed=resumeExportJobInputSchema.parse(input);await context.report_progress(15,"读取简历版本");
  const resume=(await db.query<QueryResultRow>(`SELECT r.name,r.target_role FROM resumes r JOIN resume_revisions rr USING(resume_id) WHERE rr.resume_revision_id=$1`,[parsed.resume_revision_id])).rows[0];
  const bullets=await db.query<QueryResultRow>(`SELECT bv.text FROM resume_revision_bullets rb JOIN bullet_versions bv USING(bullet_version_id) JOIN resume_revision_items ri USING(resume_item_id) JOIN resume_revision_sections rs USING(resume_section_id) WHERE rs.resume_revision_id=$1 AND rs.visible AND ri.visible AND rb.visible ORDER BY rs.display_order,ri.display_order,rb.display_order`,[parsed.resume_revision_id]);
  await context.report_progress(55,"生成 PDF");const pdf=createResumePdf([String(resume?.name??"简历"),String(resume?.target_role??""),"工作经历",...bullets.rows.map(row=>`• ${String(row.text)}`)]);const dataUrl=`data:application/pdf;base64,${pdf.toString("base64")}`;const hash=createHash("sha256").update(pdf).digest("hex");
  const record=(await db.query<QueryResultRow>("UPDATE resume_exports SET storage_key=$2,content_hash=$3 WHERE async_job_id=$1 RETURNING resume_export_id",[context.job_id,dataUrl,hash])).rows[0];
  await context.report_progress(100,"PDF 已生成");return{resume_export_id:String(record?.resume_export_id)};
};
