import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  GraduationCap,
  Plus,
  Shield,
  Users,
  Pencil,
  Trash2,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { fetchFromApi } from "@/api";

import { AcademicWorkflow } from "@/components/pfe/AcademicWorkflow";
import { DashboardLayout } from "@/components/pfe/DashboardLayout";

const initialStats = [
  { label: "Departments", value: "0", icon: Building2, tone: "text-chart-3", bg: "bg-chart-3/15" },
  { label: "Filières", value: "0", icon: BookOpen, tone: "text-chart-4", bg: "bg-chart-4/15" },
  { label: "Teams", value: "0", icon: Users, tone: "text-success", bg: "bg-success/15" },
  { label: "Topics", value: "0", icon: FileText, tone: "text-warning", bg: "bg-warning/15" },
  { label: "Defenses", value: "0", icon: Shield, tone: "text-destructive", bg: "bg-destructive/15" },
  { label: "Approved", value: "0", icon: CheckCircle2, tone: "text-success", bg: "bg-success/15" },
];

const quickActions = [
  { icon: Building2, label: "New Department", tone: "text-chart-3", bg: "bg-chart-3/15", path: "/departments" },
  { icon: BookOpen, label: "Manage Filières", tone: "text-chart-4", bg: "bg-chart-4/15", path: "/filieres" },
  { icon: Shield, label: "Schedule Defense", tone: "text-success", bg: "bg-success/15", path: "/defenses" },
  { icon: BarChart3, label: "View Analytics", tone: "text-warning", bg: "bg-warning/15", path: "/analytics" },
];

import { useUser } from "@/context/UserContext";

type Milestone = { id: number; name: string; startDate: string; endDate: string; };

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const TODAY = Date.now();
const initialMilestones: Milestone[] = [
  {
    id: 1,
    name: "Final Report Submission",
    startDate: new Date(TODAY - 43 * MS_PER_DAY).toISOString().split("T")[0],
    endDate: new Date(TODAY + 59 * MS_PER_DAY).toISOString().split("T")[0]
  }
];

function loadMilestones() {
  try {
    const m = localStorage.getItem("pfe_milestones");
    if (m) return JSON.parse(m);
  } catch { }
  return initialMilestones;
}
function saveMilestones(m: Milestone[]) {
  try { localStorage.setItem("pfe_milestones", JSON.stringify(m)); } catch { }
}

type AnnouncementData = { id?: number; title: string; body: string; time: string; };
type TeamData = { id?: number; name: string; supervisor?: string; status: string; };

export default function DashboardPage() {
  const navigate = useNavigate();
  const { profile } = useUser();

  const [stats, setStats] = useState(initialStats);
  const [activeStep, setActiveStep] = useState(1);
  const [topicOverview, setTopicOverview] = useState([
    ["Approved", "0 / 0", "0%", "bg-success"],
    ["Pending Review", "0 / 0", "0%", "bg-warning"],
    ["Submitted Teams", "0 / 0", "0%", "bg-chart-3"],
    ["Defenses Done", "0 / 0", "0%", "bg-chart-4"],
  ]);

  const [milestones, setMilestones] = useState<Milestone[]>(loadMilestones);
  const [openM, setOpenM] = useState(false);
  const [editM, setEditM] = useState<Milestone | null>(null);
  const [delM, setDelM] = useState<Milestone | null>(null);
  const [mName, setMName] = useState("");
  const [mStart, setMStart] = useState("");
  const [mEnd, setMEnd] = useState("");

  function openAddM() { setMName(""); setMStart(""); setMEnd(""); setOpenM(true); }
  function openEditM(m: Milestone) { setMName(m.name); setMStart(m.startDate); setMEnd(m.endDate); setEditM(m); }

  function handleSaveM(e: React.FormEvent) {
    e.preventDefault();
    if (new Date(mStart) >= new Date(mEnd)) {
      toast.error("End date must be after start date");
      return;
    }
    let next: Milestone[];
    if (editM) {
      next = milestones.map((m) => m.id === editM.id ? { ...m, name: mName, startDate: mStart, endDate: mEnd } : m);
      toast.success("Milestone updated");
      setEditM(null);
    } else {
      next = [...milestones, { id: Date.now(), name: mName, startDate: mStart, endDate: mEnd }];
      toast.success("Milestone added");
      setOpenM(false);
    }
    setMilestones(next); saveMilestones(next);
  }

  function handleDeleteM() {
    if (!delM) return;
    const next = milestones.filter((m) => m.id !== delM.id);
    setMilestones(next); saveMilestones(next);
    toast.success("Milestone deleted"); setDelM(null);
  }

  const isAdmin = profile.role === "Admin" || profile.role === "Administrator";

  const [anns, setAnns] = useState<AnnouncementData[]>([]);
  const [openA, setOpenA] = useState(false);
  const [editA, setEditA] = useState<AnnouncementData | null>(null);
  const [delA, setDelA] = useState<AnnouncementData | null>(null);
  const [aTitle, setATitle] = useState("");
  const [aBody, setABody] = useState("");

  function openAddA() { setATitle(""); setABody(""); setOpenA(true); }
  function openEditA(a: AnnouncementData) { setATitle(a.title); setABody(a.body); setEditA(a); }
  function handleSaveA(e: React.FormEvent) {
    e.preventDefault();
    if (editA) {
      setAnns(anns.map((a) => a.id === editA.id ? { ...a, title: aTitle, body: aBody } : a));
      toast.success("Announcement updated"); setEditA(null);
    } else {
      setAnns([...anns, { id: Date.now(), title: aTitle, body: aBody, time: "Just now" }]);
      toast.success("Announcement added"); setOpenA(false);
    }
  }
  function handleDeleteA() {
    if (delA) { setAnns(anns.filter((a) => a.id !== delA.id)); toast.success("Announcement deleted"); setDelA(null); }
  }

  const [teams, setTeams] = useState<TeamData[]>([]);
  const [openT, setOpenT] = useState(false);
  const [editT, setEditT] = useState<TeamData | null>(null);
  const [delT, setDelT] = useState<TeamData | null>(null);
  const [tName, setTName] = useState("");
  const [tSup, setTSup] = useState("");
  const [tStatus, setTStatus] = useState("Active");

  function openAddT() { setTName(""); setTSup(""); setTStatus("Active"); setOpenT(true); }
  function openEditT(t: TeamData) { setTName(t.name); setTSup(t.supervisor); setTStatus(t.status); setEditT(t); }
  function handleSaveT(e: React.FormEvent) {
    e.preventDefault();
    if (editT) {
      setTeams(teams.map((t) => t.id === editT.id ? { ...t, name: tName, supervisor: tSup, status: tStatus } : t));
      toast.success("Team updated"); setEditT(null);
    } else {
      setTeams([...teams, { id: Date.now(), name: tName, supervisor: tSup, status: tStatus }]);
      toast.success("Team added"); setOpenT(false);
    }
  }
  function handleDeleteT() {
    if (delT) { setTeams(teams.filter((t) => t.id !== delT.id)); toast.success("Team deleted"); setDelT(null); }
  }

  useEffect(() => {
    Promise.all([
      fetchFromApi("/departments/").catch(() => []),
      fetchFromApi("/filieres/").catch(() => []),
      fetchFromApi("/teams/").catch(() => []),
      fetchFromApi("/topics/").catch(() => []),
      fetchFromApi("/defenses/").catch(() => []),
      fetchFromApi("/announcements/").catch(() => []),
      fetchFromApi("/academic-years/").catch(() => []),
    ]).then(([deps, fils, tms, tops, defs, fetchedAnns, ays]) => {
      if (isAdmin) {
        setStats([
          { label: "Departments", value: deps.length.toString(), icon: Building2, tone: "text-chart-3", bg: "bg-chart-3/15" },
          { label: "Filières", value: fils.length.toString(), icon: BookOpen, tone: "text-chart-4", bg: "bg-chart-4/15" },
          { label: "Teams", value: tms.length.toString(), icon: Users, tone: "text-success", bg: "bg-success/15" },
          { label: "Topics", value: tops.length.toString(), icon: FileText, tone: "text-warning", bg: "bg-warning/15" },
          { label: "Defenses", value: defs.filter((d: any) => d.status === "Done").length.toString(), icon: Shield, tone: "text-destructive", bg: "bg-destructive/15" },
          { label: "Approved", value: tops.filter((t: any) => t.status === "Approved" || t.status === "Accepted").length.toString(), icon: CheckCircle2, tone: "text-success", bg: "bg-success/15" },
        ]);
      } else {
        const myTeam = tms.length > 0 ? tms[0] : null;
        const myTopic = tops.find((t:any) => myTeam && t.assignedTeam === myTeam.name);
        const myDefense = defs.length > 0 ? defs[0] : null;

        setStats([
          { label: "My Team", value: myTeam ? myTeam.status : "No Team", icon: Users, tone: "text-chart-3", bg: "bg-chart-3/15" },
          { label: "My Topic", value: myTopic ? "Selected" : "Not Selected", icon: BookOpen, tone: "text-chart-4", bg: "bg-chart-4/15" },
          { label: "My Defense", value: myDefense ? myDefense.status : "Pending", icon: Shield, tone: "text-warning", bg: "bg-warning/15" },
          { label: "Available Topics", value: tops.filter((t: any) => t.status === "Approved" && !t.assignedTeam).length.toString(), icon: FileText, tone: "text-success", bg: "bg-success/15" },
        ]);
      }
      
      const totalTops = tops.length || 1;
      const approvedTops = tops.filter((t: any) => t.status === "Approved" || t.status === "Accepted").length;
      const pendingTops = tops.filter((t: any) => t.status === "Proposed" || t.status === "Pending").length;
      
      const totalTms = tms.length || 1;
      const submittedTms = tms.filter((t: any) => t.status === "Submitted" || t.status === "Done").length;
      const defensesDone = defs.filter((d: any) => d.status === "Done").length;

      setTopicOverview([
        ["Approved", `${approvedTops} / ${tops.length}`, `${Math.round((approvedTops/totalTops)*100)}%`, "bg-success"],
        ["Pending Review", `${pendingTops} / ${tops.length}`, `${Math.round((pendingTops/totalTops)*100)}%`, "bg-warning"],
        ["Submitted Teams", `${submittedTms} / ${tms.length}`, `${Math.round((submittedTms/totalTms)*100)}%`, "bg-chart-3"],
        ["Defenses Done", `${defensesDone} / ${tms.length}`, `${Math.round((defensesDone/totalTms)*100)}%`, "bg-chart-4"],
      ]);

      setAnns(fetchedAnns);
      setTeams(tms);
      const activeYear = ays.find((y: any) => y.active);
      if (activeYear) setActiveStep(activeYear.step);
    });
  }, []);

  const AnnouncementForm = (
    <>
      <Field label="Title" id="a-title"><input id="a-title" className={inputCls} value={aTitle} onChange={e => setATitle(e.target.value)} required /></Field>
      <Field label="Content" id="a-body"><textarea id="a-body" className={inputCls} value={aBody} onChange={e => setABody(e.target.value)} required rows={3} /></Field>
    </>
  );

  const TeamForm = (
    <>
      <Field label="Team Name" id="t-name"><input id="t-name" className={inputCls} value={tName} onChange={e => setTName(e.target.value)} required /></Field>
      <Field label="Supervisor" id="t-sup"><input id="t-sup" className={inputCls} value={tSup} onChange={e => setTSup(e.target.value)} required /></Field>
      <Field label="Status" id="t-status">
        <select id="t-status" className={inputCls} value={tStatus} onChange={e => setTStatus(e.target.value)} required>
          <option value="Active">Active</option>
          <option value="Submitted">Submitted</option>
          <option value="Defense Scheduled">Defense Scheduled</option>
          <option value="Approved">Approved</option>
        </select>
      </Field>
    </>
  );

  const MilestoneForm = (
    <>
      <Field label="Milestone Name" id="m-name"><input id="m-name" className={inputCls} placeholder="e.g. Final Report Due" value={mName} onChange={(e) => setMName(e.target.value)} required /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Start Date" id="m-start"><input id="m-start" type="date" className={inputCls} value={mStart} onChange={(e) => setMStart(e.target.value)} required /></Field>
        <Field label="End Date" id="m-end"><input id="m-end" type="date" className={inputCls} value={mEnd} onChange={(e) => setMEnd(e.target.value)} required /></Field>
      </div>
    </>
  );

  return (
    <DashboardLayout activePage="dashboard">
      <div className="space-y-5">
        {/* Top Split: Hero & Milestones */}
        <div className="grid gap-5 xl:grid-cols-2">
          {/* Left: Hero card */}
          <section className="flex flex-col overflow-hidden rounded-lg bg-dashboard-card text-foreground shadow-elegant">
            <div className="academic-grid h-24 bg-secondary opacity-80" />
            <div className="relative flex-1 p-6 pt-0">
              <div className={`-mt-12 mb-5 flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-dashboard-card text-3xl font-bold text-white shadow-lg ${profile.avatarImg ? '' : profile.avatarColor}`}>
                {profile.avatarImg ? (
                  <img src={profile.avatarImg} alt="Avatar" className="h-full w-full rounded-full object-cover" />
                ) : (
                  profile.initials
                )}
              </div>
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <h1 className="font-body text-xl font-bold">{profile.name}</h1>
                  <p className="text-sm text-muted-foreground">{profile.role}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                  <span className="rounded-full border border-border bg-surface px-3 py-1.5">April 23, 2026</span>
                  <span className="rounded-full border border-border bg-surface px-3 py-1.5">6 active teams</span>
                </div>
              </div>
              <p className="mt-4 rounded-md border border-border bg-surface px-4 py-2 text-sm text-muted-foreground">
                Academic Year 2025-2026 — Currently on Step {activeStep}
              </p>
            </div>
          </section>

          {/* Right: Milestones Widget */}
          <section className="flex flex-col overflow-hidden rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm max-h-[330px]">
            <div className="mb-4 flex shrink-0 items-center justify-between border-b border-border/40 pb-3">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Calendar className="h-5 w-5 text-chart-3" /> Milestones
              </h2>
              {isAdmin && (
                <button type="button" onClick={openAddM} className="flex h-7 w-7 items-center justify-center rounded border border-border bg-surface text-muted-foreground hover:bg-secondary hover:text-foreground transition">
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto pr-2 custom-scrollbar">
              {milestones.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No milestones added yet.</p>}
              {milestones.map((m) => {
                const start = new Date(m.startDate).getTime();
                const end = new Date(m.endDate).getTime();
                const totalDays = Math.max(1, Math.round((end - start) / MS_PER_DAY));
                const elapsedDays = Math.max(0, Math.min(totalDays, Math.round((TODAY - start) / MS_PER_DAY)));
                const pct = Math.round((elapsedDays / totalDays) * 100);
                
                const r = 36;
                const circ = 2 * Math.PI * r;
                const offset = circ - (pct / 100) * circ;
                
                const formattedEnd = new Date(m.endDate).toLocaleDateString("en-GB", { day: '2-digit', month: '2-digit', year: 'numeric' });

                return (
                  <article key={m.id} className="relative rounded-xl border border-border/60 bg-surface/30 p-4">
                    {/* Top bar */}
                    <div className="mb-4 flex items-center justify-between border-b border-border/40 pb-3">
                      <div>
                        <p className="text-xs text-muted-foreground">{m.name}</p>
                        <p className="text-sm font-bold text-dashboard-foreground">{formattedEnd}</p>
                      </div>
                      {isAdmin && (
                        <div className="flex gap-1">
                          <button type="button" onClick={() => openEditM(m)} className="flex h-7 w-7 items-center justify-center rounded hover:bg-chart-3/15 hover:text-chart-3 text-muted-foreground transition"><Pencil className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => setDelM(m)} className="flex h-7 w-7 items-center justify-center rounded hover:bg-destructive/15 hover:text-destructive text-muted-foreground transition"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      )}
                    </div>

                    {/* Circular Progress */}
                    <div className="flex items-center gap-6">
                      <div className="relative flex shrink-0 items-center justify-center">
                        <svg className="h-[84px] w-[84px] -rotate-90 transform" viewBox="0 0 80 80">
                          <circle cx="40" cy="40" r={r} className="fill-none stroke-secondary" strokeWidth="6" />
                          <circle cx="40" cy="40" r={r} className="fill-none stroke-chart-3" strokeWidth="6" strokeLinecap="round" style={{ strokeDasharray: circ, strokeDashoffset: offset, transition: "stroke-dashoffset 1s ease-in-out" }} />
                        </svg>
                        <div className="absolute flex flex-col items-center justify-center text-center">
                          <span className="text-lg font-bold text-chart-3 leading-none">{elapsedDays}</span>
                          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mt-0.5">days</span>
                        </div>
                      </div>
                      
                      <div className="flex-1">
                        <p className="text-sm font-medium text-foreground">Elapsed time</p>
                        <p className="text-xs text-muted-foreground mt-0.5">On {totalDays} total days</p>
                        <div className="mt-3 flex items-center gap-2">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                            <div className="h-full rounded-full bg-chart-3" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs font-medium text-muted-foreground">{pct}%</span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* Stats */}
        <section className={`grid gap-3 sm:grid-cols-2 ${isAdmin ? 'xl:grid-cols-6' : 'xl:grid-cols-4'}`} aria-label="Metrics">
          {stats.map((item, index) => (
            <article key={index} className="rounded-lg bg-dashboard-card p-4 text-foreground shadow-sm">
              <div className={`mb-5 flex h-9 w-9 items-center justify-center rounded-lg ${item.bg}`}>
                <item.icon className={`h-5 w-5 ${item.tone}`} />
              </div>
              <p className="text-2xl font-bold leading-none">{item.value}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.label}</p>
            </article>
          ))}
        </section>

        {/* Main Content + Widgets */}
        <div className="grid gap-5 xl:grid-cols-[2fr_0.98fr]">
          
          {/* Left Column */}
          <div className="space-y-5">
            <Widget title="Announcements" action="View all" onAction={() => navigate("/announcements")}>
              {anns.length === 0 && <p className="text-sm text-muted-foreground text-center py-2">No announcements.</p>}
              {anns.map(a => (
                <div key={a.id} className="group relative">
                  <Announcement title={a.title} body={a.body} time={a.time} />
                  {isAdmin && (
                    <div className="absolute right-2 top-2 hidden gap-1 group-hover:flex">
                      <button onClick={() => openEditA(a)} className="flex h-7 w-7 items-center justify-center rounded bg-surface border border-border text-muted-foreground hover:text-chart-3 transition"><Pencil className="h-3.5 w-3.5" /></button>
                      <button onClick={() => setDelA(a)} className="flex h-7 w-7 items-center justify-center rounded bg-surface border border-border text-muted-foreground hover:text-destructive transition"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  )}
                </div>
              ))}
              {isAdmin && (
                <button
                  className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                  type="button"
                  onClick={openAddA}
                >
                  <Plus className="h-4 w-4" /> New Announcement
                </button>
              )}
            </Widget>

            {isAdmin && (
              <Widget title="Recent Teams" action="View all" onAction={() => navigate("/teams")}>
                {teams.length === 0 && <p className="text-sm text-muted-foreground text-center py-2">No teams.</p>}
                {teams.map((t) => (
                  <div key={t.id} className="group relative flex w-full items-center gap-3 rounded-lg bg-surface p-3 text-left transition hover:bg-secondary">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-chart-3/15 text-chart-3">
                      <GraduationCap className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.supervisor}</p>
                    </div>
                    <p className={`text-xs text-muted-foreground ${isAdmin ? "pr-14" : ""}`}>{t.status}</p>
                    
                    {isAdmin && (
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 hidden gap-1 group-hover:flex bg-surface p-1 rounded-md shadow-sm">
                        <button type="button" onClick={() => openEditT(t)} className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-chart-3 transition"><Pencil className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => setDelT(t)} className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-destructive transition"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    )}
                  </div>
                ))}
                {isAdmin && (
                  <button
                    className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                    type="button"
                    onClick={openAddT}
                  >
                    <Plus className="h-4 w-4" /> New Team
                  </button>
                )}
              </Widget>
            )}

            {isAdmin && (
              <section className="rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
                <h2 className="mb-6 text-lg font-bold">Topic Overview</h2>
                {topicOverview.map(([label, value, width, color]) => (
                  <div key={label} className="mb-4 last:mb-0">
                    <div className="mb-2 flex justify-between text-sm text-muted-foreground">
                      <span>{label}</span>
                      <span className="font-mono text-foreground">{value}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div className={`h-full rounded-full ${color}`} style={{ width }} />
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>

          <aside className="space-y-5">
            {/* PFE Workflow Progress */}
            <section className="self-start rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
              <h2 className="mb-7 text-lg font-bold">PFE Workflow Progress</h2>
              <AcademicWorkflow light activeStep={activeStep} />
            </section>

            {/* Quick Actions */}
            {isAdmin && (
              <section className="rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
                <h2 className="mb-5 text-lg font-bold">Quick Actions</h2>
                <div className="grid gap-3 grid-cols-2">
                  {quickActions.map(({ icon: Icon, label, tone, bg, path }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => navigate(path)}
                      className="rounded-lg border border-border bg-surface px-4 py-6 text-center text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                    >
                      <span className={`mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg ${bg}`}>
                        <Icon className={`h-5 w-5 ${tone}`} />
                      </span>
                      {label}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>

      </div>

      <Modal open={openM} onClose={() => setOpenM(false)} title="Add Milestone"><form onSubmit={handleSaveM}>{MilestoneForm}<SubmitBtn label="Add Milestone" /></form></Modal>
      <Modal open={!!editM} onClose={() => setEditM(null)} title="Edit Milestone"><form onSubmit={handleSaveM}>{MilestoneForm}<SubmitBtn label="Save Changes" /></form></Modal>
      <ConfirmDialog open={!!delM} title="Delete Milestone" message={`Are you sure you want to delete "${delM?.name}"?`} onConfirm={handleDeleteM} onCancel={() => setDelM(null)} />

      <Modal open={openA} onClose={() => setOpenA(false)} title="New Announcement"><form onSubmit={handleSaveA}>{AnnouncementForm}<SubmitBtn label="Post Announcement" /></form></Modal>
      <Modal open={!!editA} onClose={() => setEditA(null)} title="Edit Announcement"><form onSubmit={handleSaveA}>{AnnouncementForm}<SubmitBtn label="Save Changes" /></form></Modal>
      <ConfirmDialog open={!!delA} title="Delete Announcement" message={`Are you sure you want to delete "${delA?.title}"?`} onConfirm={handleDeleteA} onCancel={() => setDelA(null)} />

      <Modal open={openT} onClose={() => setOpenT(false)} title="New Team"><form onSubmit={handleSaveT}>{TeamForm}<SubmitBtn label="Add Team" /></form></Modal>
      <Modal open={!!editT} onClose={() => setEditT(null)} title="Edit Team"><form onSubmit={handleSaveT}>{TeamForm}<SubmitBtn label="Save Changes" /></form></Modal>
      <ConfirmDialog open={!!delT} title="Delete Team" message={`Are you sure you want to delete "${delT?.name}"?`} onConfirm={handleDeleteT} onCancel={() => setDelT(null)} />

    </DashboardLayout>
  );
}

function Widget({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action: string;
  onAction?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        <button className="text-sm text-chart-3 transition hover:text-chart-3/80" type="button" onClick={onAction}>
          {action} →
        </button>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Announcement({ title, body, time }: { title: string; body: string; time: string }) {
  return (
    <article className="rounded-lg bg-surface p-3">
      <div className="flex gap-3">
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warning" />
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{body}</p>
          <p className="mt-1 text-xs text-muted-foreground">{time}</p>
        </div>
      </div>
    </article>
  );
}
