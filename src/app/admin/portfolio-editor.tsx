"use client";

import { useRef, useState } from "react";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import dynamic from "next/dynamic";
import { portfolioSchema, type Portfolio } from "@/lib/portfolio";
import styles from "./hub.module.css";

const LandmarkEditor = dynamic(() => import("@/components/LandmarkEditor"));
const CompanyBuildingEditor = dynamic(() => import("@/components/CompanyBuildingEditor"));

const labels = {
  profile: "Profile", projects: "Projects", skills: "Skills", experience: "Experience",
  education: "Education", volunteer: "Volunteering",
};
type Group = keyof typeof labels;
const templates = {
  projects: { title: "New project", description: "", architecture: "", techStack: [], method: "GET", endpoint: "", status: "ongoing", type: "project" },
  skills: { name: "New skill", category: "Frontend", level: "Intermediate" },
  experience: { organization: "New company", role: "", timestamp: "", breakdown: [] },
  education: { institution: "New institution", year: "", type: "SCHOOL", color: "#75ebd0" },
  volunteer: { organization: "New organization", roles: [], highlights: [], color: "#75ebd0" },
};

type Props = { initial: Portfolio; revision: number; source: string; token?: string };

export default function PortfolioEditor({ initial, revision, source, token }: Props) {
  const [saved, setSaved] = useState({ content: initial, revision, source });
  const [draft, setDraft] = useState(initial);
  const [group, setGroup] = useState<Group>("profile");
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const dirty = draft !== saved.content;
  const items = group === "profile" ? [draft.profile] :
    group === "education" ? draft.profile.education : draft[group] ?? [];
  const item = items[index];
  const roles = draft.volunteer?.[index]?.roles ?? [];

  function select(next: Group, position = 0) {
    setGroup(next);
    setIndex(position);
  }

  function change(next: Portfolio) {
    setDraft(next);
    setStatus("");
  }

  function update(patch: Record<string, unknown>) {
    if (group === "profile") return change({ ...draft, profile: { ...draft.profile, ...patch } });
    if (group === "education") {
      const education = draft.profile.education.map((entry,i) => i === index ? { ...entry, ...patch } : entry);
      return change({ ...draft, profile: { ...draft.profile, education } });
    }
    change({ ...draft, [group]: items.map((entry,i) => i === index ? { ...entry, ...patch } : entry) });
  }

  function editList(add: boolean) {
    if (group === "profile" || (!add && !confirm("Remove this entry from the draft?"))) return;
    const entry = { ...templates[group], id: crypto.randomUUID() };
    if (group === "education") {
      const education = add ? [{ ...templates.education, id: entry.id }, ...draft.profile.education]
        : draft.profile.education.filter((_,i) => i !== index);
      change({ ...draft, profile: { ...draft.profile, education } });
    } else {
      change({ ...draft, [group]: add ? [entry, ...items] : items.filter((_,i) => i !== index) });
    }
    setIndex(add ? 0 : Math.max(0,index - 1));
  }

  async function publish() {
    if (!token || saving) return;
    const parsed = portfolioSchema.safeParse(draft);
    if (!parsed.success) return setStatus("Check " + parsed.error.issues[0].path.join("."));
    setSaving(true);
    setStatus("");
    try {
      const response = await fetch("/api/portfolio", {
        method: "PUT",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ content: parsed.data, revision: saved.revision }),
      });
      if (!response.ok) return setStatus(await response.text());
      const result = await response.json();
      setSaved({ content: parsed.data, revision: result.revision, source: "Supabase" });
      setDraft(parsed.data);
      setStatus("Portfolio published. The homepage will refresh on the next visit.");
    } catch { setStatus("Could not confirm publication. Check your connection and reload before retrying."); }
    finally { setSaving(false); }
  }

  async function importFile(file?: File) {
    if (!file || (dirty && !confirm("Replace your draft with this file?"))) return;
    try {
      change(portfolioSchema.parse(JSON.parse(await file.text())));
      select("profile");
      setStatus("Imported into your draft. Review before publishing.");
    } catch { setStatus("Choose a valid portfolio JSON file. Your draft is unchanged."); }
  }

  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }));
    link.download = "portfolio.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function field(key: string, label: string, kind: "text" | "long" | "lines" | "color" | string[] = "text") {
    const raw = item?.[key];
    const value = Array.isArray(raw) ? raw.join("\n") : String(raw ?? "");
    const props = { value, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const next = e.target.value;
      update({ [key]: kind === "lines" ? (next ? next.split("\n") : []) : next });
    }};
    return <label>{label}
      {Array.isArray(kind) ? <select {...props}>
        {!kind.includes(value) && <option value={value}>{value || "Automatic"}</option>}
        {kind.map(choice => <option key={choice}>{choice}</option>)}
      </select> : kind === "long" || kind === "lines" ? <textarea rows={4} {...props} /> :
        <input type={kind} {...props} />}
    </label>;
  }

  return <fieldset disabled={saving} className={styles.portfolio}>
    <section>
      <div className={styles.toolbar}>
        <div><h2>Portfolio editor</h2><small>{saved.source} · {dirty ? "Unsaved changes" : "Saved copy"}</small></div>
        <div className={styles.tools}>
          <button className={styles.primary} disabled={!token || (!dirty && saved.source === "Supabase")} onClick={publish}>
            {saving ? "Publishing…" : "Publish changes"}
          </button>
          <button disabled={!dirty} onClick={() => { change(saved.content); select("profile"); }}>Discard draft</button>
        </div>
      </div>
      {status && <p role="status">{status}</p>}
      {token && saved.source === "JSON" && <p>Publish to create your first Supabase copy.</p>}
    </section>
    <div className={styles.workspace}>
      <section>
        <label>Section<select value={group} onChange={e => select(e.target.value as Group)}>
          {Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {group !== "profile" && <button onClick={() => editList(true)}><Plus size={16}/>Add entry</button>}
        <div className={styles.entries}>
          {items.map((entry,i) => <button key={String(entry.id ?? "profile")} aria-pressed={index === i} onClick={() => setIndex(i)}>
            {String(entry.name || entry.institution || entry.organization || entry.title || "Untitled")}
          </button>)}
        </div>
        <div className={styles.tools}>
          <input ref={upload} type="file" accept=".json" hidden onChange={e => {
            void importFile(e.target.files?.[0]); e.target.value = "";
          }}/>
          <button onClick={() => upload.current?.click()}><Upload size={15}/>Import</button>
          <button onClick={download}><Download size={15}/>Export</button>
        </div>
      </section>
      <section key={group + index}>
        <div className={styles.toolbar}>
          <h2>{labels[group]}</h2>
          {item && group !== "profile" && <button onClick={() => editList(false)}><Trash2 size={15}/>Remove</button>}
        </div>
        {!item && <p>No entries yet. Choose Add entry to get started.</p>}
        {group === "profile" && <>
          <div className={styles.pair}>{field("name","Full name")}{field("title","Professional title")}</div>
          {field("about","About","long")}
          <div className={styles.pair}>
            {field("location","Location")}{field("email","Email")}{field("phone","Phone")}
            {field("github","GitHub URL")}{field("linkedin","LinkedIn URL")}
          </div>
        </>}
        {item && group === "projects" && <>
          {field("title","Project title")}
          <div className={styles.pair}>{field("status","Status",["completed","ongoing"])}{field("type","Type",["project","research"])}</div>
          {field("description","Description","long")}{field("architecture","Architecture","long")}
          {field("techStack","Technologies · one per line","lines")}
          <div className={styles.pair}>
            {field("githubUrl","GitHub URL")}{field("demoUrl","Demo URL")}
            {field("method","Method")}{field("endpoint","Endpoint")}
          </div>
          <LandmarkEditor project={draft.projects[index]} onChange={landmark => update({ landmark })}/>
        </>}
        {item && group === "skills" && <>
          {field("name","Skill")}
          {field("category","Category",["Frontend","Backend","Language","Languages","Database","BackendService","DevOps","Other"])}
          {field("level","Proficiency",["Poor","Intermediate","Excellent","Expert"])}
        </>}
        {item && group === "experience" && <>
          {field("organization","Organization")}
          <div className={styles.pair}>{field("role","Role")}{field("timestamp","Dates")}</div>
          {field("breakdown","Responsibilities · one per line","lines")}
          <CompanyBuildingEditor exp={draft.experience[index]} onChange={config => update({ ...config })}/>
        </>}
        {item && group === "education" && <>
          {field("institution","Institution")}{field("areaOfStudy","Area of study")}
          <div className={styles.pair}>
            {field("type","Type",["SCHOOL","DIPLOMA","DEGREE","UNIVERSITY","CERTIFICATE"])}
            {field("year","Dates")}
          </div>
          {field("color","Accent color","color")}
        </>}
        {item && group === "volunteer" && <>
          {field("organization","Organization")}
          <div className={styles.pair}>{field("shortName","Short name")}{field("hub","City building",["uplink","lab","commons","hall"])}</div>
          {field("color","Accent color","color")}
          {roles.map((role,i) => <div key={i}>
            <div className={styles.pair}>{(["title","period"] as const).map(key =>
              <label key={key}>{key === "title" ? "Role" : "Dates"}<input value={role[key] ?? ""} onChange={e =>
                update({ roles: roles.map((r,j) => i === j ? { ...r, [key]: e.target.value } : r) })}/></label>)}</div>
            <button onClick={() => update({ roles: roles.filter((_,j) => j !== i) })}>Remove role</button>
          </div>)}
          <button onClick={() => update({ roles: [...roles,{ title: "" }] })}>Add role</button>
          {field("highlights","Highlights · one per line","lines")}
        </>}
        {item && group !== "profile" && group !== "skills" &&
          field("details","Additional public details including contributions, outcomes or coursework","long")}
      </section>
    </div>
  </fieldset>;
}
