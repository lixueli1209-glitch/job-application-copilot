import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  CircleAlert,
  Clock3,
  LoaderCircle,
  Plus,
  Search,
  X,
} from "lucide-react";
import { api } from "./api";
import { Side } from "./experience-bank";

export function JobLibrary() {
  const [data, setData] = useState<any[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [modal, setModal] = useState(false),
    [saving, setSaving] = useState(false),
    [form, setForm] = useState({
      company: "",
      position: "",
      location: "",
      url: "",
      jd_raw: "",
    });
  useEffect(() => {
    api<any>("/api/jobs")
      .then((result) => setData(result.jobs))
      .catch((e) =>
        setError(e instanceof Error ? e.message : "无法加载岗位 JD"),
      )
      .finally(() => setLoading(false));
  }, []);
  const rows = useMemo(
    () =>
      data.filter((item) =>
        `${item.company} ${item.position} ${item.location_text ?? ""}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [data, query],
  );
  const create = async () => {
    setSaving(true);
    setError("");
    try {
      const job = await api<any>("/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          company: form.company,
          position: form.position,
          location: form.location || null,
          source: "手动录入",
          url: form.url || null,
          jd_raw: form.jd_raw,
          language: "zh-CN",
        }),
      });
      location.href = `/jobs/${job.job_id}/workspace`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "创建岗位失败");
    } finally {
      setSaving(false);
    }
  };
  if (loading)
    return (
      <div className="page-message">
        <LoaderCircle className="spin" /> 正在加载岗位 JD…
      </div>
    );
  return (
    <div className="library-shell">
      <Side active="jobs" />
      <main className="library-main">
        <header className="library-header">
          <div>
            <span className="kicker">岗位资料库</span>
            <h1>岗位 JD</h1>
            <p>保存目标岗位原文，从列表进入职位工作区进行分析与简历匹配。</p>
          </div>
          <button className="primary" onClick={() => setModal(true)}>
            <Plus />
            添加岗位 JD
          </button>
        </header>
        {error && (
          <div className="error-banner">
            <CircleAlert />
            {error}
            <button onClick={() => setError("")}>关闭</button>
          </div>
        )}
        <div className="resume-toolbar">
          <label>
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索公司、岗位或城市"
            />
          </label>
        </div>
        <section className="job-grid">
          {rows.map((item) => (
            <article
              className="job-tile"
              key={item.job_id}
              onClick={() => (location.href = `/jobs/${item.job_id}/workspace`)}
            >
              <div className="job-tile-icon">
                <BriefcaseBusiness />
              </div>
              <div>
                <span className="kicker">JD v{item.revision_no}</span>
                <h2>{item.position}</h2>
                <p>
                  {item.company} · {item.location_text || "地点待补充"}
                </p>
                <footer>
                  <span>
                    <Clock3 /> {String(item.revision_created_at).slice(0, 10)}
                  </span>
                  <span>{item.analysis_count ? "已分析" : "待分析"}</span>
                </footer>
              </div>
              {item.source_url && (
                <a
                  href={item.source_url}
                  target="_blank"
                  onClick={(e) => e.stopPropagation()}
                  title="打开原岗位"
                >
                  <ArrowUpRight />
                </a>
              )}
            </article>
          ))}
        </section>
        {!rows.length && (
          <div className="empty-library">
            <BriefcaseBusiness />
            <h3>还没有岗位 JD</h3>
            <p>添加一个目标岗位后，即可进入职位工作区。</p>
          </div>
        )}
      </main>
      {modal && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && setModal(false)}
        >
          <section className="modal">
            <button className="modal-close" onClick={() => setModal(false)}>
              <X />
            </button>
            <span className="kicker">新增岗位</span>
            <h2>添加岗位 JD</h2>
            <label>
              公司
              <input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
              />
            </label>
            <label>
              岗位名称
              <input
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
              />
            </label>
            <label>
              所在地
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </label>
            <label>
              岗位原链接
              <input
                type="url"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://careers.company.com/jobs/123"
              />
            </label>
            <label>
              岗位 JD 原文
              <textarea
                rows={10}
                value={form.jd_raw}
                onChange={(e) => setForm({ ...form, jd_raw: e.target.value })}
              />
            </label>
            <div className="modal-actions">
              <button className="secondary" onClick={() => setModal(false)}>
                取消
              </button>
              <button
                className="primary"
                disabled={
                  saving ||
                  !form.company.trim() ||
                  !form.position.trim() ||
                  !form.jd_raw.trim()
                }
                onClick={create}
              >
                {saving ? <LoaderCircle className="spin" /> : <Plus />}
                创建并进入工作区
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
