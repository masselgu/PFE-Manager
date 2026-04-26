import { useState, useEffect, useRef } from "react";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import {
  Shield, Upload, Users, FileText, Calendar, BarChart3,
  CheckCircle2, Clock, AlertCircle, BookOpen, Crown,
  ChevronRight, Download, RefreshCw, X, Check,
  GraduationCap, UserCheck, Building2, Megaphone, Search as SearchIcon
} from "lucide-react";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { useUser } from "@/context/UserContext";
import { useNavigate } from "react-router-dom";

/* ─── Types ─────────────────────────────────────────── */
type ImportResult = { created: number; updated: number; errors: { row: number; reason: string }[] } | null;
type EncadrantTeam = { id: number; name: string; filiere: string; members: string[]; topic: string; status: string; encadrant: string };
type WhitelistEntry = { id: number; full_name: string; email: string; role: string; responsibilities: string[]; is_active: boolean };
type TopicItem = { id: number; title: string; status: string; proposer: string; filiere: string };
type DefenseItem = { id: number; team: string; date: string; room: string; status: string; grade: number | null };
type StatsData = { departments: number; filieres: number; teams: number; topics: number; defenses_done: number; pending_topics: number; active_students: number; active_teachers: number };

/* ─── Status badge ───────────────────────────────────── */
const StatusBadge = ({ status }: { status: string }) => {
  const map: Record<string, string> = {
    Approved: "bg-success/15 text-success",
    Proposed: "bg-warning/15 text-warning",
    Pending: "bg-warning/15 text-warning",
    Rejected: "bg-destructive/15 text-destructive",
    Selected: "bg-blue-500/15 text-blue-400",
    Done: "bg-success/15 text-success",
    Scheduled: "bg-blue-500/15 text-blue-400",
    Active: "bg-chart-3/15 text-chart-3",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${map[status] || "bg-secondary text-muted-foreground"}`}>
      {status}
    </span>
  );
};

/* ─── Section card ───────────────────────────────────── */
const Card = ({ title, icon: Icon, iconColor, children, action, onAction }: {
  title: string; icon: any; iconColor: string;
  children: React.ReactNode; action?: string; onAction?: () => void;
}) => (
  <section className="rounded-xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
    <div className="mb-5 flex items-center justify-between">
      <h2 className="flex items-center gap-2 text-base font-bold">
        <Icon className={`h-4 w-4 ${iconColor}`} /> {title}
      </h2>
      {action && (
        <button onClick={onAction} className="flex items-center gap-1 text-xs text-chart-3 hover:text-chart-3/80 transition-colors">
          {action} <ChevronRight className="h-3 w-3" />
        </button>
      )}
    </div>
    {children}
  </section>
);

export default function AdminPage() {
  const { profile } = useUser();
  const navigate = useNavigate();
  const isAdmin = profile?.role === "Admin";

  /* Stats */
  const [stats, setStats] = useState<StatsData>({ departments: 0, filieres: 0, teams: 0, topics: 0, defenses_done: 0, pending_topics: 0, active_students: 0, active_teachers: 0 });

  /* CSV Import */
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult>(null);
  const [csvPreview, setCsvPreview] = useState<any[]>([]);

  /* Topics */
  const [topics, setTopics] = useState<TopicItem[]>([]);

  /* Defenses */
  const [defenses, setDefenses] = useState<DefenseItem[]>([]);

  /* Encadrant view */
  const [encadrants, setEncadrants] = useState<WhitelistEntry[]>([]);
  const [selectedEncadrant, setSelectedEncadrant] = useState<string>("");
  const [encadrantTeams, setEncadrantTeams] = useState<EncadrantTeam[]>([]);
  const [loadingEnc, setLoadingEnc] = useState(false);

  /* Quick Lookup */
  const [lookupResults, setLookupResults] = useState<any[]>([]);

  /* ── Load all data ── */
  useEffect(() => {
    Promise.all([
      fetchFromApi("/departments/").catch(() => []),
      fetchFromApi("/filieres/").catch(() => []),
      fetchFromApi("/teams/").catch(() => []),
      fetchFromApi("/topics/").catch(() => []),
      fetchFromApi("/defenses/").catch(() => []),
      fetchFromApi("/auth/whitelist/").catch(() => []),
    ]).then(([depts, fils, teams, tops, defs, whitelist]) => {
      const students = whitelist.filter((u: WhitelistEntry) => u.role === "Student" && u.is_active);
      const teachers = whitelist.filter((u: WhitelistEntry) => u.role === "Teacher" && u.is_active);
      const encList = whitelist.filter((u: WhitelistEntry) =>
        u.role === "Teacher" && u.responsibilities?.includes("Encadrant")
      );
      setEncadrants(encList);
      setStats({
        departments: depts.length,
        filieres: fils.length,
        teams: teams.length,
        topics: tops.length,
        defenses_done: defs.filter((d: any) => d.status === "Done").length,
        pending_topics: tops.filter((t: any) => t.status === "Proposed" || t.status === "Pending").length,
        active_students: students.length,
        active_teachers: teachers.length,
      });
      setTopics(tops.slice(0, 10));
      setDefenses(defs.slice(0, 8));
    });
  }, []);

  /* ── CSV Parse ── */
  function parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { inQuotes = !inQuotes; continue; }
      if (ch === "," && !inQuotes) { result.push(current.trim()); current = ""; continue; }
      current += ch;
    }
    result.push(current.trim());
    return result;
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.trim().split("\n").filter(Boolean);
      if (lines.length < 2) { toast.error("CSV must have a header row and at least one data row."); return; }
      const headers = parseCSVLine(lines[0]);
      const rows = lines.slice(1).map((line) => {
        const values = parseCSVLine(line);
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => { obj[h.toLowerCase().replace(/\s+/g, "_")] = values[i] || ""; });
        return obj;
      });
      setCsvPreview(rows.slice(0, 5));
      setImportResult(null);
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    const file = fileRef.current?.files?.[0];
    if (!file) { toast.error("Please select a CSV file first."); return; }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = ev.target?.result as string;
      const lines = text.trim().split("\n").filter(Boolean);
      const headers = parseCSVLine(lines[0]);
      const rows = lines.slice(1).map((line) => {
        const values = parseCSVLine(line);
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => { obj[h.toLowerCase().replace(/\s+/g, "_")] = values[i] || ""; });
        return obj;
      });

      const students = rows.map((r) => ({
        full_name: r["full_name"] || r["nom"] || r["name"] || "",
        email: r["email"] || "",
        code_apogee: r["code_apogee"] || r["apogee"] || r["code"] || "",
        filiere: r["filiere"] || r["filière"] || "",
        department: r["department"] || r["departement"] || r["département"] || "",
      }));

      setImporting(true);
      try {
        const result = await fetchFromApi("/auth/whitelist/import/", {
          method: "POST",
          body: JSON.stringify(students),
        });
        setImportResult(result);
        toast.success(result.message);
      } catch (err: any) {
        toast.error(err.message || "Import failed.");
      } finally {
        setImporting(false);
      }
    };
    reader.readAsText(file);
  }

  async function loadEncadrantTeams(name: string) {
    setSelectedEncadrant(name);
    setLoadingEnc(true);
    try {
      const res = await fetchFromApi(`/auth/encadrant-students/?encadrant=${encodeURIComponent(name)}`);
      setEncadrantTeams(res.teams || []);
    } catch {
      toast.error("Failed to load teams for this encadrant.");
    } finally {
      setLoadingEnc(false);
    }
  }

  async function approveTopic(id: number) {
    try {
      await fetchFromApi(`/topics/${id}/validate/`, { method: "POST", body: JSON.stringify({ decision: "Approved" }) });
      setTopics((prev) => prev.map((t) => t.id === id ? { ...t, status: "Approved" } : t));
      toast.success("Topic approved.");
    } catch (err: any) { toast.error(err.message || "Failed to approve."); }
  }

  async function rejectTopic(id: number) {
    try {
      await fetchFromApi(`/topics/${id}/validate/`, { method: "POST", body: JSON.stringify({ decision: "Rejected" }) });
      setTopics((prev) => prev.map((t) => t.id === id ? { ...t, status: "Rejected" } : t));
      toast.success("Topic rejected.");
    } catch (err: any) { toast.error(err.message || "Failed to reject."); }
  }

  if (!isAdmin) {
    return (
      <DashboardLayout activePage="dashboard">
        <div className="flex h-[50vh] flex-col items-center justify-center text-center">
          <Shield className="h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-bold">Access Denied</h2>
          <p className="text-muted-foreground mt-2">This page is for administrators only.</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout activePage="dashboard">
      <PageTitle title="Admin Control Panel" subtitle="Full control over the PFE management system" />

      {/* ── Stats Overview ── */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          { label: "Departments", value: stats.departments, icon: Building2, color: "text-chart-3", bg: "bg-chart-3/15" },
          { label: "Filières", value: stats.filieres, icon: BookOpen, color: "text-chart-4", bg: "bg-chart-4/15" },
          { label: "Teams", value: stats.teams, icon: Users, color: "text-success", bg: "bg-success/15" },
          { label: "Topics", value: stats.topics, icon: FileText, color: "text-warning", bg: "bg-warning/15" },
          { label: "Pending", value: stats.pending_topics, icon: Clock, color: "text-orange-400", bg: "bg-orange-400/15" },
          { label: "Defenses", value: stats.defenses_done, icon: CheckCircle2, color: "text-success", bg: "bg-success/15" },
          { label: "Students", value: stats.active_students, icon: GraduationCap, color: "text-blue-400", bg: "bg-blue-400/15" },
          { label: "Teachers", value: stats.active_teachers, icon: UserCheck, color: "text-purple-400", bg: "bg-purple-400/15" },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="rounded-xl border border-border/60 bg-dashboard-card p-4 shadow-sm">
            <div className={`mb-3 flex h-8 w-8 items-center justify-center rounded-lg ${bg}`}>
              <Icon className={`h-4 w-4 ${color}`} />
            </div>
            <p className="text-2xl font-bold leading-none">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">

        {/* ── 0. Quick Student Lookup ── */}
        <div className="lg:col-span-2">
          <Card title="Quick Student/User Lookup" icon={SearchIcon} iconColor="text-blue-400">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Enter Name, Email or Code Apogée..."
                  className="h-11 w-full rounded-xl border border-border bg-secondary/30 pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-chart-3/50 transition-all"
                  onChange={(e) => {
                    const q = e.target.value.trim().toLowerCase();
                    if (q.length < 1) { setLookupResults([]); return; }
                    fetchFromApi("/auth/whitelist/").then(data => {
                      if (!Array.isArray(data)) return;
                      const filtered = data.filter((u: any) => {
                        const name = (u.full_name || "").toLowerCase();
                        const apogee = (u.code_apogee || "").toLowerCase();
                        return name.includes(q) || apogee.includes(q);
                      })
                      .sort((a: any, b: any) => {
                        const aStarts = a.full_name.toLowerCase().startsWith(q) ? 1 : 0;
                        const bStarts = b.full_name.toLowerCase().startsWith(q) ? 1 : 0;
                        return bStarts - aStarts;
                      })
                      .slice(0, 6);
                      setLookupResults(filtered);
                    });
                  }}
                />
              </div>
            </div>
            
            {lookupResults.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {lookupResults.map((u: any) => (
                  <div key={u.id} className="flex items-center gap-4 rounded-xl border border-border/60 bg-secondary/20 p-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chart-3/15 text-sm font-bold text-chart-3">
                      {u.full_name.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">{u.full_name}</p>
                      <p className="text-xs text-muted-foreground">{u.role} · {u.code_apogee || "No Apogée"}</p>
                      <p className="text-[10px] text-muted-foreground mt-1 truncate">{u.email}</p>
                    </div>
                    <button 
                      onClick={() => navigate("/users")}
                      className="rounded-lg bg-surface px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors border border-border"
                    >
                      Manage
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* ── 1. Import CSV Students ── */}
        <Card title="Import Students via Code Apogée" icon={Upload} iconColor="text-chart-3">
          <p className="mb-4 text-xs text-muted-foreground">
            Upload a CSV file with columns: <code className="rounded bg-secondary px-1">full_name, email, code_apogee, filiere, department</code>
          </p>

          <div
            className="mb-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-secondary/30 py-8 cursor-pointer hover:bg-secondary/50 transition-colors"
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="h-8 w-8 text-muted-foreground mb-2" />
            <p className="text-sm font-medium">Click to select CSV file</p>
            <p className="text-xs text-muted-foreground mt-1">Supports .csv files</p>
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileChange} />
          </div>

          {csvPreview.length > 0 && (
            <div className="mb-4 rounded-lg border border-border overflow-hidden">
              <p className="bg-secondary/50 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Preview (first 5 rows)
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-secondary/30">
                    <tr>
                      {Object.keys(csvPreview[0]).map((k) => (
                        <th key={k} className="px-3 py-2 text-left font-medium text-muted-foreground">{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {csvPreview.map((row, i) => (
                      <tr key={i}>
                        {Object.values(row).map((v: any, j) => (
                          <td key={j} className="px-3 py-2 font-mono text-foreground">{v || "—"}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <button
            onClick={handleImport}
            disabled={importing}
            className="w-full rounded-lg bg-foreground py-2.5 text-sm font-medium text-background hover:bg-foreground/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
          >
            {importing ? <><RefreshCw className="h-4 w-4 animate-spin" /> Importing...</> : <><Upload className="h-4 w-4" /> Import Students</>}
          </button>

          {importResult && (
            <div className="mt-4 rounded-lg border border-border bg-secondary/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-success">
                <CheckCircle2 className="h-4 w-4" /> Import Complete
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-success/10 p-2">
                  <p className="text-lg font-bold text-success">{importResult.created}</p>
                  <p className="text-xs text-muted-foreground">Created</p>
                </div>
                <div className="rounded-lg bg-chart-3/10 p-2">
                  <p className="text-lg font-bold text-chart-3">{importResult.updated}</p>
                  <p className="text-xs text-muted-foreground">Updated</p>
                </div>
                <div className="rounded-lg bg-destructive/10 p-2">
                  <p className="text-lg font-bold text-destructive">{importResult.errors.length}</p>
                  <p className="text-xs text-muted-foreground">Errors</p>
                </div>
              </div>
              {importResult.errors.length > 0 && (
                <div className="rounded-lg bg-destructive/10 p-2">
                  {importResult.errors.map((e) => (
                    <p key={e.row} className="text-xs text-destructive">Row {e.row}: {e.reason}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>

        {/* ── 2. Encadrant → Ses étudiants ── */}
        <Card title="Encadrant → Équipes assignées" icon={Users} iconColor="text-purple-400">
          <p className="mb-4 text-xs text-muted-foreground">
            Sélectionnez un encadrant pour voir ses équipes et étudiants assignés.
          </p>

          <div className="mb-4 space-y-1 max-h-40 overflow-y-auto rounded-lg border border-border divide-y divide-border/60">
            {encadrants.length === 0 && (
              <p className="px-3 py-3 text-xs text-muted-foreground text-center">No encadrants found in whitelist.</p>
            )}
            {encadrants.map((enc) => (
              <button
                key={enc.id}
                onClick={() => loadEncadrantTeams(enc.full_name)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-secondary ${selectedEncadrant === enc.full_name ? "bg-purple-500/10 text-purple-400" : ""}`}
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-purple-500/15 text-xs font-bold text-purple-400">
                  {enc.full_name.charAt(0)}
                </div>
                <div>
                  <p className="font-medium">{enc.full_name}</p>
                  <p className="text-xs text-muted-foreground">{enc.email}</p>
                </div>
                <ChevronRight className="ml-auto h-3.5 w-3.5 text-muted-foreground" />
              </button>
            ))}
          </div>

          {selectedEncadrant && (
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="bg-secondary/50 px-3 py-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {selectedEncadrant} — {encadrantTeams.length} team(s)
                </p>
                {loadingEnc && <RefreshCw className="h-3 w-3 animate-spin text-muted-foreground" />}
              </div>
              {encadrantTeams.length === 0 && !loadingEnc && (
                <p className="px-3 py-4 text-xs text-muted-foreground text-center">No teams assigned yet.</p>
              )}
              {encadrantTeams.map((team) => (
                <div key={team.id} className="border-t border-border/60 px-3 py-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-sm font-semibold">{team.name}</p>
                    <StatusBadge status={team.status} />
                  </div>
                  <p className="text-xs text-muted-foreground mb-1">📚 {team.filiere || "—"} · {team.topic || "No topic"}</p>
                  <div className="flex flex-wrap gap-1">
                    {(team.members || []).map((m, i) => (
                      <span key={i} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs">
                        <GraduationCap className="h-2.5 w-2.5 text-muted-foreground" /> {m}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* ── 3. Topic Validation ── */}
        <Card title="Pending Topics — Validation" icon={FileText} iconColor="text-warning" action="All Topics" onAction={() => navigate("/topics")}>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {topics.filter(t => t.status === "Proposed" || t.status === "Pending").length === 0 && (
              <p className="text-center py-4 text-sm text-muted-foreground">No pending topics.</p>
            )}
            {topics.filter(t => t.status === "Proposed" || t.status === "Pending").map((topic) => (
              <div key={topic.id} className="flex items-start gap-3 rounded-lg border border-border/60 bg-secondary/30 p-3">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{topic.title}</p>
                  <p className="text-xs text-muted-foreground">By {topic.proposer} · {topic.filiere}</p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => approveTopic(topic.id)} className="rounded-md bg-success/15 p-1.5 text-success hover:bg-success/25 transition-colors" title="Approve">
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => rejectTopic(topic.id)} className="rounded-md bg-destructive/15 p-1.5 text-destructive hover:bg-destructive/25 transition-colors" title="Reject">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {topics.filter(t => t.status !== "Proposed" && t.status !== "Pending").slice(0, 4).map((topic) => (
              <div key={topic.id} className="flex items-center gap-3 rounded-lg bg-secondary/20 px-3 py-2">
                <StatusBadge status={topic.status} />
                <p className="text-xs truncate flex-1">{topic.title}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* ── 4. Defense Schedule ── */}
        <Card title="Defense Schedule" icon={Calendar} iconColor="text-chart-4" action="Manage" onAction={() => navigate("/defenses")}>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {defenses.length === 0 && (
              <p className="text-center py-4 text-sm text-muted-foreground">No defenses scheduled yet.</p>
            )}
            {defenses.map((def) => (
              <div key={def.id} className="flex items-center gap-3 rounded-lg border border-border/60 bg-secondary/30 px-3 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-chart-4/15">
                  <Shield className="h-4 w-4 text-chart-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{def.team}</p>
                  <p className="text-xs text-muted-foreground">{def.date} · Room {def.room}</p>
                </div>
                <div className="text-right">
                  <StatusBadge status={def.status} />
                  {def.grade !== null && (
                    <p className="text-xs font-bold text-success mt-0.5">{def.grade}/20</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* ── 5. Quick Actions ── */}
        <Card title="Quick Actions" icon={BarChart3} iconColor="text-chart-3">
          <div className="grid grid-cols-2 gap-3">
            {[
              { icon: Users, label: "Whitelist Management", path: "/users", color: "text-chart-3", bg: "bg-chart-3/15" },
              { icon: Calendar, label: "Academic Year", path: "/academic-year", color: "text-chart-4", bg: "bg-chart-4/15" },
              { icon: Megaphone, label: "Announcements", path: "/announcements", color: "text-warning", bg: "bg-warning/15" },
              { icon: BarChart3, label: "Analytics", path: "/analytics", color: "text-success", bg: "bg-success/15" },
              { icon: Building2, label: "Departments", path: "/departments", color: "text-blue-400", bg: "bg-blue-400/15" },
              { icon: BookOpen, label: "Filières", path: "/filieres", color: "text-purple-400", bg: "bg-purple-400/15" },
            ].map(({ icon: Icon, label, path, color, bg }) => (
              <button
                key={label}
                onClick={() => navigate(path)}
                className="rounded-xl border border-border/60 bg-secondary/30 px-4 py-5 text-center text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              >
                <span className={`mx-auto mb-3 flex h-9 w-9 items-center justify-center rounded-lg ${bg}`}>
                  <Icon className={`h-4 w-4 ${color}`} />
                </span>
                {label}
              </button>
            ))}
          </div>
        </Card>

        {/* ── 6. System Overview ── */}
        <Card title="System Health" icon={Crown} iconColor="text-yellow-400">
          <div className="space-y-3">
            {[
              { label: "Topics Pending Review", value: stats.pending_topics, max: Math.max(stats.topics, 1), color: "bg-warning", warn: stats.pending_topics > 5 },
              { label: "Teams without Supervisor", value: 0, max: Math.max(stats.teams, 1), color: "bg-destructive", warn: false },
              { label: "Defenses Completed", value: stats.defenses_done, max: Math.max(stats.teams, 1), color: "bg-success", warn: false },
            ].map(({ label, value, max, color, warn }) => {
              const pct = Math.round((value / max) * 100);
              return (
                <div key={label}>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span className={warn ? "text-warning font-semibold" : "text-muted-foreground"}>{label}</span>
                    <span className="font-mono text-foreground">{value} / {max}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className={`h-full rounded-full ${color} transition-all duration-700`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

      </div>
    </DashboardLayout>
  );
}
