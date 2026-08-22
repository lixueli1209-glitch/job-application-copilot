import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  Clock3,
  Copy,
  FileText,
  LoaderCircle,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "./api";
import { Side } from "./experience-bank";
export function ResumeLibrary() {
  const [data, setData] = useState<any[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("ALL"),
    [modal, setModal] = useState(false),
    [creating, setCreating] = useState(false),
    [importing, setImporting] = useState(false),
    [form, setForm] = useState({
      name: "",
      target_role: "",
      language: "zh-CN",
      template_id: "clear-professional",
    });
  const load = () => api<any>("/api/resumes").then((d) => setData(d.resumes));
  const remove = async (item: any) => {
    if (!window.confirm(`确定删除草稿「${item.name}」吗？`)) return;
    try {
      await api(`/api/resumes/${item.resume_id}`, { method: "DELETE" });
      setData((items) => items.filter((x) => x.resume_id !== item.resume_id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "删除失败");
    }
  };
  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : "无法加载简历库"))
      .finally(() => setLoading(false));
  }, []);
  const rows = useMemo(
    () =>
      data.filter(
        (x) =>
          (status === "ALL" || x.status === status) &&
          `${x.name} ${x.target_role} ${x.target_company}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [data, status, query],
  );
  const create = async () => {
    setCreating(true);
    try {
      const r = await api<any>("/api/resumes", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          target_role: form.target_role || null,
        }),
      });
      location.href = `/resumes/${r.resume_id}/editor`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "创建失败");
    } finally {
      setCreating(false);
    }
  };
  const importPdf = async (file?: File) => {
    if (!file) return;
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("请选择 PDF 文件");
      return;
    }
    if (file.size > 10_000_000) {
      setError("PDF 文件不能超过 10 MB");
      return;
    }
    setImporting(true);
    setError("");
    try {
      const content_base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(String(reader.result).split(",")[1] ?? "");
        reader.onerror = () => reject(new Error("文件读取失败"));
        reader.readAsDataURL(file);
      });
      const result = await api<any>("/api/resume-imports", {
        method: "POST",
        body: JSON.stringify({
          file_name: file.name,
          mime_type: "application/pdf",
          content_base64,
        }),
      });
      if (result.parse_warnings?.length)
        sessionStorage.setItem(
          "resume_import_warnings",
          result.parse_warnings.join("；"),
        );
      location.href = `/resumes/${result.resume_id}/editor?imported=1`;
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "PDF 解析失败，请确认文件包含可提取文字",
      );
    } finally {
      setImporting(false);
    }
  };
  if (loading)
    return (
      <div className="page-message">
        <LoaderCircle className="spin" /> 正在加载简历库…
      </div>
    );
  return (
    <div className="library-shell">
      <Side active="resumes" />
      <main className="library-main">
        <header className="library-header">
          <div>
            <span className="kicker">版本化简历资产</span>
            <h1>Resume Library</h1>
            <p>上传原始 PDF 解析为结构化版本，或创建新的目标简历。</p>
          </div>
          <div className="library-header-actions">
            <label
              className={`secondary upload-resume ${importing ? "disabled" : ""}`}
            >
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={importing}
                onChange={(e) => {
                  void importPdf(e.target.files?.[0]);
                  e.currentTarget.value = "";
                }}
              />
              {importing ? <LoaderCircle className="spin" /> : <Upload />}
              {importing ? "正在解析 PDF" : "上传原始 PDF"}
            </label>
            <button className="primary" onClick={() => setModal(true)}>
              <Plus />
              新建简历
            </button>
          </div>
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
              placeholder="搜索简历名称、岗位或公司"
            />
          </label>
          <div>
            <button
              className={status === "ALL" ? "selected" : ""}
              onClick={() => setStatus("ALL")}
            >
              全部 {data.length}
            </button>
            <button
              className={status === "DRAFT" ? "selected" : ""}
              onClick={() => setStatus("DRAFT")}
            >
              草稿
            </button>
            <button
              className={status === "FINAL" ? "selected" : ""}
              onClick={() => setStatus("FINAL")}
            >
              已定稿
            </button>
          </div>
        </div>
        <section className="resume-grid">
          {rows.map((x) => (
            <article
              className="resume-tile"
              key={x.resume_id}
              onClick={() => (location.href = `/resumes/${x.resume_id}/editor`)}
            >
              <div className="paper-preview">
                <div className="paper-name">{x.name.slice(0, 12)}</div>
                <i />
                <i />
                <i />
                <b />
                <i />
                <i />
              </div>
              <div className="tile-content">
                <div className="tile-top">
                  <span className={`resume-status ${x.status.toLowerCase()}`}>
                    {x.status === "DRAFT" ? "草稿" : "已定稿"}
                  </span>
                  <button
                    title="删除草稿"
                    aria-label={`删除 ${x.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void remove(x);
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
                <h2>{x.name}</h2>
                <p>
                  {x.target_company ? `${x.target_company} · ` : ""}
                  {x.target_role || "通用简历"}
                </p>
                <footer>
                  <span>
                    <Clock3 />
                    更新于 {String(x.updated_at).slice(0, 10)}
                  </span>
                  <span>
                    v{x.revision_no ?? 1} · {x.revision_count} 个版本
                  </span>
                </footer>
                {x.validation_status === "PASSED" && (
                  <div className="validation-ok">
                    <CheckCircle2 />
                    证据验证通过
                  </div>
                )}
              </div>
            </article>
          ))}
          <button className="new-resume-tile" onClick={() => setModal(true)}>
            <Plus />
            <b>新建一份简历</b>
            <span>从空白简历开始</span>
          </button>
        </section>
        {!rows.length && (
          <div className="empty-library">
            <FileText />
            <h3>没有找到简历</h3>
            <p>调整筛选条件，或创建一份新简历。</p>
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
            <span className="kicker">创建简历</span>
            <h2>新建一份可版本化简历</h2>
            <p>创建后会进入编辑器，并自动关联当前 Career Data 版本。</p>
            <label>
              简历名称
              <input
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="例如：通用产品运营简历"
              />
            </label>
            <label>
              目标岗位
              <input
                value={form.target_role}
                onChange={(e) =>
                  setForm({ ...form, target_role: e.target.value })
                }
                placeholder="例如：产品运营经理"
              />
            </label>
            <label>
              语言
              <select
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
              >
                <option value="zh-CN">中文</option>
                <option value="en-US">英文</option>
              </select>
            </label>
            <div className="modal-actions">
              <button className="secondary" onClick={() => setModal(false)}>
                取消
              </button>
              <button
                className="primary"
                disabled={!form.name.trim() || creating}
                onClick={create}
              >
                {creating ? <LoaderCircle className="spin" /> : <Copy />}
                {creating ? "创建中" : "创建并编辑"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
