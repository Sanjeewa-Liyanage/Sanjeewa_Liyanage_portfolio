"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { Activity, BriefcaseBusiness, ChartColumn, FilePenLine, Search, Users } from "lucide-react";
import dynamic from "next/dynamic";
import { openHub, openPortfolio, publish } from "./actions";
import { portfolioClient, type Copy } from "./client";
import { draftChecks, scan, type Check } from "./audit";
import Report from "./report";
import styles from "./hub.module.css";

const PortfolioEditor = dynamic(() => import("./portfolio-editor"));

type Access = NonNullable<Awaited<ReturnType<typeof openHub>>> & { token: string };
const tabs = [
  ["SEO editor", FilePenLine], ["SEO audit", Activity], ["Search Console", Search],
  ["Analytics", ChartColumn], ["Team access", Users],
] as const;

export default function Hub({ origin, defaults }: { origin: string; defaults: Copy }) {
  const client = useRef<ReturnType<typeof portfolioClient>>(null);
  const [access, setAccess] = useState<Access>();
  const [record, setRecord] = useState<Awaited<ReturnType<typeof openPortfolio>>>(null);
  const [preview, setPreview] = useState(false);
  const [draft, setDraft] = useState(defaults);
  const [results, setResults] = useState<Check[]>([]);
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const editable = preview || access?.role === "admin" || access?.role === "editor";
  const checks = [...draftChecks(draft), ...results];
  const score = Math.round(100 * checks.filter(check => check[1]).length / checks.length);

  async function run(work: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    try { setMessage(await work()); }
    catch { setMessage("Request failed. Check the connection and database setup, then try again."); }
    finally { setBusy(false); }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const db = portfolioClient();
      if (!db) return "Configure the Supabase URL and publishable key first.";
      const { data, error } = await db.auth.signInWithPassword({
        email: String(form.get("email")).trim(), password: String(form.get("password")),
      });
      if (error || !data.session) return "Sign-in failed. Check your email and password.";
      const token = data.session.access_token;
      const member = await openHub(token);
      if (!member) return "No Marketing Hub access. Check portfolio_members and the Hub migration.";
      client.current = db;
      setAccess({ ...member, token });
      setDraft(member.copy);
      return "";
    });
  }

  function save(reset: boolean) {
    if (!access || !editable || (reset && !confirm("Replace the published homepage metadata with the defaults?"))) return;
    void run(async () => {
      const copy = reset ? defaults : { title: draft.title.trim(), description: draft.description.trim() };
      if (!await publish(access.token, reset ? null : copy)) return "Could not publish. Check your role or sign in again.";
      setDraft(copy);
      setAccess({ ...access, copy });
      setResults([]);
      return reset ? "Homepage defaults restored." : "Homepage published. Run a new audit to verify.";
    });
  }

  function manage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!access || !confirm("Apply this access change to " + form.get("member") + "?")) return;
    void run(async () => {
      const db = portfolioClient(access.token);
      if (!db) return "Supabase unavailable.";
      const { error } = await db.rpc("set_portfolio_role", {
        member: form.get("member"), new_role: form.get("role") || null,
      });
      return error ? "Update failed. Check the user ID and administrator access." : "Access updated.";
    });
  }

  const signedIn = access || preview;
  function showPortfolio() {
    setTab(5);
    setMessage("");
    if (record) return;
    void run(async () => {
      if (preview) {
        const { default: local } = await import("../../../data/portfolio.json");
        const { portfolioSchema } = await import("@/lib/portfolio");
        setRecord({ content: portfolioSchema.parse(local), revision: 0, source: "JSON" });
      } else if (access) {
        const data = await openPortfolio(access.token);
        if (!data) return "Editor unavailable. Check your session, portfolio_content migration and saved JSON.";
        setRecord(data);
      }
      return "";
    });
  };

  return <main className={styles.hub}>
    <header><Link href="/">← Portfolio</Link><span>{new URL(origin).hostname}</span>
      {signedIn && <button disabled={busy} onClick={async () => {
        try { await client.current?.auth.signOut({ scope: "local" }); }
        finally { location.reload(); }
      }}>{preview ? "Exit preview" : "Sign out"}</button>}
    </header>
    <div className={signedIn ? styles.shell : styles.login}>
      <small>SANJEEWA LIYANAGE / {access?.role || (preview ? "Local preview" : "Workspace")}</small>
      <h1>Marketing Hub</h1>
      {!signedIn ? <section>
        <h2>Sign in to your workspace</h2>
        <form onSubmit={login}>
          <label>Email<input type="email" name="email" autoComplete="username" required /></label>
          <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
          <button disabled={busy}>{busy ? "Signing in…" : "Sign in →"}</button>
        </form>
        {process.env.NODE_ENV === "development" && <button disabled={busy} onClick={() => { setPreview(true); setMessage(""); }}>Preview without signing in</button>}
      </section> : <>
        <nav>
          {editable && <button disabled={busy} aria-pressed={tab === 5} onClick={showPortfolio}>
            <BriefcaseBusiness size={16} />Portfolio editor
          </button>}
          {tabs.map(([label, Icon],i) => i === 4 && access?.role !== "admin" ? null :
          <button key={label} disabled={busy} aria-pressed={tab === i} onClick={() => {setTab(i); setMessage("");}}>
            <Icon size={16} />{label}
          </button>)}</nav>
        {preview && <p>Local preview uses default copy. Publishing, team changes and Google reports are disabled.</p>}
        {tab === 5 && busy && <p>Loading portfolio?</p>}
        {record && <div hidden={tab !== 5}>
          <PortfolioEditor initial={record.content} source={record.source} revision={record.revision} token={access?.token} />
        </div>}
        {tab === 0 && <div className={styles.columns}>
          <section>
            <h2>Homepage <small>/</small></h2>
            <label>Page title · {draft.title.length}/120
              <input disabled={busy} readOnly={!editable} maxLength={120} value={draft.title} onChange={e => setDraft({...draft, title:e.target.value})} />
            </label>
            <label>Meta description · {draft.description.length}/320
              <textarea disabled={busy} readOnly={!editable} rows={5} maxLength={320} value={draft.description} onChange={e => setDraft({...draft, description:e.target.value})} />
            </label>
            {editable && <div className="flex flex-wrap gap-2">
              <button disabled={busy || preview || !draft.title.trim() || !draft.description.trim()} onClick={() => save(false)}>Publish changes</button>
              <button disabled={busy} onClick={() => setDraft(access?.copy || defaults)}>Discard draft</button>
              <button disabled={busy || preview} onClick={() => save(true)}>Restore defaults</button>
            </div>}
          </section>
          <section>
            <h2>Search preview</h2>
            <p>{origin}</p>
            <strong className="text-xl font-normal text-blue-300">{draft.title}</strong>
            <p>{draft.description}</p>
            {draftChecks(draft).filter(c => !c[1]).map(([name]) => <p key={name} className="text-amber-300">Review · {name}</p>)}
            <button onClick={() => setTab(1)}>View audit · {score}% →</button>
          </section>
        </div>}
        {tab === 1 && <section>
          <h2>{score}% · {results.length ? "Draft and published pages" : "Draft only"}</h2>
          <p>Two draft length checks and one overall check per sitemap page · Length ranges are suggestions. The score does not measure rankings.</p>
          <button disabled={busy} onClick={() => run(async () => {
            setResults([]);
            setResults(await scan(origin));
            return "Scanned the published pages on this host.";
          })}>{busy ? "Scanning…" : "Scan all pages"}</button>
          {checks.map(([name,ok]) => <div key={name} className="flex justify-between gap-3 border-b border-white/10 py-3">
            {name}<span className={ok ? "text-emerald-300" : "text-amber-300"}>{ok ? "Pass" : "Review"}</span>
          </div>)}
        </section>}
        {(tab === 2 || tab === 3) && (access ?
          <Report key={tab} search={tab === 2} site={access.site} property={access.property} /> :
          <section><h2>{tabs[tab][0]}</h2><p>Sign in and configure Google OAuth to load the last 28 days of {tab === 2 ? "search queries" : "traffic by channel"}.</p></section>)}
        {tab === 4 && access?.role === "admin" && <section>
          <h2>Manage a team member</h2>
          <p>Create the account in Supabase Authentication first. You cannot change your own role.</p>
          <form onSubmit={manage}>
            <label>Supabase user UUID<input name="member" required /></label>
            <label>Access<select name="role"><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="admin">Admin</option><option value="">Remove access</option></select></label>
            <button disabled={busy}>Apply access</button>
          </form>
        </section>}
      </>}
      <p role="status" aria-live="polite">{message}</p>
    </div>
  </main>;
}
