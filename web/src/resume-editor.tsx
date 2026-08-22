import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Download,
  Eye,
  FileCheck2,
  FileText,
  GripVertical,
  History,
  LayoutList,
  Minus,
  Plus,
  Redo2,
  Search,
  ShieldCheck,
  Sparkles,
  Undo2,
  UserRound,
  X,
} from "lucide-react";
import { api, resumeApi } from "./api";

type ReviewLevel = "SAFE" | "REVIEW_REQUIRED" | "BLOCKED";
type Decision = "PENDING" | "ACCEPTED" | "REJECTED";
interface Change {
  id: string;
  level: ReviewLevel;
  type: string;
  target: string;
  before: string;
  after: string;
  reason: string;
  evidence: string[];
  decision: Decision;
}
interface ResumeBlock {
  id: string;
  name: string;
  role: string;
  date: string;
  section: string;
  bullets: Array<{ id: string; text: string; status: string }>;
}
const initialChanges: Change[] = [
  {
    id: "c1",
    level: "SAFE",
    type: "REORDER",
    target: "b3",
    before: "负责创作者招募与活动执行。",
    after: "负责创作者招募、内容节奏与活动执行。",
    reason: "用词对齐岗位描述，事实含义未改变。",
    evidence: ["创作者运营事实"],
    decision: "PENDING",
  },
  {
    id: "c2",
    level: "REVIEW_REQUIRED",
    type: "REWRITE",
    target: "b1",
    before: "参与马来西亚市场活动。",
    after: "负责马来西亚市场产品发布规划，并组织跨团队效果复盘。",
    reason: "强化了 ownership 表述，需要你确认实际职责范围。",
    evidence: ["区域产品运营事实", "每周效果复盘"],
    decision: "PENDING",
  },
  {
    id: "c3",
    level: "BLOCKED",
    type: "ADD",
    target: "b2",
    before: "—",
    after: "使用 SQL 建立自动化增长看板。",
    reason: "经历库中没有 SQL 使用证据，不能加入简历。",
    evidence: [],
    decision: "PENDING",
  },
];
const initialBullets = [
  {
    id: "b1",
    text: "负责马来西亚市场产品发布规划，并组织增长与产品团队进行每周效果复盘。",
    status: "review",
  },
  {
    id: "b2",
    text: "在 8.8 大促期间推动活动 GMV 提升 35%。",
    status: "verified",
  },
  { id: "b3", text: "协调创作者招募、内容节奏与活动执行。", status: "safe" },
];
const levelLabel = {
  SAFE: "安全修改",
  REVIEW_REQUIRED: "需要确认",
  BLOCKED: "已阻止",
};
const routeResumeId =
  location.pathname.match(/\/resumes\/([^/]+)\/editor/)?.[1] ?? "demo";
const routeProposalId = new URLSearchParams(location.search).get("proposal");

export function ResumeEditor() {
  const isDemo = routeResumeId === "demo";
  const [changes, setChanges] = useState(initialChanges);
  const [resumeBullets, setResumeBullets] = useState(initialBullets);
  const [resumeBlocks, setResumeBlocks] = useState<ResumeBlock[]>([]);
  const [outlineItems, setOutlineItems] = useState<any[]>([
    { id: "demo-work", name: "EcoFlow", meta: "产品运营 · 3 条要点" },
    { id: "demo-project", name: "区域增长项目", meta: "项目经历 · 2 条要点" },
  ]);
  const [past, setPast] = useState<Change[][]>([]);
  const [future, setFuture] = useState<Change[][]>([]);
  const [selected, setSelected] = useState("c1");
  const [railTab, setRailTab] = useState("大纲");
  const [inspectorTab, setInspectorTab] = useState("修改");
  const [validationOpen, setValidationOpen] = useState(false);
  const [validationResult, setValidationResult] = useState<any>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisions, setRevisions] = useState<any[]>([]);
  const [toast, setToast] = useState("");
  const [zoom, setZoom] = useState(90);
  const [density, setDensity] = useState("标准");
  const [addedItems, setAddedItems] = useState<string[]>([]);
  const [resumeName, setResumeName] = useState("产品运营经理｜Northstar Labs");
  const [baseRevisionId, setBaseRevisionId] = useState<string | null>(null);
  const [remoteError, setRemoteError] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [importPending, setImportPending] = useState(false);
  useEffect(() => {
    if (isDemo) return;
    Promise.all([
      resumeApi.get(routeResumeId),
      routeProposalId
        ? api<any>(`/api/tailoring-proposals/${routeProposalId}`)
        : Promise.resolve(null),
    ])
      .then(([resume, proposal]) => {
        setResumeName(resume.name);
        setBaseRevisionId(resume.current_revision?.resume_revision_id ?? null);
        const revision = resume.current_revision as any;
        const parsedBlocks: ResumeBlock[] = (revision?.sections ?? []).flatMap(
          (section: any) =>
            section.items.map((item: any) => ({
              id: item.resume_item_id,
              name:
                item.display_fields?.company ??
                item.display_fields?.school ??
                item.display_fields?.name ??
                "待确认经历",
              role:
                item.display_fields?.role ??
                item.display_fields?.degree ??
                "职位待确认",
              date: item.display_fields?.date ?? "日期待确认",
              section: item.display_fields?.section_title ?? section.title,
              bullets: item.bullets.map((bullet: any) => ({
                id: bullet.bullet_id,
                text: bullet.text ?? "未命名简历要点",
                status:
                  bullet.verification_status === "PASSED"
                    ? "verified"
                    : bullet.verification_status === "FAILED"
                      ? "review"
                      : "safe",
              })),
            })),
        );
        setResumeBlocks(parsedBlocks);
        let loaded = (revision?.sections ?? []).flatMap((section: any) =>
          section.items.flatMap((item: any) =>
            item.bullets.map((bullet: any) => ({
              id: bullet.bullet_id,
              text: bullet.text ?? "未命名简历要点",
              status:
                bullet.verification_status === "PASSED"
                  ? "verified"
                  : bullet.verification_status === "FAILED"
                    ? "review"
                    : "safe",
            })),
          ),
        );
        const outline = (revision?.sections ?? []).flatMap((section: any) =>
          section.items.map((item: any) => ({
            id: item.resume_item_id,
            name:
              item.display_fields?.company ??
              item.display_fields?.school ??
              item.display_fields?.name ??
              section.title,
            meta: `${item.display_fields?.role ?? item.display_fields?.degree ?? section.title} · ${item.bullets.length} 条要点`,
          })),
        );
        setOutlineItems(outline);
        if (!loaded.length && resume.resume_import?.extracted_text) {
          loaded = String(resume.resume_import.extracted_text)
            .split(/\r?\n/)
            .filter((line: string) => line.trim().length >= 4)
            .slice(0, 24)
            .map((text: string, index: number) => ({
              id: `import-raw-${index}`,
              text,
              status: "safe",
            }));
        }
        setResumeBullets(loaded);
        setImportPending(
          Boolean(resume.resume_import) &&
            loaded.some((item: any) => item.status !== "verified"),
        );
        if (new URLSearchParams(location.search).get("imported")) {
          const warning = sessionStorage.getItem("resume_import_warnings");
          setToast(
            warning
              ? `PDF 已解析：${warning}`
              : "PDF 已解析为 Resume v1，请核对所有内容",
          );
          sessionStorage.removeItem("resume_import_warnings");
        }
        if (proposal?.changes?.length) {
          const mapped: Change[] = proposal.changes.map((item: any) => ({
            id: item.tailoring_change_id,
            level: item.review_level,
            type: item.change_type,
            target: item.target_id ?? item.tailoring_change_id,
            before: item.original_payload?.text ?? "—",
            after: item.proposed_payload?.text ?? "结构调整",
            reason: item.reason,
            evidence: (item.evidence ?? []).map(
              (e: any) => `${e.evidence_type} · ${e.evidence_id}`,
            ),
            decision: "PENDING",
          }));
          setChanges(mapped);
          setSelected(mapped[0].id);
        } else {
          setChanges([]);
          setSelected("");
        }
      })
      .catch((error) =>
        setRemoteError(error instanceof Error ? error.message : "无法加载简历"),
      );
  }, []);
  const current = changes.find((c) => c.id === selected) ?? changes[0];
  const pending = changes.filter((c) => c.decision === "PENDING").length;
  const blocked = changes.filter(
    (c) => c.level === "BLOCKED" && c.decision !== "REJECTED",
  ).length;
  const notify = (text: string) => {
    setToast(text);
    setTimeout(() => setToast(""), 2200);
  };
  const loadRevisionView = (resume: any) => {
    const revision = resume.current_revision as any,
      blocks: ResumeBlock[] = (revision?.sections ?? []).flatMap(
        (section: any) =>
          section.items.map((item: any) => ({
            id: item.resume_item_id,
            name:
              item.display_fields?.company ??
              item.display_fields?.school ??
              item.display_fields?.name ??
              "待确认经历",
            role:
              item.display_fields?.role ??
              item.display_fields?.degree ??
              "职位待确认",
            date: item.display_fields?.date ?? "日期待确认",
            section: item.display_fields?.section_title ?? section.title,
            bullets: item.bullets.map((bullet: any) => ({
              id: bullet.bullet_id,
              text: bullet.text ?? "未命名简历要点",
              status:
                bullet.verification_status === "PASSED"
                  ? "verified"
                  : bullet.verification_status === "FAILED"
                    ? "review"
                    : "safe",
            })),
          })),
      );
    setBaseRevisionId(revision?.resume_revision_id ?? null);
    setResumeBlocks(blocks);
    setResumeBullets(blocks.flatMap((block) => block.bullets));
    setOutlineItems(
      blocks.map((block) => ({
        id: block.id,
        name: block.name,
        meta: `${block.role} · ${block.bullets.length} 条要点`,
      })),
    );
    setImportPending(
      Boolean(resume.resume_import) &&
        blocks.some((block) =>
          block.bullets.some((item) => item.status !== "verified"),
        ),
    );
    setDirty(false);
  };
  const reorderOutline = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= outlineItems.length) return;
    const previous = [...outlineItems],
      previousBlocks = [...resumeBlocks],
      next = [...outlineItems];
    [next[index], next[target]] = [next[target], next[index]];
    setOutlineItems(next);
    setResumeBlocks(
      (blocks) =>
        next
          .map((item) => blocks.find((block) => block.id === item.id))
          .filter(Boolean) as ResumeBlock[],
    );
    if (next.some((item) => String(item.id).startsWith("local-"))) {
      notify("新增模块的顺序已调整");
      return;
    }
    if (isDemo || !baseRevisionId) {
      notify("经历优先级已调整（演示）");
      return;
    }
    setSaving(true);
    try {
      const resume = await resumeApi.reorder(
        routeResumeId,
        baseRevisionId,
        next.map((item) => item.id),
      );
      const revision = resume.current_revision as any;
      setBaseRevisionId(revision?.resume_revision_id ?? baseRevisionId);
      setOutlineItems(
        (revision?.sections ?? []).flatMap((section: any) =>
          section.items.map((item: any) => ({
            id: item.resume_item_id,
            name:
              item.display_fields?.company ??
              item.display_fields?.school ??
              item.display_fields?.name ??
              section.title,
            meta: `${item.display_fields?.role ?? item.display_fields?.degree ?? section.title} · ${item.bullets.length} 条要点`,
          })),
        ),
      );
      setResumeBlocks(
        (revision?.sections ?? []).flatMap((section: any) =>
          section.items.map((item: any) => ({
            id: item.resume_item_id,
            name:
              item.display_fields?.company ??
              item.display_fields?.school ??
              item.display_fields?.name ??
              "待确认经历",
            role:
              item.display_fields?.role ??
              item.display_fields?.degree ??
              "职位待确认",
            date: item.display_fields?.date ?? "日期待确认",
            section: item.display_fields?.section_title ?? section.title,
            bullets: item.bullets.map((bullet: any) => ({
              id: bullet.bullet_id,
              text: bullet.text ?? "未命名简历要点",
              status:
                bullet.verification_status === "PASSED"
                  ? "verified"
                  : bullet.verification_status === "FAILED"
                    ? "review"
                    : "safe",
            })),
          })),
        ),
      );
      notify(`已保存为 Resume v${revision?.revision_no ?? "新"}`);
    } catch (error) {
      setOutlineItems(previous);
      setResumeBlocks(previousBlocks);
      setRemoteError(error instanceof Error ? error.message : "优先级保存失败");
    } finally {
      setSaving(false);
    }
  };
  const commitChanges = (update: (items: Change[]) => Change[]) =>
    setChanges((items) => {
      setPast((history) => [...history, items]);
      setFuture([]);
      return update(items);
    });
  const decide = (id: string, decision: Decision) => {
    commitChanges((items) =>
      items.map((item) => (item.id === id ? { ...item, decision } : item)),
    );
    setDirty(true);
    notify(decision === "ACCEPTED" ? "已接受修改" : "已拒绝修改");
  };
  const acceptSafe = () => {
    commitChanges((items) =>
      items.map((item) =>
        item.level === "SAFE" && item.decision === "PENDING"
          ? { ...item, decision: "ACCEPTED" }
          : item,
      ),
    );
    setDirty(true);
    notify("已接受全部安全修改");
  };
  const undo = () => {
    if (!past.length) {
      notify("没有可撤销的修改");
      return;
    }
    const previous = past[past.length - 1];
    setFuture((items) => [changes, ...items]);
    setChanges(previous);
    setPast((items) => items.slice(0, -1));
    notify("已撤销");
  };
  const redo = () => {
    if (!future.length) {
      notify("没有可重做的修改");
      return;
    }
    const next = future[0];
    setPast((items) => [...items, changes]);
    setChanges(next);
    setFuture((items) => items.slice(1));
    notify("已重做");
  };
  const addLibraryItem = async (name: string) => {
    if (addedItems.includes(name)) {
      notify("该内容已在简历中");
      return;
    }
    const item =
      name === "8.8 大促项目"
        ? {
            id: "lib-sale",
            text: "策划并推进 8.8 大促项目，结合内容节奏与渠道资源实现 GMV 同比提升 35%。",
            status: "verified",
          }
        : {
            id: "lib-creator",
            text: "搭建创作者招募与协作流程，协调内容排期和活动交付。",
            status: "verified",
          };
    if (isDemo || !baseRevisionId) {
      setResumeBullets((items) => [...items, item]);
      setAddedItems((items) => [...items, name]);
      notify(`已从经历库添加「${name}」（演示）`);
      return;
    }
    setSaving(true);
    try {
      const resume = await resumeApi.addModule(routeResumeId, baseRevisionId, {
        company: name,
        role: "项目经历",
        date: null,
        section_title: "项目经验",
        bullet_text: item.text,
      });
      loadRevisionView(resume);
      setAddedItems((items) => [...items, name]);
      notify(`已从经历库添加并保存「${name}」`);
    } catch (e) {
      setRemoteError(e instanceof Error ? e.message : "内容库添加失败");
    } finally {
      setSaving(false);
    }
  };
  const addResumeModule = async () => {
    const company = window.prompt("公司、学校或项目名称");
    if (!company?.trim()) return;
    const role = window.prompt("职位或角色")?.trim() || "职位待补充",
      date =
        window.prompt("起止时间，例如 2025.01 — 2025.06")?.trim() ||
        "日期待补充",
      bulletText =
        window.prompt("填写这段经历的第一条职责或成果")?.trim() ||
        "请补充这段经历的职责与成果。";
    if (isDemo || !baseRevisionId) {
      notify("演示简历不保存新增模块");
      return;
    }
    setSaving(true);
    try {
      const resume = await resumeApi.addModule(routeResumeId, baseRevisionId, {
        company: company.trim(),
        role,
        date,
        section_title: "工作经历",
        bullet_text: bulletText,
      });
      loadRevisionView(resume);
      notify(`模块已保存为 Resume v${resume.current_revision?.revision_no}`);
    } catch (e) {
      setRemoteError(e instanceof Error ? e.message : "模块添加失败");
    } finally {
      setSaving(false);
    }
  };
  const editResumeModule = async (block: ResumeBlock) => {
    if (!baseRevisionId) return;
    const company = window.prompt("公司、学校或项目名称", block.name)?.trim(),
      role = window.prompt("职位或角色", block.role)?.trim(),
      date = window.prompt("起止时间", block.date)?.trim();
    if (!company || !role) return;
    setSaving(true);
    try {
      const resume = await resumeApi.updateModule(
        routeResumeId,
        block.id,
        baseRevisionId,
        { company, role, date: date || null, section_title: block.section },
      );
      loadRevisionView(resume);
      notify("模块信息已保存");
    } catch (e) {
      setRemoteError(e instanceof Error ? e.message : "模块修改失败");
    } finally {
      setSaving(false);
    }
  };
  const removeResumeModule = async (block: ResumeBlock) => {
    if (
      !baseRevisionId ||
      !window.confirm(`确定从这份简历删除「${block.name}」吗？`)
    )
      return;
    setSaving(true);
    try {
      const resume = await resumeApi.deleteModule(
        routeResumeId,
        block.id,
        baseRevisionId,
      );
      loadRevisionView(resume);
      notify("模块已从当前简历删除");
    } catch (e) {
      setRemoteError(e instanceof Error ? e.message : "模块删除失败");
    } finally {
      setSaving(false);
    }
  };
  const confirmImportedContent = async () => {
    if (!baseRevisionId) return;
    setSaving(true);
    try {
      const resume = await resumeApi.confirmImport(
        routeResumeId,
        baseRevisionId,
      );
      loadRevisionView(resume);
      setValidationResult(null);
      notify("导入内容已确认，可以开始验证");
    } catch (e) {
      setRemoteError(e instanceof Error ? e.message : "导入内容确认失败");
    } finally {
      setSaving(false);
    }
  };
  const editBullet = async (id: string, text: string) => {
    const next = text.trim();
    const previous = resumeBullets.find((item) => item.id === id)?.text;
    if (!next || next === previous) return;
    setResumeBullets((items) =>
      items.map((item) =>
        item.id === id ? { ...item, text: next, status: "review" } : item,
      ),
    );
    if (isDemo || !baseRevisionId || id.startsWith("local-")) {
      setResumeBlocks((items) =>
        items.map((block) => ({
          ...block,
          bullets: block.bullets.map((item) =>
            item.id === id ? { ...item, text: next, status: "review" } : item,
          ),
        })),
      );
      notify("已创建新的要点版本（本地演示）");
      return;
    }
    try {
      const resume = await resumeApi.editBullet(
        routeResumeId,
        id,
        baseRevisionId,
        next,
      );
      setBaseRevisionId(
        resume.current_revision?.resume_revision_id ?? baseRevisionId,
      );
      setValidationResult(null);
      notify(
        `已创建 Bullet Version · Resume v${resume.current_revision?.revision_no ?? "新"}`,
      );
    } catch (error) {
      setResumeBullets((items) =>
        items.map((item) =>
          item.id === id ? { ...item, text: previous ?? item.text } : item,
        ),
      );
      setRemoteError(error instanceof Error ? error.message : "要点保存失败");
    }
  };
  const visibleBullets = useMemo(
    () =>
      resumeBullets.map((b) => {
        const change = changes.find(
          (c) => c.target === b.id && c.decision === "ACCEPTED",
        );
        return { ...b, text: change?.after ?? b.text };
      }),
    [changes, resumeBullets],
  );
  const exportRemote = async () => {
    if (!baseRevisionId || validationResult?.status !== "PASSED") {
      await runValidation();
      notify("请在验证通过后再次导出");
      return;
    }
    try {
      notify("PDF 正在生成…");
      const job = await resumeApi.startExport(
        routeResumeId,
        baseRevisionId,
        validationResult.resume_validation_id,
      );
      let state = job;
      for (
        let attempt = 0;
        attempt < 30 && !["SUCCEEDED", "FAILED"].includes(state.status);
        attempt++
      ) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        state = await resumeApi.asyncJob(job.async_job_id);
      }
      if (state.status !== "SUCCEEDED") throw new Error("PDF 导出任务未完成");
      const result = await resumeApi.exportResult(
        state.result_refs.resume_export_id,
      );
      const link = document.createElement("a");
      link.href = result.download_url;
      link.download = `${resumeName}.pdf`;
      link.click();
      notify("PDF 已生成并下载");
    } catch (error) {
      setRemoteError(error instanceof Error ? error.message : "PDF 导出失败");
    }
  };
  const exportResume = () => {
    if (!isDemo) {
      void exportRemote();
      return;
    }
    if (blocked) {
      setValidationOpen(true);
      notify("请先处理阻断问题");
      return;
    }
    const list = visibleBullets.map((item) => `<li>${item.text}</li>`).join("");
    const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>李雪-产品运营经理</title><style>body{font-family:'Noto Serif SC','Songti SC',serif;max-width:760px;margin:60px auto;color:#242724;line-height:1.7}h1{text-align:center;margin-bottom:0}header{text-align:center;border-bottom:2px solid #555;padding-bottom:18px}h2{font-size:18px;border-bottom:1px solid #777;padding-bottom:5px}small{color:#777}</style><body><header><h1>李雪</h1><div>产品运营｜增长运营</div><small>Shanghai · email@example.com · +86 138 **** 0000</small></header><h2>工作经历</h2><h3>EcoFlow</h3><small>产品运营 · 马来西亚｜2023.03 — 至今</small><ul>${list}</ul><h3>区域增长项目</h3><ul><li>协调马来西亚、新加坡及全球团队，推动区域发布计划按期落地。</li><li>建立活动复盘模板，统一跨市场核心指标定义。</li></ul><h2>教育经历</h2><h3>示例大学</h3><small>市场营销 · 学士｜2018 — 2022</small></body></html>`;
    const url = URL.createObjectURL(
      new Blob([html], { type: "text/html;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "李雪-产品运营经理.html";
    link.click();
    URL.revokeObjectURL(url);
    notify("简历已导出");
  };
  const saveRemote = async () => {
    if (isDemo) {
      setDirty(false);
      notify("演示修改已保存在当前页面");
      return;
    }
    if (!routeProposalId || !baseRevisionId) {
      notify("当前简历没有可提交的定制提案");
      return;
    }
    const decisions = changes
      .filter((item) => item.decision !== "PENDING")
      .map((item) => ({
        tailoring_change_id: item.id,
        decision: item.decision as "ACCEPTED" | "REJECTED",
        note: null,
      }));
    if (!decisions.length) {
      notify("没有待保存的决策");
      return;
    }
    setSaving(true);
    try {
      const revision = await resumeApi.applyProposal(
        routeProposalId,
        baseRevisionId,
        decisions,
      );
      setBaseRevisionId(revision.resume_revision_id);
      setDirty(false);
      notify(`已保存为简历版本 v${revision.revision_no}`);
    } catch (error) {
      setRemoteError(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };
  const runValidation = async () => {
    setValidationOpen(true);
    if (isDemo || blocked || !baseRevisionId) return;
    try {
      const result = await resumeApi.validate(routeResumeId, baseRevisionId);
      setValidationResult(result);
      notify(
        result.status === "PASSED" ? "后端验证通过" : "验证完成，请检查问题",
      );
    } catch (error) {
      setRemoteError(error instanceof Error ? error.message : "验证失败");
    }
  };
  const openHistory = async () => {
    setHistoryOpen(true);
    if (isDemo) {
      setRevisions([
        {
          revision_no: 1,
          is_current: true,
          freshness: "CURRENT",
          actor_type: "USER",
          change_summary: "演示基础简历",
          created_at: new Date().toISOString(),
          validation_count: 0,
        },
      ]);
      return;
    }
    try {
      const result = await resumeApi.revisions(routeResumeId);
      setRevisions(result.revisions);
    } catch (error) {
      setRemoteError(
        error instanceof Error ? error.message : "版本历史加载失败",
      );
    }
  };
  return (
    <div className="editor-shell">
      <nav className="side-nav">
        <div className="brand">职</div>
        <button onClick={() => (location.href = "/profile")}>
          <UserRound />
          <span>档案</span>
        </button>
        <button onClick={() => (location.href = "/experience-bank")}>
          <ShieldCheck />
          <span>经历</span>
        </button>
        <button onClick={() => (location.href = "/jobs")}>
          <BriefcaseBusiness />
          <span>职位</span>
        </button>
        <button
          className="nav-active"
          onClick={() => (location.href = "/resumes")}
        >
          <LayoutList />
          <span>简历</span>
        </button>
        <button onClick={() => (location.href = "/application-ready")}>
          <CheckCircle2 />
          <span>申请</span>
        </button>
        <div className="nav-bottom">
          <div className="avatar">LX</div>
        </div>
      </nav>
      <main className="editor-main">
        <header className="editor-header">
          <div className="editor-title">
            <button
              className="icon-button"
              aria-label="返回简历库"
              onClick={() => (location.href = "/resumes")}
            >
              <ArrowLeft />
            </button>
            <div>
              <span className="kicker">目标简历 {isDemo && "· 演示"}</span>
              <h1>{resumeName}</h1>
            </div>
            <button
              className={`saved ${dirty ? "unsaved" : ""}`}
              disabled={saving || !dirty}
              onClick={saveRemote}
            >
              <Check /> {saving ? "保存中…" : dirty ? "保存修改" : "已保存"}
            </button>
          </div>
          <div className="editor-tools">
            <button aria-label="撤销" disabled={!past.length} onClick={undo}>
              <Undo2 />
            </button>
            <button aria-label="重做" disabled={!future.length} onClick={redo}>
              <Redo2 />
            </button>
            <button aria-label="版本历史" onClick={openHistory}>
              <History />
            </button>
            <div className="zoom">
              <button onClick={() => setZoom((z) => Math.max(70, z - 10))}>
                <Minus />
              </button>
              <span>{zoom}%</span>
              <button onClick={() => setZoom((z) => Math.min(120, z + 10))}>
                <Plus />
              </button>
            </div>
            <span>2 页</span>
          </div>
          <div className="editor-actions">
            {importPending && (
              <button
                className="secondary"
                onClick={() => void confirmImportedContent()}
                disabled={saving}
              >
                <CheckCircle2 />
                确认导入内容
              </button>
            )}
            <button className="secondary" onClick={runValidation}>
              <FileCheck2 />
              验证
            </button>
            <button className="secondary" onClick={() => setPreviewOpen(true)}>
              <Eye />
              预览
            </button>
            <button
              className="primary"
              disabled={blocked > 0}
              title={blocked ? "存在未经证据支持的声明" : ""}
              onClick={exportResume}
            >
              <Download />
              导出
            </button>
          </div>
        </header>
        {remoteError && (
          <div className="error-banner">
            <CircleAlert />
            {remoteError}
            <button onClick={() => setRemoteError("")}>关闭</button>
          </div>
        )}
        <section className="editor-body">
          <aside className="outline-rail">
            <div className="rail-tabs">
              {["大纲", "内容库"].map((x) => (
                <button
                  className={railTab === x ? "active" : ""}
                  onClick={() => setRailTab(x)}
                  key={x}
                >
                  {x}
                </button>
              ))}
            </div>
            {railTab === "大纲" ? (
              <div className="outline">
                <div className="outline-section">
                  <div>
                    <ChevronDown />
                    <b>个人信息</b>
                  </div>
                  <Eye />
                </div>
                <div className="outline-section">
                  <div>
                    <ChevronDown />
                    <b>经历优先级</b>
                  </div>
                  <Eye />
                </div>
                {outlineItems.map((item, index) => (
                  <div
                    className={`outline-item ${index === 0 ? "selected" : ""}`}
                    key={item.id}
                  >
                    <GripVertical />
                    <div>
                      <strong>{item.name}</strong>
                      <span>{item.meta}</span>
                    </div>
                    <div className="priority-actions">
                      <button
                        disabled={index === 0 || saving}
                        aria-label={`提高 ${item.name} 的优先级`}
                        onClick={() => void reorderOutline(index, -1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        disabled={index === outlineItems.length - 1 || saving}
                        aria-label={`降低 ${item.name} 的优先级`}
                        onClick={() => void reorderOutline(index, 1)}
                      >
                        <ArrowDown />
                      </button>
                    </div>
                    {index === 0 && blocked > 0 && (
                      <span className="warn-dot">{blocked}</span>
                    )}
                  </div>
                ))}
                {!outlineItems.length && (
                  <div className="outline-empty">暂无结构化内容</div>
                )}
                <button className="add-section" onClick={addResumeModule}>
                  <Plus />
                  添加模块
                </button>
              </div>
            ) : (
              <div className="library">
                <div className="library-search">
                  <Search />
                  <input placeholder="搜索经历库" />
                </div>
                <span className="kicker">按岗位相关度排序</span>
                {["8.8 大促项目", "创作者运营"].map((name, index) => (
                  <button
                    key={name}
                    onClick={() => addLibraryItem(name)}
                    disabled={addedItems.includes(name)}
                  >
                    <strong>{name}</strong>
                    <small>
                      {index ? "事实 · 88% 相关" : "指标 · 项目 · 92% 相关"}
                    </small>
                    {addedItems.includes(name) ? <Check /> : <Plus />}
                  </button>
                ))}
              </div>
            )}
          </aside>
          <section className="canvas-wrap">
            <div
              className={`page-canvas ${density === "紧凑" ? "compact" : ""}`}
              style={{ transform: `scale(${zoom / 100})` }}
            >
              <header>
                <h1>李雪</h1>
                <p>{isDemo ? "产品运营｜增长运营" : resumeName}</p>
                <span>Shanghai · email@example.com · +86 138 **** 0000</span>
              </header>
              {!isDemo && resumeBlocks.length > 0 ? (
                resumeBlocks.map((block, index) => (
                  <section key={block.id} className="word-resume-block">
                    <h2>
                      {index === 0 ||
                      resumeBlocks[index - 1]?.section !== block.section
                        ? block.section
                        : ""}
                    </h2>
                    <div className="resume-item">
                      <div className="item-heading">
                        <div>
                          <h3>{block.name}</h3>
                          <p>{block.role}</p>
                        </div>
                        <div className="module-heading-actions">
                          <span>{block.date}</span>
                          <button onClick={() => void editResumeModule(block)}>
                            编辑
                          </button>
                          <button
                            onClick={() => void removeResumeModule(block)}
                          >
                            删除
                          </button>
                        </div>
                      </div>
                      <ul>
                        {block.bullets.map((b) => {
                          const visible =
                            visibleBullets.find((item) => item.id === b.id) ??
                            b;
                          return (
                            <li
                              key={b.id}
                              className={
                                current?.target === b.id ? "focused" : ""
                              }
                            >
                              <span
                                contentEditable
                                suppressContentEditableWarning
                                onBlur={(event) =>
                                  editBullet(
                                    b.id,
                                    event.currentTarget.textContent ?? b.text,
                                  )
                                }
                              >
                                {visible.text}
                              </span>
                              {visible.status === "verified" && <ShieldCheck />}
                              {visible.status === "review" && <CircleAlert />}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </section>
                ))
              ) : (
                <section>
                  <h2>{isDemo ? "工作经历" : "PDF 解析内容（待确认）"}</h2>
                  <div className="resume-item">
                    <div className="item-heading">
                      <div>
                        <h3>
                          {isDemo
                            ? "EcoFlow"
                            : (outlineItems[0]?.name ?? "待确认经历")}
                        </h3>
                        <p>
                          {isDemo
                            ? "产品运营 · 马来西亚"
                            : (outlineItems[0]?.meta ?? "请核对原始 PDF")}
                        </p>
                      </div>
                      <span>{isDemo ? "2023.03 — 至今" : "来自原始 PDF"}</span>
                    </div>
                    <ul>
                      {visibleBullets.map((b) => (
                        <li
                          key={b.id}
                          className={current?.target === b.id ? "focused" : ""}
                          onClick={() => {
                            const c = changes.find((x) => x.target === b.id);
                            if (c) {
                              setSelected(c.id);
                              setInspectorTab("修改");
                            }
                          }}
                        >
                          <span
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(event) =>
                              editBullet(
                                b.id,
                                event.currentTarget.textContent ?? b.text,
                              )
                            }
                          >
                            {b.text}
                          </span>
                          {b.status === "verified" && <ShieldCheck />}
                          {b.status === "review" && <CircleAlert />}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {isDemo && (
                    <div className="resume-item">
                      <div className="item-heading">
                        <div>
                          <h3>区域增长项目</h3>
                          <p>项目负责人 · 东南亚</p>
                        </div>
                        <span>2022.06 — 2023.02</span>
                      </div>
                      <ul>
                        <li>
                          <span>
                            协调马来西亚、新加坡及全球团队，推动区域发布计划按期落地。
                          </span>
                          <ShieldCheck />
                        </li>
                        <li>
                          <span>
                            建立活动复盘模板，统一跨市场核心指标定义。
                          </span>
                        </li>
                      </ul>
                    </div>
                  )}
                </section>
              )}
              {isDemo && (
                <section>
                  <h2>教育经历</h2>
                  <div className="item-heading">
                    <div>
                      <h3>示例大学</h3>
                      <p>市场营销 · 学士</p>
                    </div>
                    <span>2018 — 2022</span>
                  </div>
                </section>
              )}
            </div>
          </section>
          <aside className="inspector">
            <div className="inspector-tabs">
              {["修改", "证据", "匹配", "样式"].map((x) => (
                <button
                  className={inspectorTab === x ? "active" : ""}
                  onClick={() => setInspectorTab(x)}
                  key={x}
                >
                  {x}
                  {x === "修改" && pending > 0 && <span>{pending}</span>}
                </button>
              ))}
            </div>
            {inspectorTab === "修改" && (
              <>
                <div className="change-summary">
                  <div>
                    <b>{pending}</b>
                    <span>待处理</span>
                  </div>
                  <div>
                    <b>
                      {
                        changes.filter((c) => c.level === "REVIEW_REQUIRED")
                          .length
                      }
                    </b>
                    <span>需确认</span>
                  </div>
                  <div>
                    <b className="red">{blocked}</b>
                    <span>已阻止</span>
                  </div>
                </div>
                <button className="accept-safe" onClick={acceptSafe}>
                  <Check />
                  接受全部安全修改
                </button>
                <div className="change-list">
                  {changes.map((change) => (
                    <button
                      key={change.id}
                      className={`change-card ${selected === change.id ? "selected" : ""} ${change.decision.toLowerCase()}`}
                      onClick={() => setSelected(change.id)}
                    >
                      <div>
                        <span
                          className={`review-tag ${change.level.toLowerCase()}`}
                        >
                          {levelLabel[change.level]}
                        </span>
                        <small>{change.type}</small>
                      </div>
                      <p>{change.after}</p>
                      {change.decision !== "PENDING" && (
                        <b>
                          {change.decision === "ACCEPTED" ? "已接受" : "已拒绝"}
                        </b>
                      )}
                    </button>
                  ))}
                </div>
                {current && (
                  <div className="change-detail">
                    <span className="kicker">修改对比</span>
                    <div className="diff before">
                      <small>原文</small>
                      <p>{current.before}</p>
                    </div>
                    <div className="diff after">
                      <small>建议</small>
                      <p>{current.after}</p>
                    </div>
                    <p className="reason">{current.reason}</p>
                    <div className="change-actions">
                      {current.level !== "BLOCKED" ? (
                        <button
                          className="primary"
                          disabled={current.decision !== "PENDING"}
                          onClick={() => decide(current.id, "ACCEPTED")}
                        >
                          <Check />
                          接受
                        </button>
                      ) : (
                        <button className="blocked-button" disabled>
                          <X />
                          缺少证据，无法接受
                        </button>
                      )}
                      <button
                        className="secondary"
                        disabled={current.decision !== "PENDING"}
                        onClick={() => decide(current.id, "REJECTED")}
                      >
                        拒绝
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
            {inspectorTab === "证据" && (
              <div className="inspector-content">
                <ShieldCheck />
                <h3>支持当前修改的证据</h3>
                {current?.evidence.length ? (
                  current.evidence.map((x) => (
                    <button
                      className="source-row"
                      key={x}
                      onClick={() => notify(`已定位证据「${x}」`)}
                    >
                      <div>
                        <b>{x}</b>
                        <span>已验证 · 经历库</span>
                      </div>
                      <ChevronRight />
                    </button>
                  ))
                ) : (
                  <div className="blocked-note">
                    <CircleAlert />
                    <b>没有支持证据</b>
                    <p>此声明不能被接受，也不能进入可导出的简历版本。</p>
                  </div>
                )}
              </div>
            )}
            {inspectorTab === "匹配" && (
              <div className="inspector-content">
                <Sparkles />
                <h3>覆盖的岗位要求</h3>
                <div className="source-row">
                  <div>
                    <b>跨职能产品运营</b>
                    <span>关键要求 · 权重 30%</span>
                  </div>
                  <Check />
                </div>
                <div className="blocked-note">
                  <CircleAlert />
                  <b>SQL 仍是能力缺口</b>
                  <p>真实缺口不会阻止继续申请。</p>
                </div>
              </div>
            )}
            {inspectorTab === "样式" && (
              <div className="inspector-content">
                <h3>简历样式</h3>
                <label>
                  模板
                  <select
                    onChange={(event) =>
                      notify(`已切换为「${event.target.value}」模板`)
                    }
                  >
                    <option>清晰专业</option>
                    <option>经典简洁</option>
                  </select>
                </label>
                <label>
                  内容密度
                  <select
                    value={density}
                    onChange={(event) => setDensity(event.target.value)}
                  >
                    <option>标准</option>
                    <option>紧凑</option>
                  </select>
                </label>
                <label>
                  目标页数
                  <select
                    onChange={(event) =>
                      notify(`目标页数已设为 ${event.target.value}`)
                    }
                  >
                    <option>2 页</option>
                    <option>1 页</option>
                  </select>
                </label>
              </div>
            )}
          </aside>
        </section>
        {validationOpen && (
          <div className={`validation-tray ${blocked ? "" : "passed"}`}>
            <div>
              <span className="kicker">验证结果</span>
              <h2>
                {blocked
                  ? `发现 ${blocked} 项阻断问题`
                  : validationResult?.status === "PENDING"
                    ? "验证完成，仍有内容需要确认"
                    : "验证通过，可以导出"}
              </h2>
            </div>
            {blocked ? (
              <button
                className="validation-issue"
                onClick={() => {
                  const blockedChange = changes.find(
                    (item) =>
                      item.level === "BLOCKED" && item.decision !== "REJECTED",
                  );
                  if (blockedChange) setSelected(blockedChange.id);
                  setInspectorTab("修改");
                  setValidationOpen(false);
                }}
              >
                <CircleAlert />
                <div>
                  <b>存在没有证据支持的声明</b>
                  <span>必须拒绝、删除或补充真实证据后才能导出</span>
                </div>
                <ChevronRight />
              </button>
            ) : (
              <div className="validation-success">
                <ShieldCheck />
                <div>
                  <b>所有可导出内容均有证据支持</b>
                  <span>
                    {validationResult?.resume_validation_id
                      ? `验证记录 ${validationResult.resume_validation_id.slice(0, 8)} · 已写入审计日志`
                      : "真实能力缺口不会阻止导出"}
                  </span>
                </div>
              </div>
            )}
            <button
              className="icon-button"
              aria-label="关闭验证结果"
              onClick={() => setValidationOpen(false)}
            >
              <X />
            </button>
          </div>
        )}
        {previewOpen && (
          <div
            className="preview-overlay"
            onClick={() => setPreviewOpen(false)}
          >
            <div
              className="preview-dialog"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="preview-bar">
                <div>
                  <span className="kicker">导出预览</span>
                  <h2>李雪｜产品运营经理</h2>
                </div>
                <button
                  className="icon-button"
                  aria-label="关闭预览"
                  onClick={() => setPreviewOpen(false)}
                >
                  <X />
                </button>
              </div>
              <div className="preview-paper">
                <h1>李雪</h1>
                <p>产品运营｜增长运营</p>
                <h2>工作经历</h2>
                <h3>EcoFlow</h3>
                <ul>
                  {visibleBullets.map((item) => (
                    <li key={item.id}>{item.text}</li>
                  ))}
                </ul>
                <h3>区域增长项目</h3>
                <ul>
                  <li>
                    协调马来西亚、新加坡及全球团队，推动区域发布计划按期落地。
                  </li>
                  <li>建立活动复盘模板，统一跨市场核心指标定义。</li>
                </ul>
                <h2>教育经历</h2>
                <p>示例大学 · 市场营销 · 学士</p>
              </div>
              <div className="preview-actions">
                <button
                  className="secondary"
                  onClick={() => setPreviewOpen(false)}
                >
                  返回编辑
                </button>
                <button
                  className="primary"
                  disabled={blocked > 0}
                  onClick={exportResume}
                >
                  <Download />
                  导出当前版本
                </button>
              </div>
            </div>
          </div>
        )}
        {historyOpen && (
          <div
            className="preview-overlay"
            onClick={() => setHistoryOpen(false)}
          >
            <aside
              className="history-dialog"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="preview-bar">
                <div>
                  <span className="kicker">不可变版本记录</span>
                  <h2>版本历史</h2>
                </div>
                <button
                  className="icon-button"
                  aria-label="关闭版本历史"
                  onClick={() => setHistoryOpen(false)}
                >
                  <X />
                </button>
              </div>
              <div className="history-list">
                {revisions.length ? (
                  revisions.map((item) => (
                    <article
                      className={item.is_current ? "current" : ""}
                      key={item.resume_revision_id ?? item.revision_no}
                    >
                      <div className="history-node">
                        <span>v{item.revision_no}</span>
                        <i />
                      </div>
                      <div>
                        <div className="history-heading">
                          <b>{item.change_summary ?? "简历更新"}</b>
                          {item.is_current && <em>当前版本</em>}
                        </div>
                        <p>
                          {item.actor_type === "AI" ? "AI 生成" : "用户操作"} ·{" "}
                          {new Date(item.created_at).toLocaleString("zh-CN")}
                        </p>
                        <small>
                          {item.freshness}
                          {item.source_proposal_revision_id
                            ? " · 来自定制提案"
                            : ""}
                          {item.validation_count
                            ? ` · ${item.validation_count} 次验证`
                            : ""}
                        </small>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="history-empty">正在读取版本记录…</div>
                )}
              </div>
              <footer>
                <ShieldCheck /> 历史版本只读保留，撤销操作也会创建新的补偿版本。
              </footer>
            </aside>
          </div>
        )}
        {toast && (
          <div className="toast">
            <Check />
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}
