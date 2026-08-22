export const demoJob={job_id:"demo",company:"Northstar Labs",position:"产品运营经理",location_text:"上海 · 混合办公",source_platform:"企业官网",source_url:"https://example.com",jd_raw:`关于岗位\n\n负责从发布规划到效果复盘的跨职能产品运营。与产品、增长及区域团队合作，将战略转化为可衡量的运营计划。\n\n岗位职责\n\n• 建立可跨市场复用的产品发布与数据报告流程。\n• 使用 SQL 和数据看板发现增长机会。\n• 协调创作者与合作伙伴运营。\n• 使用英语与全球利益相关方清晰沟通。\n\n任职要求\n\n具备 3 年以上产品或增长运营经验，拥有较强的数据分析判断力和 SQL 实操经验。`,revision_no:2};
export const demoAnalysis={freshness:"CURRENT",keywords:["产品运营","SQL","创作者运营","发布策略"],requirements:[
{requirement_id:"r1",priority:"CRITICAL",category:"RESPONSIBILITY",text:"负责从产品发布到效果复盘的跨职能产品运营",weight:.3,skills:["产品运营"],tools:[],source_span_start:16,source_span_end:142},
{requirement_id:"r2",priority:"CRITICAL",category:"MUST_HAVE",text:"使用 SQL 和数据看板发现增长机会",weight:.25,skills:["数据分析","SQL"],tools:["SQL"]},
{requirement_id:"r3",priority:"IMPORTANT",category:"RESPONSIBILITY",text:"协调创作者与合作伙伴运营",weight:.2,skills:["创作者运营"],tools:[]},
{requirement_id:"r4",priority:"IMPORTANT",category:"MUST_HAVE",text:"使用英语与全球利益相关方沟通",weight:.15,skills:["英语"],tools:[]},
{requirement_id:"r5",priority:"SUPPORTING",category:"NICE_TO_HAVE",text:"具备三年以上产品或增长运营经验",weight:.1,skills:[],tools:[]}]};
export const demoMatch={freshness:"CURRENT",metrics:{evidence_coverage:.9,evidence_strength:.82,resume_alignment:.76},requirement_matches:[
{requirement_id:"r1",strength:"STRONG",explanation:"有直接负责区域产品运营及发布节奏的经历。",evidence:[{type:"FACT",id:"f1"},{type:"METRIC",id:"m1"}]},
{requirement_id:"r2",strength:"UNSUPPORTED",explanation:"数据分析成果有证据支持，但目前没有经过验证的 SQL 使用证据。",evidence:[]},
{requirement_id:"r3",strength:"STRONG",explanation:"曾负责重要区域电商渠道的创作者运营。",evidence:[{type:"FACT",id:"f2"}]},
{requirement_id:"r4",strength:"STRONG",explanation:"多个已验证项目涉及与区域及全球团队使用英语协作。",evidence:[{type:"PROJECT",id:"p1"}]},
{requirement_id:"r5",strength:"PARTIAL",explanation:"相关经验分布在多个岗位，准确年限仍需确认。",evidence:[{type:"FACT",id:"f3"}]}]};
export const evidenceLabels:Record<string,{title:string;org:string;excerpt:string;verified:boolean}>={f1:{title:"区域产品运营",org:"EcoFlow · 马来西亚",excerpt:"负责产品发布规划，并组织增长与产品团队进行每周效果复盘。",verified:true},m1:{title:"发布活动表现",org:"EcoFlow · 马来西亚",excerpt:"在 8.8 大促期间推动活动 GMV 提升 35%。",verified:true},f2:{title:"创作者运营",org:"EcoFlow · 马来西亚",excerpt:"协调创作者招募、内容节奏和活动执行。",verified:true},p1:{title:"区域发布项目",org:"东南亚",excerpt:"使用英语协调马来西亚、新加坡及全球团队的利益相关方。",verified:true},f3:{title:"运营工作经验",org:"多个岗位",excerpt:"在多个岗位中承担产品及增长运营相关职责。",verified:false}};
