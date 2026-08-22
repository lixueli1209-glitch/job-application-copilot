import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  FileText,
  FolderKanban,
  LoaderCircle,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { api } from "./api";

const labels: any = {
  WORK: "工作经历",
  INTERNSHIP: "实习经历",
  PROJECT: "项目经验",
  CAMPUS: "校园经历",
  RESEARCH: "研究经历",
  VOLUNTEER: "志愿经历",
  COMPETITION: "竞赛经历",
};
const period = (x: any) =>
  `${String(x.start_date ?? "未填写").slice(0, 7)} — ${x.is_current ? "至今" : String(x.end_date ?? "至今").slice(0, 7)}`;
export function ExperienceBank() {
  const [data, setData] = useState<any>({ experiences: [], summary: {} }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [type, setType] = useState("ALL"),
    [selected, setSelected] = useState("");
  useEffect(() => {
    api<any>("/api/experience-bank")
      .then((d) => {
        setData(d);
        setSelected(d.experiences[0]?.experience_id ?? "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "无法加载经历库"))
      .finally(() => setLoading(false));
  }, []);
  const rows = useMemo(
    () =>
      data.experiences.filter(
        (x: any) =>
          (type === "ALL" || x.experience_type === type) &&
          `${x.organization} ${x.position} ${x.summary}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [data, type, query],
  );
  const current =
    data.experiences.find((x: any) => x.experience_id === selected) ?? rows[0];
  if (loading)
    return (
      <div className="page-message">
        <LoaderCircle className="spin" /> 正在加载经历库…
      </div>
    );
  return (
    <div className="library-shell">
      <Side active="experience" />
      <main className="library-main">
        <header className="library-header">
          <div>
            <span className="kicker">事实与证据中心</span>
            <h1>Experience Bank</h1>
            <p>所有简历表达都从这里引用真实经历、事实和指标。</p>
          </div>
          <button
            className="primary"
            onClick={() => (location.href = "/profile#工作经历")}
          >
            <Plus />
            添加经历
          </button>
        </header>
        {error && (
          <div className="error-banner">
            <CircleAlert />
            {error}
          </div>
        )}
        <section className="stat-strip">
          <div>
            <span>经历总数</span>
            <b>{data.summary.total ?? 0}</b>
          </div>
          <div>
            <span>已验证经历</span>
            <b>{data.summary.verified ?? 0}</b>
          </div>
          <div>
            <span>事实证据</span>
            <b>{data.summary.facts ?? 0}</b>
          </div>
          <div>
            <span>量化指标</span>
            <b>{data.summary.metrics ?? 0}</b>
          </div>
        </section>
        <div className="bank-layout">
          <section className="bank-list">
            <div className="bank-tools">
              <label>
                <Search />
                <input
                  placeholder="搜索公司、职位或职责"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="ALL">全部类型</option>
                {Object.entries(labels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {String(v)}
                  </option>
                ))}
              </select>
            </div>
            {rows.map((x: any) => (
              <button
                key={x.experience_id}
                className={`bank-row ${current?.experience_id === x.experience_id ? "selected" : ""}`}
                onClick={() => setSelected(x.experience_id)}
              >
                <span className="bank-icon">
                  {x.experience_type === "PROJECT" ? (
                    <FolderKanban />
                  ) : (
                    <BriefcaseBusiness />
                  )}
                </span>
                <div>
                  <small>
                    {labels[x.experience_type] ?? x.experience_type}
                  </small>
                  <h3>{x.position}</h3>
                  <p>
                    {x.organization} · {period(x)}
                  </p>
                  <footer>
                    <span>{x.fact_count} 条事实</span>
                    <span>{x.metric_count} 项指标</span>
                    {x.verification_state === "VERIFIED" && (
                      <em>
                        <CheckCircle2 />
                        已验证
                      </em>
                    )}
                  </footer>
                </div>
                <ChevronRight />
              </button>
            ))}
            {!rows.length && (
              <div className="empty-bank">没有符合筛选条件的经历</div>
            )}
          </section>
          <aside className="evidence-detail-panel">
            {current ? (
              <>
                <div className="detail-head">
                  <span className="kicker">经历详情</span>
                  <h2>{current.position}</h2>
                  <p>
                    {current.organization} · {period(current)}
                  </p>
                </div>
                <div className="detail-summary">
                  <b>经历概述</b>
                  <p>{current.summary || "暂未填写经历概述。"}</p>
                </div>
                <EvidenceGroup
                  title="事实证据"
                  icon={<ShieldCheck />}
                  empty="尚未拆分事实证据"
                >
                  {current.facts?.map((f: any) => (
                    <article key={f.fact_id}>
                      <span>{f.fact_type}</span>
                      <p>{f.content}</p>
                      <small>
                        <CheckCircle2 />
                        {f.verification_state === "VERIFIED"
                          ? "已验证"
                          : "待验证"}
                      </small>
                    </article>
                  ))}
                </EvidenceGroup>
                <EvidenceGroup
                  title="量化指标"
                  icon={<BarChart3 />}
                  empty="尚未添加量化指标"
                >
                  {current.metrics?.map((m: any) => (
                    <article key={m.metric_id}>
                      <span>{m.metric_name}</span>
                      <p>
                        <strong>{m.value_numeric ?? m.value_text}</strong>{" "}
                        {m.unit}
                      </p>
                      <small>{m.context || "未填写指标背景"}</small>
                    </article>
                  ))}
                </EvidenceGroup>
                <button
                  className="detail-edit"
                  onClick={() => (location.href = "/profile#工作经历")}
                >
                  在个人档案中编辑
                </button>
              </>
            ) : (
              <div className="empty-bank">选择一条经历查看证据</div>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
function EvidenceGroup({
  title,
  icon,
  empty,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  empty: string;
  children: React.ReactNode;
}) {
  const has = Array.isArray(children) && children.length > 0;
  return (
    <section className="evidence-group">
      <h3>
        {icon}
        {title}
      </h3>
      {has ? children : <p className="muted-empty">{empty}</p>}
    </section>
  );
}
export function Side({ active }: { active: string }) {
  return (
    <nav className="side-nav">
      <div className="brand">职</div>
      <button
        className={active === "profile" ? "nav-active" : ""}
        onClick={() => (location.href = "/profile")}
      >
        <UserRound />
        <span>档案</span>
      </button>
      <button
        className={active === "experience" ? "nav-active" : ""}
        onClick={() => (location.href = "/experience-bank")}
      >
        <ShieldCheck />
        <span>经历</span>
      </button>
      <button
        className={active === "jobs" ? "nav-active" : ""}
        onClick={() => (location.href = "/jobs")}
      >
        <BriefcaseBusiness />
        <span>职位</span>
      </button>
      <button
        className={active === "resumes" ? "nav-active" : ""}
        onClick={() => (location.href = "/resumes")}
      >
        <FileText />
        <span>简历</span>
      </button>
      <button
        className={active === "application" ? "nav-active" : ""}
        onClick={() => (location.href = "/application-ready")}
      >
        <CheckCircle2 />
        <span>申请</span>
      </button>
      <div className="nav-bottom">
        <div className="avatar">LX</div>
      </div>
    </nav>
  );
}
