import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Braces, Check, ChevronRight,
  ClipboardList, Code2, Compass, Database, FileText, FolderOpen, LayoutDashboard, LayoutTemplate,
  ListChecks, Menu, Plus, Search, Settings2, Sparkles, Trash2, Users, X, CircleAlert, Loader2, Pencil
} from "lucide-react";
import {
  emptyBrief, emptySpec, methods, platforms, priorities, progress, toMarkdown,
  type Brief, type Project, type Spec, type Requirement, type Story, type Entity,
  type Endpoint, type Stack, type Task, type Risk
} from "@/lib/spec";
import { sampleProject, templates } from "@/lib/sample";

type View = "overview" | "projects" | "templates" | "new" | "detail";
type Tab = "Overview" | "Requirements" | "User stories" | "Data model" | "API design" | "Technology" | "Roadmap";
const tabs: { name: Tab; icon: typeof FileText }[] = [
  { name: "Overview", icon: FileText }, { name: "Requirements", icon: ClipboardList },
  { name: "User stories", icon: Users }, { name: "Data model", icon: Database },
  { name: "API design", icon: Braces }, { name: "Technology", icon: Code2 }, { name: "Roadmap", icon: ListChecks }
];
const nav = [{ name: "Overview", view: "overview", icon: LayoutDashboard }, { name: "Projects", view: "projects", icon: FolderOpen }, { name: "Templates", view: "templates", icon: LayoutTemplate }] as const;

async function api<T>(url: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(url, {
    method, cache: "no-store",
    ...(data === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Something went wrong.");
  return result;
}
function download(filename: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function dateLabel(date: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(date));
}
function errorText(error: unknown) { return error instanceof Error ? error.message : "Something went wrong. Please retry."; }

export default function Workspace() {
  const [view, setView] = useState<View>("overview");
  const [projects, setProjects] = useState<Project[]>([]);
  const [brief, setBrief] = useState<Brief>({ ...emptyBrief });
  const [active, setActive] = useState<Project | null>(null);
  const [tab, setTab] = useState<Tab>("Overview");
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [status, setStatus] = useState({ database: false, ai: false });
  const [storageAvailable, setStorageAvailable] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([api<{ projects: Project[] }>("/api/projects"), api<typeof status>("/api/status")]).then(([p, s]) => {
      if (!alive) return;
      if (p.status === "fulfilled") { setProjects(p.value.projects); setStorageAvailable(true); }
      if (s.status === "fulfilled") setStatus(s.value);
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const shown = useMemo(() => [ ...projects, sampleProject ].filter((p) =>
    (p.brief.name + " " + p.brief.idea + " " + p.brief.platform).toLowerCase().includes(query.toLowerCase())
  ), [projects, query]);

  function leaveAllowed() {
    return !dirty || window.confirm("Leave this unsaved specification? Your edits will be discarded.");
  }
  function navigate(next: View) {
    if (busy || !leaveAllowed()) return;
    setView(next); setError(""); setDrawer(false); setDirty(false); setEditing(false);
  }
  function openProject(project: Project) {
    if (!leaveAllowed()) return;
    setActive(structuredClone(project)); setTab("Overview"); setEditing(false);
    setDirty(false); setError(""); setView("detail"); setDrawer(false);
  }
  function startNew(template?: Brief) {
    if (busy || !leaveAllowed()) return;
    setBrief(template ? { ...template } : { ...emptyBrief });
    setView("new"); setError(""); setEditing(false); setDirty(false); setDrawer(false);
  }
  function updateActive(project: Project) { setActive(project); setDirty(true); }
  function updateSpec<K extends keyof Spec>(key: K, value: Spec[K]) {
    if (!active) return;
    updateActive({ ...active, spec: { ...active.spec, [key]: value } });
  }
  function remember(project: Project) {
    setProjects(p => [project, ...p.filter(x => x.id !== project.id)]);
    setStorageAvailable(true);
  }
  async function generate(event: FormEvent) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const { project } = await api<{ project: Project }>("/api/generate", "POST", brief);
      remember(project); openProject(project); setToast("Specification generated and saved.");
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  function manual() {
    if (brief.name.trim().length < 2 || brief.idea.trim().length < 20) { setError("Enter a project name and a brief of at least 20 characters."); return; }
    openProject({ id: "draft", brief: { ...brief }, spec: structuredClone(emptySpec), completedTasks: [], source: "manual", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    setEditing(true); setDirty(true);
  }
  async function save() {
    if (!active) return;
    setBusy(true); setError("");
    try {
      const isDraft = active.id === "draft" || active.id === sampleProject.id;
      const { project } = await api<{ project: Project }>(
        isDraft ? "/api/projects" : "/api/projects?id=" + encodeURIComponent(active.id),
        isDraft ? "POST" : "PATCH", active
      );
      remember(project); setActive(project); setEditing(false); setDirty(false); setToast("Project saved.");
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!active || active.id === "draft" || active.id === sampleProject.id) return;
    if (!window.confirm(`Delete "${active.brief.name}"? This cannot be undone.`)) return;
    setBusy(true); setError("");
    try {
      await api("/api/projects?id=" + encodeURIComponent(active.id), "DELETE");
      setProjects(p => p.filter(x => x.id !== active.id)); setView("projects");
      setActive(null); setDirty(false); setToast("Project deleted.");
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }
  function exportProject(format: "md" | "json") {
    if (!active) return;
    const slug = active.brief.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "specification";
    download(`${slug}.${format}`, format === "md" ? toMarkdown(active) : JSON.stringify(active, null, 2), format === "md" ? "text/markdown" : "application/json");
    setToast("Export downloaded.");
  }

  const navView = view === "detail" || view === "new" ? "projects" : view;
  const crumb = view === "detail" ? active?.brief.name : view === "new" ? "New project" : nav.find(n => n.view === view)?.name;
  return (
    <div className="app-shell">
      {drawer && <button className="mobile-overlay" aria-label="Close menu" onClick={() => setDrawer(false)} />}
      <aside className={"sidebar " + (drawer ? "open" : "")}>
        <button className="brand" onClick={() => navigate("overview")}><span className="logo"><Compass size={24} strokeWidth={2.3}/></span><span>spec<span className="brand-accent">pilot.</span></span></button>
        <div className="workspace-label"><div className="workspace-avatar">S</div><div><strong>Personal workspace</strong><small>Project planning</small></div></div>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {nav.map(({ name, view: next, icon: Icon }) => <button key={name} className={"nav-item " + (navView === next ? "selected" : "")} aria-current={navView === next ? "page" : undefined} onClick={() => navigate(next)}><Icon size={18}/>{name}</button>)}
        </nav>
        <button className="new-nav" onClick={() => startNew()}><Plus size={18}/> New project</button>
        <div className="sidebar-bottom">
          <div className="integration"><div className="integration-heading"><span className="gemini-dot"><Sparkles size={16}/></span><div><strong>AI generation</strong><small>{loading ? "Checking configuration…" : status.ai ? "Gemini configured" : "Gemini not configured"}</small></div></div><span className={"connection-dot " + (status.ai ? "connected" : "")}/></div>
          <a className="help-link" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer"><Settings2 size={17}/> API configuration <ArrowUpRight size={14}/></a>
          <div className="sidebar-footer">SpecPilot <span>v1.0</span></div>
        </div>
      </aside>
      <section className="main">
        <header className="topbar">
          <button className="mobile-menu icon-button" onClick={() => setDrawer(true)} aria-label="Open navigation"><Menu size={21}/></button>
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{crumb}</strong></div>
          <div className="topbar-right"><span className="status-pill"><span className={"connection-dot " + (storageAvailable ? "connected" : "")}/>{loading ? "Connecting" : storageAvailable ? "Storage ready" : "Storage unavailable"}</span><div className="user-avatar" aria-label="Personal workspace">S</div></div>
        </header>
        <main className="content">
          {error && <div className="alert" role="alert"><CircleAlert size={19}/><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><X size={18}/></button></div>}
          {(view === "overview" || view === "projects") && <>
            <div className="page-heading"><div><div className="eyebrow">{view === "overview" ? "WORKSPACE" : "PROJECT LIBRARY"}</div><h1>{view === "overview" ? "Plan with confidence." : "Your projects"}</h1><p>{view === "overview" ? "Go from a rough idea to a clear, actionable software specification." : "Manage, refine and export your saved project specifications."}</p></div><button className="button primary" onClick={() => startNew()}><Plus size={19}/> New project</button></div>
            {!loading && !storageAvailable && <div className="notice"><CircleAlert size={18}/><span>MongoDB is unavailable. Explore the example specification or create a manual draft; saving and AI generation require a configured database.</span></div>}
            {view === "overview" && <>
              <div className="hero">
                <div className="hero-text"><span className="hero-tag"><Sparkles size={14}/> AI PROJECT PLANNER</span><h2>Every great build<br/>starts with a plan.</h2><p>Describe what you want to create. SpecPilot turns your brief into requirements, a data model, API design and a development roadmap.</p><button className="button hero-button" onClick={() => startNew()}>Create a specification <ArrowRight size={17}/></button></div>
                <div className="hero-art" aria-hidden="true"><div className="art-window"><div className="art-title"><span/><span/><span/><div>PROJECT SPEC</div></div><div className="art-row"><span className="art-icon lavender"><FileText size={18}/></span><div><strong>Requirements</strong><small>Prioritized & testable</small></div><Check size={17}/></div><div className="art-row"><span className="art-icon peach"><Database size={18}/></span><div><strong>Data model</strong><small>Entities & fields</small></div><Check size={17}/></div><div className="art-row"><span className="art-icon pale-green"><Braces size={18}/></span><div><strong>API design</strong><small>Endpoints & actions</small></div><Check size={17}/></div><div className="art-row"><span className="art-icon blue"><ListChecks size={18}/></span><div><strong>Roadmap</strong><small>From idea to release</small></div><Check size={17}/></div></div><div className="art-spark"><Sparkles size={25}/></div></div>
              </div>
              <div className="stats-grid">
                <Stat icon={<FolderOpen size={20}/>} label="Saved projects" value={projects.length} tint="lavender"/>
                <Stat icon={<ClipboardList size={20}/>} label="Requirements" value={projects.reduce((n,p) => n+p.spec.requirements.length,0)} tint="peach"/>
                <Stat icon={<ListChecks size={20}/>} label="Completed tasks" value={projects.reduce((n,p) => n+p.completedTasks.length,0)} tint="pale-green"/>
              </div>
            </>}
            <div className="section-heading"><div><h2>{view === "overview" ? "Recent projects" : "All specifications"}</h2><p>{projects.length ? "Continue where you left off." : "Open the sample or start a new specification."}</p></div>{view === "overview" ? <button className="text-button" onClick={() => navigate("projects")}>View all <ArrowRight size={16}/></button> : <label className="search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search projects" aria-label="Search projects"/></label>}</div>
            <div className="project-grid">{(view === "overview" ? shown.slice(0, 3) : shown).map(project => <ProjectCard key={project.id} project={project} open={() => openProject(project)}/>)}<button className="project-card add-card" onClick={() => startNew()}><span className="add-icon"><Plus size={24}/></span><strong>Start a new project</strong><span>Generate a software specification</span></button></div>
            {view === "overview" && <div className="section-heading bottom-section"><div><h2>Start with a template</h2><p>Use an example brief and make it your own.</p></div><button className="text-button" onClick={() => navigate("templates")}>Browse templates <ArrowRight size={16}/></button></div>}
            {view === "overview" && <TemplateGrid onSelect={startNew}/>}
          </>}
          {view === "templates" && <><div className="page-heading"><div><div className="eyebrow">PROJECT STARTERS</div><h1>Templates</h1><p>Choose a starting brief, personalize the details and generate your own specification.</p></div></div><TemplateGrid onSelect={startNew}/></>}
          {view === "new" && <>
            <button className="text-button back-button" onClick={() => navigate("projects")}><ArrowLeft size={17}/> Back to projects</button>
            <div className="page-heading"><div><h1>Create a project</h1><p>Give SpecPilot some context to generate a useful, realistic development plan.</p></div></div>
            <div className="create-grid">
              <form className="panel brief-form" onSubmit={generate}>
                <div className="panel-title"><span className="feature-icon lavender"><FileText size={21}/></span><div><h2>Project brief</h2><p>Details that shape your specification.</p></div></div>
                <label>Project name <span className="required">*</span><input required minLength={2} maxLength={100} value={brief.name} onChange={e => setBrief(b => ({ ...b, name: e.target.value }))} placeholder="e.g. Campus Event Manager"/></label>
                <label>What do you want to build? <span className="required">*</span><textarea required minLength={20} maxLength={3000} rows={6} value={brief.idea} onChange={e => setBrief(b => ({ ...b, idea: e.target.value }))} placeholder="Describe the problem, the product, and the main features you have in mind."/><span className="field-hint">{brief.idea.length}/3000 characters · Minimum 20</span></label>
                <label>Target audience<input value={brief.audience} onChange={e => setBrief(b => ({ ...b, audience: e.target.value }))} maxLength={300} placeholder="e.g. Freelancers and small agencies"/></label>
                <label>Platform<select value={brief.platform} onChange={e => setBrief(b => ({ ...b, platform: e.target.value }))}>{platforms.map(p => <option key={p}>{p}</option>)}</select></label>
                <label>Constraints or preferences<textarea rows={3} maxLength={1000} value={brief.constraints} onChange={e => setBrief(b => ({ ...b, constraints: e.target.value }))} placeholder="Preferred stack, deadline, budget, or features to avoid."/></label>
                <div className="form-actions"><button type="button" className="button secondary" disabled={busy} onClick={manual}>Create manually</button><button type="submit" className="button primary" disabled={busy}>{busy ? <Loader2 className="spin" size={18}/> : <Sparkles size={18}/>} {busy ? "Generating…" : "Generate specification"}</button></div>
                <p className="field-hint">Generating sends this brief to Gemini. Do not include confidential information or secrets.</p>
              </form>
              <aside className="panel generate-info"><div className="feature-icon lavender"><Sparkles size={23}/></div><h2>What you'll get</h2><p>A structured, editable development blueprint, not just a chat response.</p>{tabs.slice(1).map(({name, icon: Icon}) => <div className="info-line" key={name}><Icon size={19}/>{name}<Check size={15}/></div>)}{!status.ai && <div className="notice compact">Gemini is not configured yet. Add the API key on the server or create a manual specification.</div>}<button className="text-button" disabled={busy} onClick={() => openProject(sampleProject)} type="button">View example specification <ArrowRight size={16}/></button></aside>
            </div>
          </>}
          {view === "detail" && active && <>
            <button className="text-button back-button" onClick={() => navigate("projects")}><ArrowLeft size={17}/> All projects</button>
            <div className="page-heading detail-heading"><div><div className="detail-meta"><span className="badge blue">{active.source === "sample" ? "Example specification" : active.source === "ai" ? "AI generated" : "Manual draft"}</span>{dirty && <span className="badge amber">Unsaved edits</span>}</div><h1>{active.brief.name}</h1><p>{active.brief.platform} · {active.id === "draft" ? "Unsaved project" : "Updated " + dateLabel(active.updatedAt)}</p></div><div className="detail-actions"><button className="button secondary" disabled={busy} onClick={() => setEditing(e => !e)}><Pencil size={17}/>{editing ? "Preview" : "Edit"}</button><button className="button secondary" onClick={() => exportProject("md")}><ArrowDownToLine size={17}/> Markdown</button><button className="button primary" disabled={busy} onClick={save}>{busy ? <Loader2 className="spin" size={17}/> : <Check size={17}/>} {active.id === sampleProject.id ? "Save a copy" : "Save"}</button></div></div>
            <div className="detail-summary"><div className="icon-stat"><ClipboardList size={20}/><div><strong>{active.spec.requirements.length}</strong><small>Requirements</small></div></div><div className="icon-stat"><Database size={20}/><div><strong>{active.spec.entities.length}</strong><small>Data entities</small></div></div><div className="icon-stat"><Braces size={20}/><div><strong>{active.spec.endpoints.length}</strong><small>API endpoints</small></div></div><div className="icon-stat"><ListChecks size={20}/><div><strong>{progress(active)}%</strong><small>Roadmap complete</small></div></div></div>
            <div className="tabs" role="tablist" aria-label="Specification sections">{tabs.map(({name, icon: Icon}) => <button role="tab" aria-selected={tab === name} className={tab === name ? "active" : ""} key={name} onClick={() => setTab(name)}><Icon size={17}/>{name}</button>)}</div>
            <div className={"tab-content " + (busy ? "is-busy" : "")} role="tabpanel">
              {tab === "Overview" && <div className="overview-grid"><article className="panel"><h2>Project overview</h2>{editing ? <><Field label="Project name" value={active.brief.name} onChange={name => updateActive({ ...active, brief: { ...active.brief, name } })}/><Field label="Summary" multiline value={active.spec.summary} onChange={v => updateSpec("summary", v)}/><Field label="Original brief" multiline value={active.brief.idea} onChange={idea => updateActive({ ...active, brief: { ...active.brief, idea } })}/></> : <><p className="body-copy">{active.spec.summary || "No summary yet."}</p><h3>Original brief</h3><p className="body-copy">{active.brief.idea}</p></>}<h3>Goals</h3>{editing ? <TextList value={active.spec.goals} onChange={v => updateSpec("goals",v)}/> : <BulletList values={active.spec.goals}/>}<h3>Assumptions and open questions</h3>{editing ? <TextList value={active.spec.assumptions} onChange={v => updateSpec("assumptions",v)}/> : <BulletList values={active.spec.assumptions}/>}</article><article className="panel"><h2>Target users</h2>{editing ? <TextList value={active.spec.audience} onChange={v => updateSpec("audience",v)}/> : <BulletList values={active.spec.audience}/>}<h3>Risks & mitigations</h3><RecordList<Risk> entries={active.spec.risks} edit={editing} fields={[{key:"title",label:"Risk"},{key:"mitigation",label:"Mitigation", multiline:true}]} blank={{title:"",mitigation:""}} onChange={v => updateSpec("risks",v)} render={r => <><strong>{r.title}</strong><p>{r.mitigation}</p></>} addLabel="Add risk"/></article></div>}
              {tab === "Requirements" && <Section title="Functional requirements" description="Prioritized capabilities and criteria for verifying them."><RecordList<Requirement> entries={active.spec.requirements} edit={editing} fields={[{key:"title",label:"Title"},{key:"priority",label:"Priority",options:priorities},{key:"description",label:"Description",multiline:true},{key:"acceptance",label:"Acceptance criteria",list:true}]} blank={{title:"",description:"",priority:"Must have",acceptance:[]}} onChange={v => updateSpec("requirements",v)} render={(r,i) => <><div className="record-title"><span className="record-id">FR-{String(i+1).padStart(2,"0")}</span><span className={"badge " + (r.priority === "Must have" ? "purple" : r.priority === "Should have" ? "blue" : "neutral")}>{r.priority}</span></div><h3>{r.title}</h3><p>{r.description}</p><h4>Acceptance criteria</h4><BulletList values={r.acceptance}/></>} addLabel="Add requirement"/></Section>}
              {tab === "User stories" && <Section title="User stories" description="Capture the needs and expected outcomes of each user role."><RecordList<Story> entries={active.spec.stories} edit={editing} fields={[{key:"role",label:"Role"},{key:"want",label:"I want"},{key:"benefit",label:"So that"},{key:"criteria",label:"Acceptance criteria",list:true}]} blank={{role:"",want:"",benefit:"",criteria:[]}} onChange={v => updateSpec("stories",v)} render={(r,i) => <><span className="record-id">US-{String(i+1).padStart(2,"0")}</span><h3>As a {r.role}, I want {r.want}</h3><p>So that {r.benefit}.</p><h4>Acceptance criteria</h4><BulletList values={r.criteria}/></>} addLabel="Add user story"/></Section>}
              {tab === "Data model" && <Section title="Database design" description="Suggested entities, attributes, relationships and constraints."><RecordList<Entity> entries={active.spec.entities} edit={editing} fields={[{key:"name",label:"Entity"},{key:"purpose",label:"Purpose"},{key:"fields",label:"Fields (one per line)",list:true}]} blank={{name:"",purpose:"",fields:[]}} onChange={v => updateSpec("entities",v)} render={r => <><div className="record-title"><Database size={19}/><h3>{r.name}</h3></div><p>{r.purpose}</p><div className="schema-list">{r.fields.map((field,i) => <div key={i}><Braces size={15}/><code>{field}</code></div>)}</div></>} addLabel="Add entity"/></Section>}
              {tab === "API design" && <Section title="API endpoints" description="Suggested interface for client and server interactions."><RecordList<Endpoint> entries={active.spec.endpoints} edit={editing} fields={[{key:"method",label:"Method",options:methods},{key:"path",label:"Path"},{key:"description",label:"Description",multiline:true}]} blank={{method:"GET",path:"/api/",description:""}} onChange={v => updateSpec("endpoints",v)} render={r => <><div className="record-title"><span className={"method method-" + r.method.toLowerCase()}>{r.method}</span><code>{r.path}</code></div><p>{r.description}</p></>} addLabel="Add endpoint"/></Section>}
              {tab === "Technology" && <Section title="Technology stack" description="Recommended tools and why they fit this project."><RecordList<Stack> entries={active.spec.stack} edit={editing} fields={[{key:"layer",label:"Layer"},{key:"technology",label:"Technology"},{key:"rationale",label:"Rationale",multiline:true}]} blank={{layer:"",technology:"",rationale:""}} onChange={v => updateSpec("stack",v)} render={r => <><span className="badge neutral">{r.layer}</span><h3>{r.technology}</h3><p>{r.rationale}</p></>} addLabel="Add technology"/></Section>}
              {tab === "Roadmap" && <Section title="Development roadmap" description="Track implementation as you complete milestones."><div className="roadmap-progress"><span>{active.completedTasks.length} of {active.spec.tasks.length} tasks complete</span><strong>{progress(active)}%</strong><div className="progress-track"><div style={{width:progress(active)+"%"}}/></div></div><RecordList<Task> entries={active.spec.tasks} edit={editing} fields={[{key:"title",label:"Task"},{key:"phase",label:"Phase"},{key:"description",label:"Description",multiline:true},{key:"estimate",label:"Estimate"}]} blank={{title:"",phase:"",description:"",estimate:""}} onChange={(v, removedIndex) => updateActive({...active,spec:{...active.spec,tasks:v},completedTasks: removedIndex === undefined ? active.completedTasks : active.completedTasks.filter(i => i !== removedIndex).map(i => i > removedIndex ? i - 1 : i)})} render={(r,i) => <div className="task"><button className={"task-checkbox " + (active.completedTasks.includes(i) ? "checked" : "")} aria-label={active.completedTasks.includes(i) ? "Mark incomplete" : "Mark complete"} aria-pressed={active.completedTasks.includes(i)} onClick={() => updateActive({...active,completedTasks: active.completedTasks.includes(i) ? active.completedTasks.filter(n=>n!==i) : [...active.completedTasks,i]})}>{active.completedTasks.includes(i) && <Check size={16}/>}</button><div><span className="badge neutral">{r.phase}</span><h3>{r.title}</h3><p>{r.description}</p><small className="field-hint">{r.estimate}</small></div></div>} addLabel="Add task"/></Section>}
            </div>
            <div className="detail-footer"><span>Review generated recommendations before implementation.</span><div><button className="text-button" onClick={() => exportProject("json")}><ArrowDownToLine size={16}/> Export JSON</button>{active.id !== "draft" && active.id !== sampleProject.id && <button className="text-button danger" disabled={busy} onClick={remove}><Trash2 size={16}/> Delete project</button>}</div></div>
          </>}
        </main>
      </section>
      {toast && <div className="toast" role="status"><Check size={18}/>{toast}<button onClick={() => setToast("")} aria-label="Dismiss notification"><X size={17}/></button></div>}
    </div>
  );
}

function Stat({ icon, label, value, tint }: { icon: ReactNode; label: string; value: number; tint: string }) {
  return <div className="stat-card"><span className={"feature-icon " + tint}>{icon}</span><div><span>{label}</span><strong>{value}</strong></div></div>;
}
function ProjectCard({ project, open }: { project: Project; open: () => void }) {
  return <button className="project-card" onClick={open}><div className="project-card-top"><span className="feature-icon lavender"><FolderOpen size={22}/></span><span className="badge neutral">{project.source === "sample" ? "Sample" : project.source === "ai" ? "AI" : "Manual"}</span></div><h3>{project.brief.name}</h3><p>{project.spec.summary || project.brief.idea}</p><div className="card-counts"><span><ClipboardList size={15}/> {project.spec.requirements.length} requirements</span><span><ListChecks size={15}/> {project.spec.tasks.length} tasks</span></div><div className="card-footer"><div className="mini-progress"><div style={{ width: progress(project) + "%" }}/></div><small>{progress(project)}%</small><ArrowUpRight size={18}/></div></button>;
}
function TemplateGrid({ onSelect }: { onSelect: (brief: Brief) => void }) {
  const icons = [BookOpen, Users, Code2];
  return <div className="template-grid">{templates.map((template,i) => {const Icon = icons[i];return <button className="template-card" key={template.title} onClick={() => onSelect(template.brief)}><span className={"feature-icon " + ["lavender","peach","pale-green"][i]}><Icon size={20}/></span><span><strong>{template.title}</strong><small>{template.category}</small></span><ArrowRight size={18}/></button>})}</div>;
}
function Field({ label, value, onChange, multiline, options }: {label:string;value:string;onChange:(v:string)=>void;multiline?:boolean;options?:readonly string[]}) {
  return <label className="edit-field">{label}{options ? <select value={value} onChange={e=>onChange(e.target.value)}>{options.map(x=><option key={x}>{x}</option>)}</select> : multiline ? <textarea rows={3} value={value} onChange={e=>onChange(e.target.value)}/> : <input value={value} onChange={e=>onChange(e.target.value)}/>}</label>;
}
function TextList({ value, onChange }: {value:string[];onChange:(v:string[])=>void}) {
  return <textarea className="list-editor" aria-label="List of items, one per line" placeholder="One item per line" rows={Math.max(3,value.length+1)} value={value.join("\n")} onChange={e=>onChange(e.target.value.split("\n"))}/>;
}
function BulletList({ values }: {values:string[]}) {
  return values.some(Boolean) ? <ul className="bullet-list">{values.filter(Boolean).map((v,i)=><li key={i}>{v}</li>)}</ul> : <p className="muted">No items yet.</p>;
}
function Section({ title, description, children }: {title:string;description:string;children:ReactNode}) {
  return <article className="panel section-panel"><h2>{title}</h2><p className="section-description">{description}</p>{children}</article>;
}
type EditorField<T> = { key: keyof T; label: string; list?:boolean; multiline?:boolean; options?:readonly string[] };
function RecordList<T extends object>({entries,edit,fields,blank,onChange,render,addLabel}: {entries:T[];edit:boolean;fields:EditorField<T>[];blank:T;onChange:(items:T[], removedIndex?:number)=>void;render:(record:T,index:number)=>ReactNode;addLabel:string}) {
  function update(index:number,key:keyof T,value:string|string[]) { onChange(entries.map((record,i)=>i===index?{...record,[key]:value}:record)); }
  return <div className="records">{entries.map((record,i)=><div className="record-card" key={i}>{edit ? <><div className="record-title"><span className="record-id">Item {i+1}</span><button className="icon-button danger" aria-label="Remove item" onClick={()=>onChange(entries.filter((_,n)=>n!==i), i)}><Trash2 size={17}/></button></div>{fields.map(f=>f.list ? <div className="edit-field" key={String(f.key)}><span>{f.label}</span><TextList value={record[f.key] as string[]} onChange={v=>update(i,f.key,v)}/></div>:<Field key={String(f.key)} label={f.label} value={String(record[f.key])} onChange={v=>update(i,f.key,v)} multiline={f.multiline} options={f.options}/>)}</> : render(record,i)}</div>)}{!entries.length&&!edit&&<p className="muted">No items yet. Select Edit to add details.</p>}{edit&&<button className="button secondary" disabled={entries.length >= 40} onClick={()=>onChange([...entries,structuredClone(blank)])}><Plus size={17}/>{addLabel}</button>}</div>;
}
