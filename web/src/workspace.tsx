import {
  useEffect,
  useMemo,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  FileText,
  LoaderCircle,
  MoreHorizontal,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import { api } from "./api";
import { demoAnalysis, demoJob, demoMatch, evidenceLabels } from "./demo";

type Requirement = (typeof demoAnalysis.requirements)[number];
type Match = (typeof demoMatch.requirement_matches)[number];
const pct = (value: number) => `${Math.round(value * 100)}%`;
const priorityLabel: Record<string, string> = {
  CRITICAL: "关键要求",
  IMPORTANT: "重要要求",
  SUPPORTING: "补充要求",
};
const categoryLabel: Record<string, string> = {
  RESPONSIBILITY: "岗位职责",
  MUST_HAVE: "必须具备",
  NICE_TO_HAVE: "加分项",
};
const strengthLabel: Record<string, string> = {
  STRONG: "强匹配",
  PARTIAL: "部分匹配",
  UNSUPPORTED: "暂无支持",
};
const evidenceTypeLabel: Record<string, string> = {
  FACT: "事实",
  METRIC: "指标",
  PROJECT: "项目",
  SKILL: "技能",
};
const jobId =
  location.pathname.match(/\/jobs\/([^/]+)\/workspace/)?.[1] ?? "demo";

export function JDWorkspace() {
  const isDemo = jobId === "demo";
  const [job, setJob] = useState<any>(isDemo ? demoJob : null);
  const [analysis, setAnalysis] = useState<any>(isDemo ? demoAnalysis : null);
  const [match, setMatch] = useState<any>(isDemo ? demoMatch : null);
  const [selected, setSelected] = useState(
    new URLSearchParams(location.search).get("requirement") ?? "r1",
  );
  const [tab, setTab] = useState("Requirements");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paneWidths, setPaneWidths] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("jd_workspace_panes") ?? "") as {
        left: number;
        right: number;
      };
    } catch {
      return { left: 280, right: 300 };
    }
  });
  const [modal, setModal] = useState<
    null | "edit" | "more" | "resume" | "tailor" | "evidence" | "search"
  >(null);
  const [toast, setToast] = useState("");
  const [gapMarked, setGapMarked] = useState(false);
  const [sourceUrl, setSourceUrl] = useState(
    isDemo
      ? (demoJob.source_url ??
          localStorage.getItem("demo_job_source_url") ??
          "")
      : "",
  );
  const [draft, setDraft] = useState(() => ({ ...demoJob }));
  const [selectedEvidence, setSelectedEvidence] = useState<any>(null);
  useEffect(() => {
    if (isDemo) return;
    Promise.all([
      api(`/api/jobs/${jobId}`),
      api(`/api/jobs/${jobId}/analyses/latest`).catch(() => null),
      api(`/api/jobs/${jobId}/matches/latest`).catch(() => null),
    ])
      .then(([j, a, m]) => {
        setJob(j);
        setDraft({ ...j });
        setSourceUrl(j.source_url ?? "");
        setAnalysis(a);
        setMatch(m);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "无法加载工作区"),
      );
  }, []);
  const selectedRequirement =
    analysis?.requirements.find(
      (item: Requirement) => item.requirement_id === selected,
    ) ?? analysis?.requirements[0];
  const selectedMatch = match?.requirement_matches.find(
    (item: Match) =>
      item.requirement_id === selectedRequirement?.requirement_id,
  );
  const counts = useMemo(
    () => ({
      strong:
        match?.requirement_matches.filter((x: Match) => x.strength === "STRONG")
          .length ?? 0,
      partial:
        match?.requirement_matches.filter(
          (x: Match) => x.strength === "PARTIAL",
        ).length ?? 0,
      gap:
        match?.requirement_matches.filter(
          (x: Match) => x.strength === "UNSUPPORTED",
        ).length ?? 0,
    }),
    [match],
  );
  const selectRequirement = (id: string) => {
    setSelected(id);
    history.replaceState(null, "", `${location.pathname}?requirement=${id}`);
  };
  const startResize =
    (side: "left" | "right") => (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startX = event.clientX;
      const initial = paneWidths[side];
      document.body.classList.add("resizing");
      const move = (pointer: PointerEvent) => {
        const delta = pointer.clientX - startX;
        const next = side === "left" ? initial + delta : initial - delta;
        const limits = side === "left" ? [230, 480] : [270, 440];
        setPaneWidths((current) => ({
          ...current,
          [side]: Math.max(limits[0], Math.min(limits[1], next)),
        }));
      };
      const stop = () => {
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", stop);
        document.body.classList.remove("resizing");
      };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", stop);
    };
  useEffect(() => {
    localStorage.setItem("jd_workspace_panes", JSON.stringify(paneWidths));
  }, [paneWidths]);
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  };
  const primary = async () => {
    if (match) {
      setModal("tailor");
      return;
    }
    if (isDemo) {
      setBusy(true);
      window.setTimeout(() => {
        setBusy(false);
        notify(analysis ? "经历匹配已完成" : "职位分析已完成");
      }, 900);
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (!analysis)
        await api(`/api/jobs/${jobId}/analyses`, {
          method: "POST",
          body: JSON.stringify({
            job_version: job.revision_no,
            language: "zh-CN",
            force: false,
          }),
        });
      else if (!match) throw new Error("请先选择职业数据版本，再开始匹配。");
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败");
    } finally {
      setBusy(false);
    }
  };
  const saveJobEdit = async () => {
    if (isDemo) {
      setJob({ ...job, ...draft });
      setModal(null);
      notify("演示修改已保存");
      return;
    }
    setBusy(true);
    try {
      const updated = await api<any>(`/api/jobs/${jobId}`, {
        method: "PATCH",
        body: JSON.stringify({
          expected_version: job.revision_no,
          company: draft.company,
          position: draft.position,
          location: draft.location_text ?? null,
          source: draft.source_platform ?? null,
          url: draft.source_url ?? null,
          jd_raw: draft.jd_raw,
          language: draft.language ?? "zh-CN",
        }),
      });
      setJob(updated);
      setDraft({ ...updated });
      setAnalysis(null);
      setMatch(null);
      setModal(null);
      notify("职位已保存，旧分析已标记为过期");
    } catch (e) {
      setError(e instanceof Error ? e.message : "职位保存失败");
    } finally {
      setBusy(false);
    }
  };
  const duplicateCurrentJob = async () => {
    if (isDemo) {
      notify("演示岗位不能复制");
      return;
    }
    setBusy(true);
    try {
      const copy = await api<any>(`/api/jobs/${jobId}/duplicate`, {
        method: "POST",
      });
      location.href = `/jobs/${copy.job_id}/workspace`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "职位复制失败");
    } finally {
      setBusy(false);
    }
  };
  const archiveCurrentJob = async () => {
    if (isDemo) {
      notify("演示岗位不能归档");
      return;
    }
    if (!window.confirm("确定归档这个职位吗？")) return;
    setBusy(true);
    try {
      await api(`/api/jobs/${jobId}`, { method: "DELETE" });
      location.href = "/jobs";
    } catch (e) {
      setError(e instanceof Error ? e.message : "职位归档失败");
    } finally {
      setBusy(false);
    }
  };
  const handleWorkspaceClick = (event: ReactPointerEvent<HTMLElement>) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button) return;
    if (button.textContent?.trim() === "编辑") {
      setDraft({ ...job });
      setModal("edit");
    } else if (button.classList.contains("evidence-card")) {
      const found = Object.values(evidenceLabels).find((item) =>
        button.textContent?.includes(item.title),
      );
      setSelectedEvidence(found);
      setModal("evidence");
    } else if (button.textContent?.includes("搜索经历库")) setModal("search");
    else if (button.textContent?.includes("标记为真实能力缺口")) {
      setGapMarked(true);
      notify("已标记为真实能力缺口，不会阻止定制简历");
    }
  };
  if (!job)
    return (
      <div className="page-message">
        <LoaderCircle className="spin" /> 正在加载工作区…
        {error && <p>{error}</p>}
      </div>
    );
  return (
    <div className="app-shell">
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
        <button
          className="nav-active"
          onClick={() => (location.href = "/jobs")}
        >
          <BriefcaseBusiness />
          <span>职位</span>
        </button>
        <button onClick={() => (location.href = "/resumes")}>
          <FileText />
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
      <main className="main">
        <header className="topbar">
          <div className="title-side">
            <button
              className="icon-button"
              aria-label="返回"
              onClick={() => (location.href = "/jobs")}
            >
              <ArrowLeft />
            </button>
            <div>
              <div className="eyebrow">
                职位工作区 {isDemo && <span className="demo-badge">演示</span>}
              </div>
              <h1>{job.position}</h1>
              <p>
                {job.company} <span>·</span> {job.location_text ?? "地点未设置"}{" "}
                <span>·</span> {job.source_platform ?? "手动创建"}
              </p>
            </div>
          </div>
          <div className="top-actions">
            <button
              className="secondary jd-anchor-button"
              onClick={() =>
                document
                  .querySelector(".source-panel")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              <FileText />
              岗位 JD
            </button>
            <label className="job-source-control">
              <input
                type="url"
                aria-label="岗位原链接"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                onBlur={async () => {
                  try {
                    if (isDemo)
                      localStorage.setItem("demo_job_source_url", sourceUrl);
                    else {
                      const updated = await api<any>(
                        `/api/jobs/${jobId}/source`,
                        {
                          method: "PATCH",
                          body: JSON.stringify({
                            source_url: sourceUrl || null,
                          }),
                        },
                      );
                      setJob(updated);
                    }
                    setJob((current: any) => ({
                      ...current,
                      source_url: sourceUrl || null,
                    }));
                    notify(sourceUrl ? "岗位原链接已保存" : "岗位原链接已清空");
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : "岗位原链接保存失败",
                    );
                  }
                }}
                placeholder="输入岗位原链接"
              />
              {sourceUrl && (
                <a href={sourceUrl} target="_blank" title="打开原岗位">
                  <ArrowUpRight />
                </a>
              )}
            </label>
            <span className="fresh">
              <i /> 当前版本
            </span>
            <button
              className="icon-button"
              aria-label="更多操作"
              onClick={() => setModal("more")}
            >
              <MoreHorizontal />
            </button>
            <button className="primary" onClick={primary} disabled={busy}>
              {busy ? <LoaderCircle className="spin" /> : <Sparkles />}
              {match ? "定制简历" : analysis ? "匹配我的经历" : "分析职位描述"}
            </button>
          </div>
        </header>
        <div className="stepper">
          <div className="done">
            <span>
              <Check />
            </span>
            职位描述
          </div>
          <i />
          <div className={match ? "done" : "active"}>
            <span>{match ? <Check /> : "2"}</span>经历匹配
          </div>
          <i />
          <div>
            <span>3</span>简历
          </div>
          <i />
          <div>
            <span>4</span>申请
          </div>
        </div>
        {error && (
          <div className="error-banner">
            <CircleAlert />
            {error}
            <button onClick={() => setError("")}>关闭</button>
          </div>
        )}
        <section
          className="workspace"
          onClick={handleWorkspaceClick}
          style={
            {
              "--left-pane": `${paneWidths.left}px`,
              "--right-pane": `${paneWidths.right}px`,
            } as any
          }
        >
          <div
            className="pane-resizer left-resizer"
            role="separator"
            aria-label="调整职位描述栏宽度"
            aria-orientation="vertical"
            onPointerDown={startResize("left")}
          >
            <i />
          </div>
          <div
            className="pane-resizer right-resizer"
            role="separator"
            aria-label="调整证据栏宽度"
            aria-orientation="vertical"
            onPointerDown={startResize("right")}
          >
            <i />
          </div>
          <aside className="source-panel" id="job-jd">
            <div className="panel-heading">
              <div>
                <span className="kicker">原始信息</span>
                <h2>职位描述</h2>
              </div>
              <button>编辑</button>
            </div>
            <div className="source-meta">
              <label>
                公司<strong>{job.company}</strong>
              </label>
              <label>
                岗位<strong>{job.position}</strong>
              </label>
            </div>
            <article className="jd-text">
              {job.jd_raw.split("\n").map((line: string, index: number) => (
                <p
                  key={index}
                  className={
                    selectedRequirement?.source_span_start && index === 2
                      ? "highlight"
                      : ""
                  }
                >
                  {line || " "}
                </p>
              ))}
            </article>
          </aside>
          <section className="requirements-panel">
            <div className="tabs">
              {["Requirements", "Keywords", "Role profile"].map((name) => (
                <button
                  key={name}
                  className={tab === name ? "selected" : ""}
                  onClick={() => setTab(name)}
                >
                  {
                    {
                      Requirements: "岗位要求",
                      Keywords: "关键词",
                      "Role profile": "岗位画像",
                    }[name]
                  }
                  {name === "Requirements" && (
                    <span>{analysis?.requirements.length ?? 0}</span>
                  )}
                </button>
              ))}
            </div>
            {tab === "Requirements" && (
              <div className="requirement-list">
                {["CRITICAL", "IMPORTANT", "SUPPORTING"].map((priority) => (
                  <div key={priority} className="group">
                    <div className="group-title">
                      <span>{priorityLabel[priority]}</span>
                      <small>
                        {
                          analysis?.requirements.filter(
                            (r: Requirement) => r.priority === priority,
                          ).length
                        }
                      </small>
                      <i />
                    </div>
                    {analysis?.requirements
                      .filter((r: Requirement) => r.priority === priority)
                      .map((r: Requirement) => {
                        const m = match?.requirement_matches.find(
                          (x: Match) => x.requirement_id === r.requirement_id,
                        );
                        return (
                          <button
                            key={r.requirement_id}
                            className={`requirement-card ${selectedRequirement?.requirement_id === r.requirement_id ? "selected" : ""}`}
                            onClick={() => selectRequirement(r.requirement_id)}
                          >
                            <div className="card-top">
                              <span className="type">
                                {categoryLabel[r.category]}
                              </span>
                              <span
                                className={`match ${m?.strength?.toLowerCase() ?? "pending"}`}
                              >
                                {m ? strengthLabel[m.strength] : "尚未匹配"}
                              </span>
                            </div>
                            <h3>{r.text}</h3>
                            <div className="chips">
                              {[...r.skills, ...r.tools].map((x) => (
                                <span key={x}>{x}</span>
                              ))}
                            </div>
                            <footer>
                              <span>权重 {pct(r.weight)}</span>
                              <span>
                                {m?.evidence.length ?? 0} 条证据{" "}
                                <ChevronRight />
                              </span>
                            </footer>
                          </button>
                        );
                      })}
                  </div>
                ))}
              </div>
            )}
            {tab === "Keywords" && (
              <div className="tab-empty">
                <Search />
                <h3>岗位关键词</h3>
                <div className="keyword-cloud">
                  {analysis?.keywords.map((x: string) => (
                    <span key={x}>{x}</span>
                  ))}
                </div>
              </div>
            )}
            {tab === "Role profile" && (
              <div className="tab-empty">
                <BriefcaseBusiness />
                <h3>{analysis?.role_archetype ?? "产品运营"}</h3>
                <p>
                  {analysis?.summary ??
                    "一个聚焦产品发布、数据分析和区域执行的跨职能运营岗位。"}
                </p>
              </div>
            )}
          </section>
          <aside className="evidence-panel">
            <div className="coverage">
              <div>
                <span className="kicker">证据覆盖率</span>
                <strong>
                  {match ? pct(match.metrics.evidence_coverage) : "—"}
                </strong>
              </div>
              <div
                className="ring"
                style={
                  {
                    "--score": `${(match?.metrics.evidence_coverage ?? 0) * 360}deg`,
                  } as any
                }
              >
                <span>
                  {match ? pct(match.metrics.evidence_coverage) : "—"}
                </span>
              </div>
            </div>
            <div className="metrics">
              <div>
                <span>证据强度</span>
                <b>{match ? pct(match.metrics.evidence_strength) : "—"}</b>
              </div>
              <div>
                <span>简历匹配度</span>
                <b>{match ? pct(match.metrics.resume_alignment) : "—"}</b>
              </div>
            </div>
            <div className="match-counts">
              <span>
                <i className="strong" />
                {counts.strong} 项强匹配
              </span>
              <span>
                <i className="partial" />
                {counts.partial} 项部分匹配
              </span>
              <span>
                <i className="gap" />
                {counts.gap} 项缺口
              </span>
            </div>
            <div className="evidence-title">
              <span className="kicker">当前选中的岗位要求</span>
              <h2>{selectedRequirement?.text}</h2>
              <p>
                {selectedMatch?.explanation ??
                  "匹配个人经历后，可查看有来源依据的支持证据。"}
              </p>
            </div>
            <div className="evidence-list">
              {selectedMatch?.evidence.length ? (
                selectedMatch.evidence.map((ref: any) => {
                  const item = evidenceLabels[ref.id];
                  return (
                    <button className="evidence-card" key={ref.id}>
                      <div className="evidence-icon">
                        {evidenceTypeLabel[ref.type]?.[0] ?? ref.type[0]}
                      </div>
                      <div>
                        <div>
                          <span>{evidenceTypeLabel[ref.type] ?? ref.type}</span>
                          {item?.verified && (
                            <small>
                              <Check /> 已验证
                            </small>
                          )}
                        </div>
                        <h3>
                          {item?.title ??
                            `${evidenceTypeLabel[ref.type] ?? ref.type}证据`}
                        </h3>
                        <p>{item?.org ?? ref.id}</p>
                        <blockquote>
                          {item?.excerpt ??
                            "打开证据，查看完整来源和关联经历。"}
                        </blockquote>
                      </div>
                      <ChevronRight />
                    </button>
                  );
                })
              ) : (
                <div className="gap-state">
                  <CircleAlert />
                  <h3>真实证据缺口</h3>
                  <p>
                    目前没有经过验证的证据支持这项要求。仍可继续定制简历，但不会添加未经支持的能力声明。
                  </p>
                  <button>搜索经历库</button>
                  <button className="text-button">标记为真实能力缺口</button>
                </div>
              )}
            </div>
          </aside>
        </section>
        {match && (
          <footer className="action-footer">
            <div>
              <span>
                已选择{" "}
                <b>
                  {
                    match.requirement_matches.flatMap((x: Match) => x.evidence)
                      .length
                  }
                </b>{" "}
                条证据
              </span>
              <span className="warning">
                <CircleAlert />{" "}
                {gapMarked ? "缺口已确认" : `${counts.gap} 项未解决缺口`}
              </span>
            </div>
            <div>
              <button className="secondary" onClick={() => setModal("resume")}>
                选择基础简历
              </button>
              <button className="primary" onClick={primary}>
                <Sparkles />
                定制简历
              </button>
            </div>
          </footer>
        )}
        {toast && (
          <div className="toast">
            <Check />
            {toast}
          </div>
        )}
        {modal && (
          <div
            className="modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setModal(null);
            }}
          >
            <section className="modal" role="dialog" aria-modal="true">
              <button
                className="modal-close"
                aria-label="关闭"
                onClick={() => setModal(null)}
              >
                ×
              </button>
              {modal === "edit" && (
                <>
                  <span className="kicker">编辑职位</span>
                  <h2>修改职位信息</h2>
                  <p className="modal-note">
                    保存职位描述后，当前分析与匹配结果会被标记为过期。
                  </p>
                  <label>
                    公司
                    <input
                      value={draft.company}
                      onChange={(e) =>
                        setDraft({ ...draft, company: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    岗位
                    <input
                      value={draft.position}
                      onChange={(e) =>
                        setDraft({ ...draft, position: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    职位描述
                    <textarea
                      rows={9}
                      value={draft.jd_raw}
                      onChange={(e) =>
                        setDraft({ ...draft, jd_raw: e.target.value })
                      }
                    />
                  </label>
                  <div className="modal-actions">
                    <button
                      className="secondary"
                      onClick={() => setModal(null)}
                    >
                      取消
                    </button>
                    <button
                      className="primary"
                      onClick={() => void saveJobEdit()}
                    >
                      保存修改
                    </button>
                  </div>
                </>
              )}
              {modal === "more" && (
                <>
                  <span className="kicker">职位操作</span>
                  <h2>更多操作</h2>
                  <div className="menu-list">
                    <button
                      onClick={() => {
                        setModal("edit");
                      }}
                    >
                      编辑职位
                    </button>
                    <button onClick={() => void duplicateCurrentJob()}>
                      复制职位
                    </button>
                    <button onClick={() => void archiveCurrentJob()}>
                      归档职位
                    </button>
                  </div>
                </>
              )}
              {modal === "resume" && (
                <>
                  <span className="kicker">基础简历</span>
                  <h2>选择用于定制的简历</h2>
                  <button className="resume-option selected">
                    <div>
                      <strong>产品运营基础简历</strong>
                      <span>中文 · 2 页 · 最近更新</span>
                    </div>
                    <Check />
                  </button>
                  <button className="resume-option">
                    <div>
                      <strong>增长运营基础简历</strong>
                      <span>中文 · 1 页</span>
                    </div>
                  </button>
                  <div className="modal-actions">
                    <button
                      className="secondary"
                      onClick={() => setModal(null)}
                    >
                      取消
                    </button>
                    <button
                      className="primary"
                      onClick={() => {
                        setModal(null);
                        notify("已选择“产品运营基础简历”");
                      }}
                    >
                      确认选择
                    </button>
                  </div>
                </>
              )}
              {modal === "tailor" && (
                <>
                  <span className="kicker">定制前检查</span>
                  <h2>为“{job.position}”定制简历</h2>
                  <div className="preflight">
                    <div>
                      <span>分析版本</span>
                      <b>当前版本</b>
                    </div>
                    <div>
                      <span>证据覆盖率</span>
                      <b>{pct(match.metrics.evidence_coverage)}</b>
                    </div>
                    <div>
                      <span>真实能力缺口</span>
                      <b className="amber">{counts.gap} 项，不阻止继续</b>
                    </div>
                    <div>
                      <span>目标长度</span>
                      <b>2 页 · 中文</b>
                    </div>
                  </div>
                  <p className="modal-note">
                    <CircleAlert /> 系统不会为 SQL 缺口添加未经证据支持的声明。
                  </p>
                  <div className="modal-actions">
                    <button
                      className="secondary"
                      onClick={() => setModal("resume")}
                    >
                      更换基础简历
                    </button>
                    <button
                      className="primary"
                      onClick={() => {
                        location.href =
                          "/resumes/00000000-0000-4000-8000-000000000007/editor?proposal=00000000-0000-4000-8000-000000000010";
                      }}
                    >
                      <Sparkles />
                      开始定制
                    </button>
                  </div>
                </>
              )}
              {modal === "evidence" && (
                <>
                  <span className="kicker">证据来源</span>
                  <h2>{selectedEvidence?.title ?? "证据详情"}</h2>
                  <p>{selectedEvidence?.org}</p>
                  <blockquote className="evidence-detail">
                    {selectedEvidence?.excerpt}
                  </blockquote>
                  <div className="verified-row">
                    <Check /> 已验证 · 来源于经历库
                  </div>
                  <div className="modal-actions">
                    <button className="primary" onClick={() => setModal(null)}>
                      完成查看
                    </button>
                  </div>
                </>
              )}
              {modal === "search" && (
                <>
                  <span className="kicker">经历库</span>
                  <h2>搜索可支持该要求的经历</h2>
                  <div className="search-box">
                    <Search />
                    <input autoFocus placeholder="搜索项目、事实、指标或技能" />
                  </div>
                  <div className="empty-search">
                    <Search />
                    <p>当前没有找到经过验证的 SQL 使用证据。</p>
                    <small>
                      你可以前往经历库补充真实经历；系统不会替你生成证据。
                    </small>
                  </div>
                  <div className="modal-actions">
                    <button
                      className="secondary"
                      onClick={() => setModal(null)}
                    >
                      关闭
                    </button>
                    <button
                      className="primary"
                      onClick={() => {
                        setModal(null);
                        notify("经历库页面将在后续里程碑接通");
                      }}
                    >
                      前往经历库
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
