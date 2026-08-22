import type { PGlite } from "@electric-sql/pglite";

export const DEMO_IDS={
  user:"00000000-0000-4000-8000-000000000001",
  career:"00000000-0000-4000-8000-000000000002",
  job:"00000000-0000-4000-8000-000000000003",
  jobRevision:"00000000-0000-4000-8000-000000000004",
  analysis:"00000000-0000-4000-8000-000000000005",
  match:"00000000-0000-4000-8000-000000000006",
  resume:"00000000-0000-4000-8000-000000000007",
  resumeRevision:"00000000-0000-4000-8000-000000000008",
  proposal:"00000000-0000-4000-8000-000000000010",
} as const;

export async function seedDemo(pglite:PGlite):Promise<void>{
  await pglite.exec(`
    INSERT INTO users(user_id,auth_subject,primary_email,status) VALUES('${DEMO_IDS.user}','local-demo','demo@example.com','ACTIVE');
    INSERT INTO profiles(user_id,first_name,last_name,preferred_name,phone,email,location_text,work_status,highest_degree,current_company,linkedin_url,portfolio_url)
      VALUES('${DEMO_IDS.user}','雪','李','李雪','+86 138 0000 0000','demo@example.com','上海','可在中国大陆工作','学士','EcoFlow','https://linkedin.com/in/demo','https://example.com/portfolio');
    INSERT INTO job_preferences(user_id,expected_locations,target_roles,target_industries,employment_types,available_date)
      VALUES('${DEMO_IDS.user}',ARRAY['上海','深圳'],ARRAY['产品运营经理','增长运营经理'],ARRAY['消费科技','互联网'],ARRAY['全职'],'2026-09-01');
    INSERT INTO educations(education_id,user_id,school,degree,major,location_text,start_date,end_date,source_type,verification_state)
      VALUES('00000000-0000-4000-8000-000000000015','${DEMO_IDS.user}','示例大学','学士','市场营销','上海','2018-09-01','2022-06-30','USER','VERIFIED');
    INSERT INTO career_data_revisions(career_data_revision_id,user_id,revision_no,change_summary,changed_entity_type,changed_entity_id,actor_type)
      VALUES('${DEMO_IDS.career}','${DEMO_IDS.user}',1,'本地演示职业数据','USER','${DEMO_IDS.user}','USER');
    INSERT INTO jobs(job_id,user_id,canonical_url,source_platform) VALUES('${DEMO_IDS.job}','${DEMO_IDS.user}','https://example.com/jobs/product-ops','企业官网');
    INSERT INTO job_revisions(job_revision_id,job_id,revision_no,company,position,location_text,source_url,jd_raw,language,content_hash,created_by)
      VALUES('${DEMO_IDS.jobRevision}','${DEMO_IDS.job}',1,'Northstar Labs','产品运营经理','上海 · 混合办公','https://example.com/jobs/product-ops','负责跨职能产品运营、创作者协作和活动复盘。要求数据分析能力；SQL 为真实能力缺口。','zh-CN','demo-job-v1','USER');
    INSERT INTO jd_analysis_revisions(jd_analysis_revision_id,job_id,revision_no,job_revision_id,status,freshness,summary,role_archetype,industries,keywords,created_by)
      VALUES('${DEMO_IDS.analysis}','${DEMO_IDS.job}',1,'${DEMO_IDS.jobRevision}','READY','CURRENT','聚焦发布、增长复盘与跨团队协作。','产品运营',ARRAY['消费科技'],ARRAY['产品运营','增长复盘','创作者运营','SQL'],'AI');
    INSERT INTO job_requirements(requirement_id,jd_analysis_revision_id,category,text,normalized_label,priority,weight,skills,tools,display_order) VALUES
      ('00000000-0000-4000-8000-000000000021','${DEMO_IDS.analysis}','RESPONSIBILITY','负责产品发布到效果复盘','跨职能产品运营','CRITICAL',0.40,ARRAY['产品运营'],ARRAY[]::text[],0),
      ('00000000-0000-4000-8000-000000000022','${DEMO_IDS.analysis}','MUST_HAVE','使用 SQL 发现增长机会','SQL 数据分析','CRITICAL',0.25,ARRAY['数据分析'],ARRAY['SQL'],1),
      ('00000000-0000-4000-8000-000000000023','${DEMO_IDS.analysis}','RESPONSIBILITY','协调创作者运营','创作者运营','IMPORTANT',0.35,ARRAY['创作者运营'],ARRAY[]::text[],2);
    INSERT INTO resume_match_revisions(resume_match_revision_id,job_id,revision_no,jd_analysis_revision_id,career_data_revision_id,freshness,evidence_coverage,evidence_strength,resume_alignment,warnings)
      VALUES('${DEMO_IDS.match}','${DEMO_IDS.job}',1,'${DEMO_IDS.analysis}','${DEMO_IDS.career}','CURRENT',0.75,0.84,0.78,ARRAY['SQL 暂无证据支持']);
    INSERT INTO resumes(resume_id,user_id,name,language,target_role,target_job_id,template_id,status)
      VALUES('${DEMO_IDS.resume}','${DEMO_IDS.user}','Northstar Labs｜产品运营经理','zh-CN','产品运营经理','${DEMO_IDS.job}','clear-professional','DRAFT');
    INSERT INTO resume_revisions(resume_revision_id,resume_id,revision_no,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id,freshness,actor_type,actor_user_id,change_summary)
      VALUES('${DEMO_IDS.resumeRevision}','${DEMO_IDS.resume}',1,'${DEMO_IDS.jobRevision}','${DEMO_IDS.analysis}','${DEMO_IDS.match}','${DEMO_IDS.career}','CURRENT','USER','${DEMO_IDS.user}','基础简历');
    UPDATE resumes SET current_revision_id='${DEMO_IDS.resumeRevision}' WHERE resume_id='${DEMO_IDS.resume}';
    INSERT INTO experiences(experience_id,user_id,experience_type,organization,position,location_text,start_date,is_current,summary,verification_state)
      VALUES('00000000-0000-4000-8000-000000000030','${DEMO_IDS.user}','WORK','EcoFlow','产品运营','马来西亚','2023-03-01',true,'负责区域产品与增长运营。','VERIFIED');
    INSERT INTO facts(fact_id,experience_id,fact_type,content,source_type,verification_state,verified_by_user_id) VALUES
      ('00000000-0000-4000-8000-000000000051','00000000-0000-4000-8000-000000000030','OWNERSHIP','负责马来西亚市场产品发布规划与效果复盘。','USER','VERIFIED','${DEMO_IDS.user}'),
      ('00000000-0000-4000-8000-000000000053','00000000-0000-4000-8000-000000000030','RESPONSIBILITY','负责创作者招募、内容节奏与活动执行。','USER','VERIFIED','${DEMO_IDS.user}');
    INSERT INTO metrics(metric_id,experience_id,metric_name,value_numeric,unit,context,source_type,verification_state,verified_by_user_id)
      VALUES('00000000-0000-4000-8000-000000000052','00000000-0000-4000-8000-000000000030','GMV 提升',35,'percent','8.8 大促','USER','VERIFIED','${DEMO_IDS.user}');
    INSERT INTO bullets(bullet_id,experience_id,semantic_label) VALUES
      ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000030','区域产品运营'),
      ('00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000030','大促增长结果'),
      ('00000000-0000-4000-8000-000000000033','00000000-0000-4000-8000-000000000030','创作者运营');
    INSERT INTO bullet_versions(bullet_version_id,bullet_id,revision_no,text,language,target_role,target_job_revision_id,created_by,created_by_user_id,verification_status) VALUES
      ('00000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000031',1,'参与马来西亚市场活动。','zh-CN','产品运营经理','${DEMO_IDS.jobRevision}','USER','${DEMO_IDS.user}','PASSED'),
      ('00000000-0000-4000-8000-000000000042','00000000-0000-4000-8000-000000000032',1,'在 8.8 大促期间推动活动 GMV 提升 35%。','zh-CN','产品运营经理','${DEMO_IDS.jobRevision}','USER','${DEMO_IDS.user}','PASSED'),
      ('00000000-0000-4000-8000-000000000043','00000000-0000-4000-8000-000000000033',1,'负责创作者招募与活动执行。','zh-CN','产品运营经理','${DEMO_IDS.jobRevision}','USER','${DEMO_IDS.user}','PASSED');
    INSERT INTO bullet_version_evidence(bullet_version_id,evidence_type,evidence_id,evidence_revision_or_hash) VALUES
      ('00000000-0000-4000-8000-000000000041','FACT','00000000-0000-4000-8000-000000000051','demo-fact-1'),
      ('00000000-0000-4000-8000-000000000042','METRIC','00000000-0000-4000-8000-000000000052','demo-metric-1'),
      ('00000000-0000-4000-8000-000000000043','FACT','00000000-0000-4000-8000-000000000053','demo-fact-2');
    INSERT INTO resume_revision_sections(resume_section_id,resume_revision_id,section_type,title,display_order) VALUES
      ('00000000-0000-4000-8000-000000000061','${DEMO_IDS.resumeRevision}','EXPERIENCE','工作经历',0),
      ('00000000-0000-4000-8000-000000000062','${DEMO_IDS.resumeRevision}','EDUCATION','教育经历',1);
    INSERT INTO resume_revision_items(resume_item_id,resume_section_id,source_type,display_order,display_fields) VALUES
      ('00000000-0000-4000-8000-000000000071','00000000-0000-4000-8000-000000000061','CUSTOM',0,'{"company":"EcoFlow","role":"产品运营","location":"马来西亚"}'),
      ('00000000-0000-4000-8000-000000000072','00000000-0000-4000-8000-000000000062','CUSTOM',0,'{"school":"示例大学","degree":"市场营销 · 学士"}');
    INSERT INTO resume_revision_bullets(resume_revision_bullet_id,resume_item_id,bullet_id,bullet_version_id,display_order) VALUES
      ('00000000-0000-4000-8000-000000000081','00000000-0000-4000-8000-000000000071','00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000041',0),
      ('00000000-0000-4000-8000-000000000082','00000000-0000-4000-8000-000000000071','00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000042',1),
      ('00000000-0000-4000-8000-000000000083','00000000-0000-4000-8000-000000000071','00000000-0000-4000-8000-000000000033','00000000-0000-4000-8000-000000000043',2);
    INSERT INTO tailoring_runs(tailoring_run_id,user_id,resume_id,base_resume_revision_id,job_revision_id,jd_analysis_revision_id,resume_match_revision_id,career_data_revision_id,preferences)
      VALUES('00000000-0000-4000-8000-000000000090','${DEMO_IDS.user}','${DEMO_IDS.resume}','${DEMO_IDS.resumeRevision}','${DEMO_IDS.jobRevision}','${DEMO_IDS.analysis}','${DEMO_IDS.match}','${DEMO_IDS.career}','{"target_pages":2,"language":"zh-CN","tone":"concise","include_experience_ids":[],"exclude_experience_ids":[]}');
    INSERT INTO tailoring_proposal_revisions(tailoring_proposal_revision_id,tailoring_run_id,revision_no,freshness,validation_output)
      VALUES('${DEMO_IDS.proposal}','00000000-0000-4000-8000-000000000090',1,'CURRENT','{"unsupported_claim_count":1}');
    INSERT INTO tailoring_changes(tailoring_change_id,tailoring_proposal_revision_id,change_type,review_level,target_type,target_id,original_payload,proposed_payload,reason,verification_status,display_order) VALUES
      ('00000000-0000-4000-8000-000000000101','${DEMO_IDS.proposal}','REWRITE','SAFE','BULLET','00000000-0000-4000-8000-000000000033','{"text":"负责创作者招募与活动执行。"}','{"text":"负责创作者招募、内容节奏与活动执行。","bullet_id":"00000000-0000-4000-8000-000000000033","parent_bullet_version_id":"00000000-0000-4000-8000-000000000043","language":"zh-CN","target_role":"产品运营经理","target_job_revision_id":"${DEMO_IDS.jobRevision}"}','术语对齐且事实含义不变。','PASSED',0),
      ('00000000-0000-4000-8000-000000000102','${DEMO_IDS.proposal}','REWRITE','REVIEW_REQUIRED','BULLET','00000000-0000-4000-8000-000000000031','{"text":"参与马来西亚市场活动。"}','{"text":"负责马来西亚市场产品发布规划，并组织跨团队效果复盘。","bullet_id":"00000000-0000-4000-8000-000000000031","parent_bullet_version_id":"00000000-0000-4000-8000-000000000041","language":"zh-CN","target_role":"产品运营经理","target_job_revision_id":"${DEMO_IDS.jobRevision}"}','强化 ownership，需要用户确认。','PASSED',1),
      ('00000000-0000-4000-8000-000000000103','${DEMO_IDS.proposal}','ADD_VERSION','BLOCKED','BULLET',NULL,NULL,'{"text":"使用 SQL 建立自动化增长看板。"}','没有 SQL 使用证据。','FAILED',2);
    INSERT INTO tailoring_change_evidence(tailoring_change_id,evidence_type,evidence_id,evidence_revision_or_hash) VALUES
      ('00000000-0000-4000-8000-000000000101','FACT','00000000-0000-4000-8000-000000000053','demo-fact-2'),
      ('00000000-0000-4000-8000-000000000102','FACT','00000000-0000-4000-8000-000000000051','demo-fact-1');
  `);
}
