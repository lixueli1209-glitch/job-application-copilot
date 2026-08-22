import { useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  CircleAlert,
  FileText,
  FolderKanban,
  GraduationCap,
  Languages,
  LoaderCircle,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { api } from "./api";

const empty = {
  first_name: "",
  last_name: "",
  preferred_name: "",
  phone: "",
  email: "",
  location_text: "",
  gender: "",
  date_of_birth: "",
  work_status: "",
  highest_degree: "",
  current_company: "",
  id_type: "身份证",
  self_description: "",
  linkedin_url: "",
  github_url: "",
  portfolio_url: "",
  personal_website: "",
  version: 1,
  preferences: {
    current_salary_amount: null,
    current_salary_currency: "CNY",
    expected_salary_amount: null,
    expected_salary_currency: "CNY",
    expected_locations: [],
    target_roles: [],
    target_industries: [],
    employment_types: [],
    available_date: "",
  },
};
const list = (v: string) =>
    v
      .split(/[，,]/)
      .map((x) => x.trim())
      .filter(Boolean),
  clean = (v: any) => (v === "" ? null : v),
  date = (v: any) => String(v ?? "").slice(0, 10);
const blankExperience = () => ({
    organization: "",
    position: "",
    start_date: "",
    end_date: "",
    summary: "",
  }),
  blankEducation = () => ({
    school: "",
    major: "",
    degree: "本科",
    start_date: "",
    end_date: "",
  }),
  blankProject = () => ({
    name: "",
    role: "",
    start_date: "",
    end_date: "",
    description: "",
    responsibilities: "",
  }),
  blankLanguage = () => ({
    language_name: "",
    overall_level: "",
    listening_speaking_level: "",
    reading_writing_level: "",
  }),
  blankAward = () => ({
    title: "",
    issuer: "",
    awarded_on: "",
    description: "",
  });
const age = (d: string) => {
  if (!d) return "";
  const b = new Date(d),
    t = new Date();
  let n = t.getFullYear() - b.getFullYear();
  if (
    t.getMonth() < b.getMonth() ||
    (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())
  )
    n--;
  return n > 0 ? `${n} 岁` : "";
};
function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={wide ? "wide" : ""}>
      {label}
      {children}
    </label>
  );
}
function Card({
  id,
  icon,
  title,
  note,
  required = false,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  note: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="profile-card" id={id}>
      <div className="card-heading">
        <div>
          {icon}
          <span>
            <b>{title}</b>
            <small>{note}</small>
          </span>
        </div>
        {required && <em>必填</em>}
      </div>
      {children}
    </section>
  );
}
function RepeatingCard({
  id,
  icon,
  title,
  note,
  onAdd,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  note: string;
  onAdd: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="profile-card" id={id}>
      <div className="card-heading">
        <div>
          {icon}
          <span>
            <b>{title}</b>
            <small>{note}</small>
          </span>
        </div>
        <button className="add-button" onClick={onAdd}>
          <Plus />
          添加
        </button>
      </div>
      {children}
    </section>
  );
}
function Entry({
  number,
  remove,
  children,
}: {
  number: number;
  remove: () => void;
  children: React.ReactNode;
}) {
  return (
    <article className="repeat-entry">
      <div className="entry-top">
        <b>第 {number} 条</b>
        <button onClick={remove}>
          <Trash2 />
          删除
        </button>
      </div>
      {children}
    </article>
  );
}
function EmptyRow({ text }: { text: string }) {
  return <div className="empty-row">还没有{text}，点击右上角添加</div>;
}
function ExperienceRow({
  item,
  index,
  change,
  remove,
}: {
  item: any;
  index: number;
  change: (k: string, v: string) => void;
  remove: () => void;
}) {
  return (
    <Entry number={index + 1} remove={remove}>
      <div className="field-grid">
        <Field label="开始时间">
          <input
            type="date"
            value={date(item.start_date)}
            onChange={(e) => change("start_date", e.target.value)}
          />
        </Field>
        <Field label="结束时间">
          <input
            type="date"
            value={date(item.end_date)}
            onChange={(e) => change("end_date", e.target.value)}
          />
        </Field>
        <Field label="公司名称">
          <input
            value={item.organization ?? ""}
            onChange={(e) => change("organization", e.target.value)}
          />
        </Field>
        <Field label="职位名称">
          <input
            value={item.position ?? ""}
            onChange={(e) => change("position", e.target.value)}
          />
        </Field>
        <Field label="工作职责" wide>
          <textarea
            value={item.summary ?? ""}
            onChange={(e) => change("summary", e.target.value)}
          />
        </Field>
      </div>
    </Entry>
  );
}

export function ProfilePage() {
  const [form, setForm] = useState<any>(empty),
    [education, setEducation] = useState<any[]>([]),
    [work, setWork] = useState<any[]>([]),
    [internships, setInternships] = useState<any[]>([]),
    [projects, setProjects] = useState<any[]>([]),
    [languages, setLanguages] = useState<any[]>([]),
    [awards, setAwards] = useState<any[]>([]),
    [career, setCareer] = useState<any>(null),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState("");
  const hydrate = (d: any) => {
    setForm({
      ...empty,
      ...d.profile,
      preferences: {
        ...empty.preferences,
        ...d.preferences,
        current_salary_currency:
          d.preferences?.current_salary_currency ?? "CNY",
        expected_salary_currency:
          d.preferences?.expected_salary_currency ?? "CNY",
      },
    });
    setEducation(d.education ?? []);
    setWork(d.work_experiences ?? []);
    setInternships(d.internships ?? []);
    setProjects(d.projects ?? []);
    setLanguages(d.languages ?? []);
    setAwards(d.awards ?? []);
    setCareer(d.career_data_revision);
  };
  useEffect(() => {
    api<any>("/api/profile")
      .then(hydrate)
      .catch((r) =>
        setError(r instanceof Error ? r.message : "无法加载个人档案"),
      )
      .finally(() => setLoading(false));
  }, []);
  const touch = () => setDirty(true),
    update = (k: string, v: any) => {
      setForm((c: any) => ({ ...c, [k]: v }));
      touch();
    },
    updatePreference = (k: string, v: any) => {
      setForm((c: any) => ({
        ...c,
        preferences: { ...c.preferences, [k]: v },
      }));
      touch();
    },
    changeRow = (setter: any, i: number, k: string, v: string) => {
      setter((rows: any[]) =>
        rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)),
      );
      touch();
    },
    addRow = (setter: any, f: () => any) => {
      setter((r: any[]) => [...r, f()]);
      touch();
    },
    removeRow = (setter: any, i: number) => {
      setter((r: any[]) => r.filter((_, n) => n !== i));
      touch();
    };
  const completion = useMemo(() => {
    const c = [
      form.first_name,
      form.last_name,
      form.phone,
      form.email,
      form.gender,
      form.work_status,
      form.highest_degree,
      form.location_text,
      form.current_company,
      form.date_of_birth,
      form.preferences.expected_locations.length,
      work.length,
      education.length,
      internships.length,
      projects.length,
      languages.length,
      form.self_description,
      awards.length,
    ];
    return Math.round((c.filter(Boolean).length / c.length) * 100);
  }, [form, work, education, internships, projects, languages, awards]);
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const money = (v: any) => (v === "" || v === null ? null : Number(v)),
        nullDates = (x: any) => ({
          ...x,
          start_date: clean(x.start_date),
          end_date: clean(x.end_date),
        });
      const payload = {
        ...form,
        gender: clean(form.gender),
        date_of_birth: clean(form.date_of_birth),
        id_type: clean(form.id_type),
        self_description: clean(form.self_description),
        preferred_name: clean(form.preferred_name),
        phone: clean(form.phone),
        email: clean(form.email),
        location_text: clean(form.location_text),
        work_status: clean(form.work_status),
        highest_degree: clean(form.highest_degree),
        current_company: clean(form.current_company),
        linkedin_url: clean(form.linkedin_url),
        github_url: clean(form.github_url),
        portfolio_url: clean(form.portfolio_url),
        personal_website: clean(form.personal_website),
        preferences: {
          ...form.preferences,
          current_salary_amount: money(form.preferences.current_salary_amount),
          expected_salary_amount: money(
            form.preferences.expected_salary_amount,
          ),
          available_date: clean(form.preferences.available_date),
        },
        work_experiences: work.map((x) => ({
          ...nullDates(x),
          summary: clean(x.summary),
        })),
        internships: internships.map((x) => ({
          ...nullDates(x),
          summary: clean(x.summary),
        })),
        education: education.map((x) => ({
          ...nullDates(x),
          major: clean(x.major),
        })),
        projects: projects.map((x) => ({
          ...nullDates(x),
          role: clean(x.role),
          description: clean(x.description),
          responsibilities: clean(x.responsibilities),
        })),
        languages: languages.map((x) => ({
          ...x,
          overall_level: clean(x.overall_level),
          listening_speaking_level: clean(x.listening_speaking_level),
          reading_writing_level: clean(x.reading_writing_level),
        })),
        awards: awards.map((x) => ({
          ...x,
          issuer: clean(x.issuer),
          awarded_on: clean(x.awarded_on),
          description: clean(x.description),
        })),
      };
      const d = await api<any>("/api/profile", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      hydrate(d);
      setDirty(false);
      setToast("档案已保存，并生成新的职业数据版本");
      setTimeout(() => setToast(""), 2500);
    } catch (r) {
      setError(r instanceof Error ? r.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };
  if (loading)
    return (
      <div className="page-message">
        <LoaderCircle className="spin" /> 正在加载个人档案…
      </div>
    );
  const indexItems = [
    ["基础信息", "必填"],
    ["个人信息", "身份"],
    ["求职意向", "偏好"],
    ["工作经历", `${work.length} 条`],
    ["教育背景", `${education.length} 条`],
    ["实习经历", `${internships.length} 条`],
    ["项目经验", `${projects.length} 条`],
    ["语言能力", `${languages.length} 条`],
    ["自我描述", form.self_description ? "已填写" : "待补充"],
    ["获奖经历", `${awards.length} 条`],
  ];
  return (
    <div className="profile-shell">
      <nav className="side-nav">
        <div className="brand">职</div>
        <button className="nav-active">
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
      <main className="profile-main">
        <header className="profile-header">
          <div>
            <span className="kicker">职业资料库</span>
            <h1>个人档案</h1>
            <p>一次维护，供简历生成、职位匹配与网申填写共同使用。</p>
          </div>
          <div className="profile-actions">
            <span className="revision-pill">
              <ShieldCheck /> Career Data v{career?.revision_no ?? 1}
            </span>
            <button
              className="primary"
              disabled={!dirty || saving}
              onClick={save}
            >
              {saving ? <LoaderCircle className="spin" /> : <Save />}
              {saving ? "保存中" : "保存全部修改"}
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
        <div className="profile-layout">
          <aside className="profile-index">
            <span className="kicker">资料完整度</span>
            <strong>{completion}%</strong>
            <div className="completion">
              <i style={{ width: `${completion}%` }} />
            </div>
            {indexItems.map((x) => (
              <a key={x[0]} href={`#${x[0]}`}>
                <span>{x[0]}</span>
                <small>{x[1]}</small>
              </a>
            ))}
            <div className="privacy-note">
              <ShieldCheck />
              <p>证件号码属于敏感信息，页面不会回显完整号码。</p>
            </div>
          </aside>
          <section className="profile-content">
            <Card
              id="基础信息"
              icon={<UserRound />}
              title="基础信息"
              note="招聘方联系你的必要信息"
              required
            >
              <div className="field-grid">
                <Field label="姓名" wide>
                  <input
                    value={`${form.last_name}${form.first_name}`}
                    onChange={(e) => {
                      const v = e.target.value;
                      setForm((c: any) => ({
                        ...c,
                        last_name: v.slice(0, 1),
                        first_name: v.slice(1),
                      }));
                      touch();
                    }}
                  />
                </Field>
                <Field label="手机号码">
                  <input
                    value={form.phone ?? ""}
                    onChange={(e) => update("phone", e.target.value)}
                  />
                </Field>
                <Field label="邮箱">
                  <input
                    type="email"
                    value={form.email ?? ""}
                    onChange={(e) => update("email", e.target.value)}
                  />
                </Field>
              </div>
            </Card>
            <Card
              id="个人信息"
              icon={<ShieldCheck />}
              title="个人信息"
              note="用于申请表中的身份与背景字段"
            >
              <div className="field-grid">
                <Field label="性别">
                  <select
                    value={form.gender ?? ""}
                    onChange={(e) => update("gender", e.target.value)}
                  >
                    <option value="">请选择</option>
                    <option>男</option>
                    <option>女</option>
                  </select>
                </Field>
                <Field label="工作经验">
                  <select
                    value={form.work_status ?? ""}
                    onChange={(e) => update("work_status", e.target.value)}
                  >
                    <option value="">请选择</option>
                    <option>应届毕业生</option>
                    <option>在校生</option>
                    <option>有工作经验</option>
                  </select>
                </Field>
                <Field label="最高学历">
                  <select
                    value={form.highest_degree ?? ""}
                    onChange={(e) => update("highest_degree", e.target.value)}
                  >
                    <option value="">请选择</option>
                    <option>本科</option>
                    <option>硕士</option>
                    <option>博士</option>
                    <option>其他</option>
                  </select>
                </Field>
                <Field label="所在地">
                  <input
                    value={form.location_text ?? ""}
                    onChange={(e) => update("location_text", e.target.value)}
                  />
                </Field>
                <Field label="最近公司">
                  <input
                    value={form.current_company ?? ""}
                    onChange={(e) => update("current_company", e.target.value)}
                  />
                </Field>
                <Field label="证件类型">
                  <select
                    value={form.id_type ?? "身份证"}
                    onChange={(e) => update("id_type", e.target.value)}
                  >
                    <option>身份证</option>
                    <option>护照</option>
                    <option>其他</option>
                  </select>
                </Field>
                <Field label="证件号码">
                  <input
                    type="password"
                    placeholder="出于安全考虑不回显"
                    disabled
                  />
                </Field>
                <Field
                  label={`出生日期 ${age(form.date_of_birth) ? `（${age(form.date_of_birth)}）` : ""}`}
                >
                  <input
                    type="date"
                    value={date(form.date_of_birth)}
                    onChange={(e) => update("date_of_birth", e.target.value)}
                  />
                </Field>
              </div>
            </Card>
            <Card
              id="求职意向"
              icon={<BriefcaseBusiness />}
              title="求职意向"
              note="用于岗位筛选与薪资字段填写"
            >
              <div className="field-grid">
                <Field label="当前薪资（元/月）">
                  <input
                    type="number"
                    min="0"
                    value={form.preferences.current_salary_amount ?? ""}
                    onChange={(e) =>
                      updatePreference("current_salary_amount", e.target.value)
                    }
                  />
                </Field>
                <Field label="期望薪资（元/月）">
                  <input
                    type="number"
                    min="0"
                    value={form.preferences.expected_salary_amount ?? ""}
                    onChange={(e) =>
                      updatePreference("expected_salary_amount", e.target.value)
                    }
                  />
                </Field>
                <Field label="期望城市" wide>
                  <input
                    value={form.preferences.expected_locations.join("，")}
                    onChange={(e) =>
                      updatePreference(
                        "expected_locations",
                        list(e.target.value),
                      )
                    }
                  />
                  <small>多个城市请用逗号分隔</small>
                </Field>
              </div>
            </Card>
            <RepeatingCard
              id="工作经历"
              icon={<BriefcaseBusiness />}
              title="工作经历"
              note="正式工作经历"
              onAdd={() => addRow(setWork, blankExperience)}
            >
              {work.length ? (
                work.map((x, i) => (
                  <ExperienceRow
                    key={x.id ?? i}
                    item={x}
                    index={i}
                    change={(k, v) => changeRow(setWork, i, k, v)}
                    remove={() => removeRow(setWork, i)}
                  />
                ))
              ) : (
                <EmptyRow text="工作经历" />
              )}
            </RepeatingCard>
            <RepeatingCard
              id="教育背景"
              icon={<GraduationCap />}
              title="教育背景"
              note="学校、专业与学历"
              onAdd={() => addRow(setEducation, blankEducation)}
            >
              {education.length ? (
                education.map((x, i) => (
                  <Entry
                    key={x.id ?? i}
                    number={i + 1}
                    remove={() => removeRow(setEducation, i)}
                  >
                    <div className="field-grid">
                      <Field label="就读开始">
                        <input
                          type="date"
                          value={date(x.start_date)}
                          onChange={(e) =>
                            changeRow(
                              setEducation,
                              i,
                              "start_date",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="就读结束">
                        <input
                          type="date"
                          value={date(x.end_date)}
                          onChange={(e) =>
                            changeRow(
                              setEducation,
                              i,
                              "end_date",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="学校名称">
                        <input
                          value={x.school ?? ""}
                          onChange={(e) =>
                            changeRow(setEducation, i, "school", e.target.value)
                          }
                        />
                      </Field>
                      <Field label="专业名称">
                        <input
                          value={x.major ?? ""}
                          onChange={(e) =>
                            changeRow(setEducation, i, "major", e.target.value)
                          }
                        />
                      </Field>
                      <Field label="学历" wide>
                        <select
                          value={x.degree ?? ""}
                          onChange={(e) =>
                            changeRow(setEducation, i, "degree", e.target.value)
                          }
                        >
                          <option>本科</option>
                          <option>硕士</option>
                          <option>博士</option>
                          <option>其他</option>
                        </select>
                      </Field>
                    </div>
                  </Entry>
                ))
              ) : (
                <EmptyRow text="教育背景" />
              )}
            </RepeatingCard>
            <RepeatingCard
              id="实习经历"
              icon={<BookOpen />}
              title="实习经历"
              note="在校期间或毕业前的实习"
              onAdd={() => addRow(setInternships, blankExperience)}
            >
              {internships.length ? (
                internships.map((x, i) => (
                  <ExperienceRow
                    key={x.id ?? i}
                    item={x}
                    index={i}
                    change={(k, v) => changeRow(setInternships, i, k, v)}
                    remove={() => removeRow(setInternships, i)}
                  />
                ))
              ) : (
                <EmptyRow text="实习经历" />
              )}
            </RepeatingCard>
            <RepeatingCard
              id="项目经验"
              icon={<FolderKanban />}
              title="项目经验"
              note="独立项目、课程项目或工作项目"
              onAdd={() => addRow(setProjects, blankProject)}
            >
              {projects.length ? (
                projects.map((x, i) => (
                  <Entry
                    key={x.id ?? i}
                    number={i + 1}
                    remove={() => removeRow(setProjects, i)}
                  >
                    <div className="field-grid">
                      <Field label="开始时间">
                        <input
                          type="date"
                          value={date(x.start_date)}
                          onChange={(e) =>
                            changeRow(
                              setProjects,
                              i,
                              "start_date",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="结束时间">
                        <input
                          type="date"
                          value={date(x.end_date)}
                          onChange={(e) =>
                            changeRow(
                              setProjects,
                              i,
                              "end_date",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="项目名称">
                        <input
                          value={x.name ?? ""}
                          onChange={(e) =>
                            changeRow(setProjects, i, "name", e.target.value)
                          }
                        />
                      </Field>
                      <Field label="职责 / 角色">
                        <input
                          value={x.role ?? ""}
                          onChange={(e) =>
                            changeRow(setProjects, i, "role", e.target.value)
                          }
                        />
                      </Field>
                      <Field label="项目描述" wide>
                        <textarea
                          value={x.description ?? ""}
                          onChange={(e) =>
                            changeRow(
                              setProjects,
                              i,
                              "description",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="项目中职责" wide>
                        <textarea
                          value={x.responsibilities ?? ""}
                          onChange={(e) =>
                            changeRow(
                              setProjects,
                              i,
                              "responsibilities",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                    </div>
                  </Entry>
                ))
              ) : (
                <EmptyRow text="项目经验" />
              )}
            </RepeatingCard>
            <RepeatingCard
              id="语言能力"
              icon={<Languages />}
              title="语言能力"
              note="分别记录综合、听说与读写水平"
              onAdd={() => addRow(setLanguages, blankLanguage)}
            >
              {languages.length ? (
                languages.map((x, i) => (
                  <Entry
                    key={x.id ?? i}
                    number={i + 1}
                    remove={() => removeRow(setLanguages, i)}
                  >
                    <div className="field-grid">
                      <Field label="语言类型">
                        <input
                          value={x.language_name ?? ""}
                          onChange={(e) =>
                            changeRow(
                              setLanguages,
                              i,
                              "language_name",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="掌握程度">
                        <input
                          placeholder="如：熟练 / CET-6"
                          value={x.overall_level ?? ""}
                          onChange={(e) =>
                            changeRow(
                              setLanguages,
                              i,
                              "overall_level",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="听说">
                        <input
                          placeholder="如：熟练"
                          value={x.listening_speaking_level ?? ""}
                          onChange={(e) =>
                            changeRow(
                              setLanguages,
                              i,
                              "listening_speaking_level",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="读写">
                        <input
                          placeholder="如：熟练"
                          value={x.reading_writing_level ?? ""}
                          onChange={(e) =>
                            changeRow(
                              setLanguages,
                              i,
                              "reading_writing_level",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                    </div>
                  </Entry>
                ))
              ) : (
                <EmptyRow text="语言能力" />
              )}
            </RepeatingCard>
            <Card
              id="自我描述"
              icon={<UserRound />}
              title="自我描述"
              note="概括优势、特点与职业方向"
            >
              <Field label="个人总结" wide>
                <textarea
                  className="large-textarea"
                  placeholder="用 3–5 句话描述你的核心能力、工作风格和求职方向"
                  value={form.self_description ?? ""}
                  onChange={(e) => update("self_description", e.target.value)}
                />
              </Field>
            </Card>
            <RepeatingCard
              id="获奖经历"
              icon={<Award />}
              title="获奖经历"
              note="奖项、荣誉与竞赛成绩"
              onAdd={() => addRow(setAwards, blankAward)}
            >
              {awards.length ? (
                awards.map((x, i) => (
                  <Entry
                    key={x.id ?? i}
                    number={i + 1}
                    remove={() => removeRow(setAwards, i)}
                  >
                    <div className="field-grid">
                      <Field label="奖项名称">
                        <input
                          value={x.title ?? ""}
                          onChange={(e) =>
                            changeRow(setAwards, i, "title", e.target.value)
                          }
                        />
                      </Field>
                      <Field label="颁发机构">
                        <input
                          value={x.issuer ?? ""}
                          onChange={(e) =>
                            changeRow(setAwards, i, "issuer", e.target.value)
                          }
                        />
                      </Field>
                      <Field label="获奖日期">
                        <input
                          type="date"
                          value={date(x.awarded_on)}
                          onChange={(e) =>
                            changeRow(
                              setAwards,
                              i,
                              "awarded_on",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                      <Field label="奖项说明">
                        <input
                          value={x.description ?? ""}
                          onChange={(e) =>
                            changeRow(
                              setAwards,
                              i,
                              "description",
                              e.target.value,
                            )
                          }
                        />
                      </Field>
                    </div>
                  </Entry>
                ))
              ) : (
                <EmptyRow text="获奖经历" />
              )}
            </RepeatingCard>
          </section>
        </div>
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
