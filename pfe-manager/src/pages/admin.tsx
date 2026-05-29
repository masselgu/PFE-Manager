import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import {
  Shield, Upload, Users, FileText, Calendar, BarChart3,
  CheckCircle2, Clock, AlertCircle, BookOpen,
  ChevronRight, RefreshCw, X, Check,
  GraduationCap, UserCheck, Building2, Megaphone, Search as SearchIcon,
  MessageSquare, LayoutGrid, UserCog, Layers,
} from "lucide-react";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { matchesUserSearchQuery } from "@/lib/searchMatch";
import { useUser } from "@/context/UserContext";
import {
  isAdminRole,
  isTeacherRole,
  displayResponsibilities,
  RESPONSIBILITY_LABELS,
} from "@/lib/roles";
import type React from "react";
import { UserProfileModal } from "@/components/pfe/UserProfileModal";
import { loadUserDirectory, resolveUserProfile, type DirectoryUser } from "@/lib/userDirectory";

type AdminTab = "overview" | "import" | "directory" | "moderation" | "encadrants";

type ImportResult = { created: number; updated: number; errors: { row: number; reason: string }[]; message?: string } | null;
type EncadrantTeam = { id: number; name: string; filiere: string; members: string[]; topic: string; status: string; encadrant: string };
type WhitelistEntry = { id: number; full_name: string; email: string; role: string; responsibilities: string[]; is_active: boolean; code_apogee?: string; filiere?: string };
type TopicItem = { id: number; title: string; status: string; proposer: string; filiere: string };
type DefenseItem = { id: number; team: string; date: string; room: string; status: string; grade: number | null; filiere?: string };
type TeamItem = { id: number; name: string; encadrant?: string; supervisor?: string; filiere?: string; status?: string };

const TAB_LABELS: Record<AdminTab, string> = {
  overview: "Overview",
  import: "Import students",
  directory: "User lookup",
  moderation: "Topics & defenses",
  encadrants: "Teachers & teams",
};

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
    Forming: "bg-warning/15 text-warning",
  };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${map[status] || "bg-secondary text-muted-foreground"}`}>
      {status}
    </span>
  );
};

function SectionCard({
  title,
  icon: Icon,
  iconColor,
  children,
  action,
  onAction,
  className = "",
}: {
  title: string;
  icon: React.ElementType;
  iconColor: string;
  children: React.ReactNode;
  action?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm sm:p-6 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold sm:text-base">
          <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} /> {title}
        </h2>
        {action && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="flex shrink-0 items-center gap-1 text-xs font-medium text-chart-3 hover:text-chart-3/80 transition-colors"
          >
            {action} <ChevronRight className="h-3 w-3" />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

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

export default function AdminPage() {
  const { profile } = useUser();
  const navigate = useNavigate();
  const isAdmin = isAdminRole(profile?.role);

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [departments, setDepartments] = useState(0);
  const [filieres, setFilieres] = useState(0);
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [defenses, setDefenses] = useState<DefenseItem[]>([]);
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([]);
  const [registeredCount, setRegisteredCount] = useState({ students: 0, teachers: 0 });

  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult>(null);
  const [csvPreview, setCsvPreview] = useState<Record<string, string>[]>([]);
  const [csvFileName, setCsvFileName] = useState("");

  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResults, setLookupResults] = useState<WhitelistEntry[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);

  const [encadrants, setEncadrants] = useState<WhitelistEntry[]>([]);
  const [encadrantSearch, setEncadrantSearch] = useState("");
  const [selectedEncadrant, setSelectedEncadrant] = useState("");
  const [encadrantTeams, setEncadrantTeams] = useState<EncadrantTeam[]>([]);
  const [loadingEnc, setLoadingEnc] = useState(false);
  const [userDirectory, setUserDirectory] = useState<DirectoryUser[]>([]);
  const [profileUser, setProfileUser] = useState<DirectoryUser | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [depts, fils, teamsData, tops, defs, wl, registered] = await Promise.all([
        fetchFromApi("/departments/").catch(() => []),
        fetchFromApi("/filieres/").catch(() => []),
        fetchFromApi("/teams/").catch(() => []),
        fetchFromApi("/topics/").catch(() => []),
        fetchFromApi("/defenses/").catch(() => []),
        fetchFromApi("/auth/whitelist/").catch(() => []),
        fetchFromApi("/auth/users/").catch(() => []),
      ]);

      const teamsArr: TeamItem[] = Array.isArray(teamsData) ? teamsData : [];
      const topsArr: TopicItem[] = Array.isArray(tops) ? tops : [];
      const defsArr: DefenseItem[] = Array.isArray(defs) ? defs : [];
      const wlArr: WhitelistEntry[] = Array.isArray(wl) ? wl : [];
      const usersArr: any[] = Array.isArray(registered) ? registered : [];

      const norm = (s: string) =>
        (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

      const teacherMap = new Map<string, WhitelistEntry>();
      wlArr.forEach((u) => {
        if (!isTeacherRole(u.role) || u.is_active === false) return;
        teacherMap.set(norm(u.full_name), u);
      });
      usersArr.forEach((u) => {
        if (!isTeacherRole(u.role) || !u.is_active) return;
        const name = (u.name || u.username || "").trim();
        if (!name || teacherMap.has(norm(name))) return;
        teacherMap.set(norm(name), {
          id: u.id,
          full_name: name,
          email: u.email || "",
          role: u.role,
          responsibilities: u.responsibilities || [],
          is_active: true,
        });
      });

      setDepartments(Array.isArray(depts) ? depts.length : 0);
      setFilieres(Array.isArray(fils) ? fils.length : 0);
      setTeams(teamsArr);
      setTopics(topsArr);
      setDefenses(defsArr);
      setWhitelist(wlArr);
      setEncadrants(
        [...teacherMap.values()].sort((a, b) => a.full_name.localeCompare(b.full_name))
      );
      setRegisteredCount({
        students: usersArr.filter((u) => u.role === "Student" && u.is_active).length,
        teachers: usersArr.filter((u) => isTeacherRole(u.role) && u.is_active).length,
      });
    } catch {
      toast.error("Failed to load admin data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadData();
  }, [isAdmin, loadData]);

  useEffect(() => {
    if (!isAdmin) return;
    loadUserDirectory(fetchFromApi).then(setUserDirectory).catch(() => {});
  }, [isAdmin]);

  const stats = useMemo(() => {
    const studentsWl = whitelist.filter((u) => u.role === "Student" && u.is_active);
    const teachersWl = whitelist.filter((u) => isTeacherRole(u.role) && u.is_active);
    const students = studentsWl.length > 0 ? studentsWl.length : registeredCount.students;
    const teachers = teachersWl.length > 0 ? teachersWl.length : registeredCount.teachers;
    const pendingTopics = topics.filter((t) => t.status === "Proposed" || t.status === "Pending");
    const teamsNoEncadrant = teams.filter((t) => !(t.encadrant || t.supervisor)?.trim());
    const defensesDone = defenses.filter((d) => d.status === "Done").length;
    const defensesScheduled = defenses.filter((d) => d.status === "Scheduled").length;

    return {
      students,
      teachers,
      teams: teams.length,
      topics: topics.length,
      pendingTopics: pendingTopics.length,
      teamsNoEncadrant: teamsNoEncadrant.length,
      defensesDone,
      defensesScheduled,
      defensesTotal: defenses.length,
    };
  }, [whitelist, topics, teams, defenses, registeredCount]);

  const pendingTopics = useMemo(
    () => topics.filter((t) => t.status === "Proposed" || t.status === "Pending"),
    [topics]
  );

  const filteredEncadrants = useMemo(() => {
    if (!encadrantSearch.trim()) return encadrants;
    return encadrants.filter((e) =>
      matchesUserSearchQuery(encadrantSearch, { full_name: e.full_name, email: e.email })
    );
  }, [encadrants, encadrantSearch]);

  useEffect(() => {
    const q = lookupQuery.trim();
    if (q.length < 1) {
      setLookupResults([]);
      return;
    }
    const t = setTimeout(() => {
      setLookupLoading(true);
      const filtered = whitelist
        .filter((u) =>
          matchesUserSearchQuery(q, {
            full_name: u.full_name,
            email: u.email,
            code_apogee: u.code_apogee || "",
          }, { allowEmail: true, allowApogee: true })
        )
        .sort((a, b) => a.full_name.localeCompare(b.full_name))
        .slice(0, 8);
      setLookupResults(filtered);
      setLookupLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [lookupQuery, whitelist]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.trim().split("\n").filter(Boolean);
      if (lines.length < 2) {
        toast.error("CSV must have a header row and at least one data row.");
        return;
      }
      const headers = parseCSVLine(lines[0]);
      const rows = lines.slice(1).map((line) => {
        const values = parseCSVLine(line);
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h.toLowerCase().replace(/\s+/g, "_")] = values[i] || "";
        });
        return obj;
      });
      setCsvPreview(rows.slice(0, 5));
      setImportResult(null);
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("Please select a CSV file first.");
      return;
    }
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
        toast.success(result.message || "Import complete");
        await loadData(true);
        setActiveTab("directory");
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
      setEncadrantTeams([]);
    } finally {
      setLoadingEnc(false);
    }
  }

  async function approveTopic(id: number) {
    try {
      await fetchFromApi(`/topics/${id}/validate/`, { method: "POST", body: JSON.stringify({ decision: "Approved" }) });
      setTopics((prev) => prev.map((t) => (t.id === id ? { ...t, status: "Approved" } : t)));
      toast.success("Topic approved");
    } catch (err: any) {
      toast.error(err.message || "Failed to approve");
    }
  }

  async function rejectTopic(id: number) {
    try {
      await fetchFromApi(`/topics/${id}/validate/`, { method: "POST", body: JSON.stringify({ decision: "Rejected" }) });
      setTopics((prev) => prev.map((t) => (t.id === id ? { ...t, status: "Rejected" } : t)));
      toast.success("Topic rejected");
    } catch (err: any) {
      toast.error(err.message || "Failed to reject");
    }
  }

  const quickLinks = [
    { icon: UserCog, label: "Users", path: "/users", desc: "Whitelist & roles" },
    { icon: Users, label: "Teams", path: "/teams", desc: "Form teams" },
    { icon: FileText, label: "Topics", path: "/topics", desc: "PFE subjects" },
    { icon: Calendar, label: "Defenses", path: "/defenses", desc: "Schedule & done" },
    { icon: MessageSquare, label: "Messages", path: "/messages", desc: "Contact users" },
    { icon: Megaphone, label: "Announcements", path: "/announcements", desc: "Broadcast" },
    { icon: BarChart3, label: "Analytics", path: "/analytics", desc: "Reports" },
    { icon: Layers, label: "Academic year", path: "/academic-year", desc: "Workflow steps" },
    { icon: Building2, label: "Departments", path: "/departments", desc: "Structure" },
    { icon: BookOpen, label: "Filières", path: "/filieres", desc: "Programs" },
  ];

  if (!isAdmin) {
    return (
      <DashboardLayout activePage="admin">
        <div className="flex h-[50vh] flex-col items-center justify-center text-center">
          <Shield className="h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-bold">Access denied</h2>
          <p className="text-muted-foreground mt-2">This page is for administrators only.</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout activePage="admin">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PageTitle
          title="Admin panel"
          subtitle="Manage users, imports, topic validation, and system overview"
        />
        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={refreshing}
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium hover:bg-secondary transition disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* KPI row */}
      <div className="mb-6 grid gap-3 grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Active students", value: stats.students, icon: GraduationCap, color: "text-success", bg: "bg-success/15" },
          { label: "Active teachers", value: stats.teachers, icon: UserCheck, color: "text-blue-400", bg: "bg-blue-500/15" },
          { label: "Teams", value: stats.teams, icon: Users, color: "text-chart-3", bg: "bg-chart-3/15" },
          { label: "Pending topics", value: stats.pendingTopics, icon: Clock, color: "text-warning", bg: "bg-warning/15", alert: stats.pendingTopics > 0 },
        ].map(({ label, value, icon: Icon, color, bg, alert }) => (
          <div
            key={label}
            className={`rounded-xl border bg-dashboard-card p-4 shadow-sm ${alert ? "border-warning/40" : "border-border/60"}`}
          >
            <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-lg ${bg}`}>
              <Icon className={`h-4 w-4 ${color}`} />
            </div>
            <p className="text-2xl font-bold leading-none">{loading ? "—" : value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-1 rounded-xl border border-border/60 bg-dashboard-card p-1">
        {(Object.keys(TAB_LABELS) as AdminTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm sm:px-4 ${
              activeTab === tab
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-surface hover:text-foreground"
            }`}
          >
            {TAB_LABELS[tab]}
            {tab === "moderation" && stats.pendingTopics > 0 && (
              <span className="ml-1.5 rounded-full bg-warning px-1.5 text-[10px] font-bold text-warning-foreground">
                {stats.pendingTopics}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-border/60 bg-dashboard-card py-16 text-center text-muted-foreground">
          Loading admin data…
        </div>
      ) : (
        <>
          {activeTab === "overview" && (
            <div className="space-y-5">
              {/* Alerts */}
              <div className="grid gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setActiveTab("moderation")}
                  className="rounded-xl border border-warning/30 bg-warning/5 p-4 text-left hover:bg-warning/10 transition"
                >
                  <div className="flex items-center gap-2 text-warning">
                    <AlertCircle className="h-4 w-4" />
                    <span className="text-sm font-semibold">Topics to review</span>
                  </div>
                  <p className="mt-2 text-2xl font-bold">{stats.pendingTopics}</p>
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/teams")}
                  className={`rounded-xl border p-4 text-left transition ${
                    stats.teamsNoEncadrant > 0
                      ? "border-destructive/30 bg-destructive/5 hover:bg-destructive/10"
                      : "border-border/60 bg-dashboard-card hover:bg-secondary/30"
                  }`}
                >
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Users className="h-4 w-4" />
                    <span className="text-sm font-semibold">Teams without encadrant</span>
                  </div>
                  <p className="mt-2 text-2xl font-bold">{stats.teamsNoEncadrant}</p>
                </button>
                <div className="rounded-xl border border-border/60 bg-dashboard-card p-4">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4 text-success" />
                    <span className="text-sm font-semibold">Defenses</span>
                  </div>
                  <p className="mt-2 text-2xl font-bold">
                    {stats.defensesDone}
                    <span className="text-sm font-normal text-muted-foreground"> / {stats.defensesTotal} done</span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">{stats.defensesScheduled} scheduled</p>
                </div>
              </div>

              {/* Quick links */}
              <SectionCard title="Go to" icon={LayoutGrid} iconColor="text-chart-3">
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  {quickLinks.map(({ icon: Icon, label, path, desc }) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() => navigate(path)}
                      className="flex flex-col items-start rounded-xl border border-border/60 bg-secondary/20 px-4 py-3 text-left hover:bg-secondary/50 transition"
                    >
                      <Icon className="h-4 w-4 text-chart-3 mb-2" />
                      <span className="text-sm font-semibold">{label}</span>
                      <span className="text-[10px] text-muted-foreground mt-0.5">{desc}</span>
                    </button>
                  ))}
                </div>
              </SectionCard>

              <div className="grid gap-5 lg:grid-cols-2">
                <SectionCard title="Structure" icon={Building2} iconColor="text-chart-4">
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg bg-secondary/30 px-3 py-2">
                      <dt className="text-xs text-muted-foreground">Departments</dt>
                      <dd className="text-lg font-bold">{departments}</dd>
                    </div>
                    <div className="rounded-lg bg-secondary/30 px-3 py-2">
                      <dt className="text-xs text-muted-foreground">Filières</dt>
                      <dd className="text-lg font-bold">{filieres}</dd>
                    </div>
                    <div className="rounded-lg bg-secondary/30 px-3 py-2">
                      <dt className="text-xs text-muted-foreground">Topics total</dt>
                      <dd className="text-lg font-bold">{stats.topics}</dd>
                    </div>
                    <div className="rounded-lg bg-secondary/30 px-3 py-2">
                      <dt className="text-xs text-muted-foreground">Teachers</dt>
                      <dd className="text-lg font-bold">{encadrants.length}</dd>
                    </div>
                  </dl>
                </SectionCard>

                <SectionCard
                  title="Upcoming defenses"
                  icon={Calendar}
                  iconColor="text-chart-4"
                  action="All"
                  onAction={() => navigate("/defenses")}
                >
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {defenses.filter((d) => d.status !== "Done").slice(0, 6).length === 0 && (
                      <p className="py-4 text-center text-sm text-muted-foreground">No upcoming defenses</p>
                    )}
                    {defenses
                      .filter((d) => d.status !== "Done")
                      .slice(0, 6)
                      .map((def) => (
                        <div
                          key={def.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-secondary/20 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{def.team}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {def.date} · {def.room}
                            </p>
                          </div>
                          <StatusBadge status={def.status} />
                        </div>
                      ))}
                  </div>
                </SectionCard>
              </div>
            </div>
          )}

          {activeTab === "import" && (
            <SectionCard title="Import students (CSV)" icon={Upload} iconColor="text-chart-3" className="max-w-3xl">
              <p className="mb-4 text-sm text-muted-foreground">
                Bulk-add students to the whitelist. Required columns:{" "}
                <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                  full_name, email, code_apogee, filiere, department
                </code>
                . Manage individuals on the{" "}
                <Link to="/users" className="text-chart-3 underline-offset-2 hover:underline">
                  Users
                </Link>{" "}
                page.
              </p>

              <div
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && fileRef.current?.click()}
                className="mb-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-secondary/20 py-10 cursor-pointer hover:border-chart-3/50 hover:bg-secondary/40 transition"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-9 w-9 text-muted-foreground mb-2" />
                <p className="text-sm font-medium">
                  {csvFileName || "Click to select a CSV file"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">.csv only</p>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileChange} />
              </div>

              {csvPreview.length > 0 && (
                <div className="mb-4 overflow-hidden rounded-lg border border-border">
                  <p className="bg-secondary/50 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Preview (first 5 rows)
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-secondary/30">
                        <tr>
                          {Object.keys(csvPreview[0]).map((k) => (
                            <th key={k} className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap">
                              {k}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {csvPreview.map((row, i) => (
                          <tr key={i}>
                            {Object.values(row).map((v, j) => (
                              <td key={j} className="px-3 py-2 font-mono whitespace-nowrap">
                                {v || "—"}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleImport}
                disabled={importing || csvPreview.length === 0}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-foreground px-6 py-2.5 text-sm font-medium text-background hover:bg-foreground/90 disabled:opacity-50 transition"
              >
                {importing ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" /> Importing…
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" /> Import students
                  </>
                )}
              </button>

              {importResult && (
                <div className="mt-5 rounded-lg border border-success/30 bg-success/5 p-4 space-y-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-success">
                    <CheckCircle2 className="h-4 w-4" /> Import complete
                  </p>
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
                    <div className="max-h-32 overflow-y-auto rounded-lg bg-destructive/10 p-2 space-y-1">
                      {importResult.errors.map((e) => (
                        <p key={e.row} className="text-xs text-destructive">
                          Row {e.row}: {e.reason}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </SectionCard>
          )}

          {activeTab === "directory" && (
            <div className="grid gap-5 lg:grid-cols-3">
              <SectionCard title="Search whitelist" icon={SearchIcon} iconColor="text-blue-400" className="lg:col-span-2">
                <div className="relative">
                  <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Name, email, or Apogée code…"
                    value={lookupQuery}
                    onChange={(e) => setLookupQuery(e.target.value)}
                    className="h-11 w-full rounded-xl border border-border bg-secondary/30 pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-chart-3/40"
                  />
                </div>
                {lookupLoading && (
                  <p className="mt-3 text-xs text-muted-foreground">Searching…</p>
                )}
                {!lookupLoading && lookupQuery.trim() && lookupResults.length === 0 && (
                  <p className="mt-3 text-sm text-muted-foreground">No users found</p>
                )}
                {lookupResults.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {lookupResults.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center gap-3 rounded-xl border border-border/60 bg-secondary/20 p-3"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chart-3/15 text-sm font-bold text-chart-3">
                          {u.full_name.charAt(0)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold truncate">{u.full_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {u.role}
                            {u.code_apogee ? ` · ${u.code_apogee}` : ""}
                            {u.filiere ? ` · ${u.filiere}` : ""}
                          </p>
                          <p className="text-[10px] text-muted-foreground truncate">{u.email}</p>
                        </div>
                        <Link
                          to="/users"
                          className="shrink-0 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold hover:bg-secondary transition"
                        >
                          Edit in Users
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>

              <SectionCard title="User management" icon={UserCog} iconColor="text-chart-3">
                <p className="text-sm text-muted-foreground mb-4">
                  Students and teachers are on separate tabs with pagination — better for large lists.
                </p>
                <ul className="space-y-2 text-sm mb-4">
                  <li className="flex justify-between">
                    <span className="text-muted-foreground">Students</span>
                    <strong>{stats.students}</strong>
                  </li>
                  <li className="flex justify-between">
                    <span className="text-muted-foreground">Teachers</span>
                    <strong>{stats.teachers}</strong>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => navigate("/users")}
                  className="w-full rounded-lg bg-foreground py-2.5 text-sm font-medium text-background hover:bg-foreground/90 transition"
                >
                  Open Users page
                </button>
              </SectionCard>
            </div>
          )}

          {activeTab === "moderation" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <SectionCard
                title={`Pending topics (${pendingTopics.length})`}
                icon={FileText}
                iconColor="text-warning"
                action="All topics"
                onAction={() => navigate("/topics")}
              >
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {pendingTopics.length === 0 && (
                    <p className="py-8 text-center text-sm text-muted-foreground">No topics waiting for approval</p>
                  )}
                  {pendingTopics.map((topic) => (
                    <div
                      key={topic.id}
                      className="flex items-start gap-3 rounded-lg border border-warning/20 bg-warning/5 p-3"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{topic.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {topic.proposer} · {topic.filiere}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => approveTopic(topic.id)}
                          className="rounded-md bg-success/15 p-2 text-success hover:bg-success/25 transition"
                          title="Approve"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectTopic(topic.id)}
                          className="rounded-md bg-destructive/15 p-2 text-destructive hover:bg-destructive/25 transition"
                          title="Reject"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>

              <SectionCard
                title="All defenses"
                icon={Calendar}
                iconColor="text-chart-4"
                action="Manage"
                onAction={() => navigate("/defenses")}
              >
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {defenses.length === 0 && (
                    <p className="py-8 text-center text-sm text-muted-foreground">No defenses yet</p>
                  )}
                  {defenses.map((def) => (
                    <div
                      key={def.id}
                      className="flex items-center gap-3 rounded-lg border border-border/50 bg-secondary/20 px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{def.team}</p>
                        <p className="text-xs text-muted-foreground">
                          {def.date} · {def.room}
                          {def.filiere ? ` · ${def.filiere}` : ""}
                        </p>
                      </div>
                      <StatusBadge status={def.status} />
                    </div>
                  ))}
                </div>
              </SectionCard>
            </div>
          )}

          {activeTab === "encadrants" && (
            <div className="grid gap-5 lg:grid-cols-5">
              <SectionCard title="Select teacher" icon={Users} iconColor="text-purple-400" className="lg:col-span-2">
                <p className="mb-3 text-xs text-muted-foreground">
                  Every teacher is an encadrant. Extra roles (chef filière / département) are shown as badges.
                </p>
                <div className="relative mb-3">
                  <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Filter teachers…"
                    value={encadrantSearch}
                    onChange={(e) => setEncadrantSearch(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-secondary/30 pl-9 pr-3 text-sm outline-none"
                  />
                </div>
                <div className="max-h-[480px] overflow-y-auto rounded-lg border border-border divide-y divide-border/60">
                  {filteredEncadrants.length === 0 && (
                    <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                      {encadrants.length === 0
                        ? "No teachers yet — add them on the Users page"
                        : "No teacher matches your search"}
                    </p>
                  )}
                  {filteredEncadrants.map((enc) => {
                    const extras = displayResponsibilities(enc.responsibilities);
                    return (
                    <button
                      key={`${enc.id}-${enc.full_name}`}
                      type="button"
                      onClick={() => loadEncadrantTeams(enc.full_name)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm transition hover:bg-secondary ${
                        selectedEncadrant === enc.full_name ? "bg-purple-500/10 text-purple-300" : ""
                      }`}
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-500/15 text-xs font-bold text-purple-400">
                        {enc.full_name.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">{enc.full_name}</p>
                        <p className="text-xs text-muted-foreground truncate">{enc.email || "—"}</p>
                        {extras.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {extras.map((r) => (
                              <span
                                key={r}
                                className="rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-medium text-orange-300"
                              >
                                {RESPONSIBILITY_LABELS[r] || r.replace("_", " ")}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                  );})}
                </div>
              </SectionCard>

              <SectionCard
                title={selectedEncadrant ? `Teams — ${selectedEncadrant}` : "Assigned teams"}
                icon={GraduationCap}
                iconColor="text-chart-3"
                className="lg:col-span-3"
              >
                {!selectedEncadrant && (
                  <p className="py-12 text-center text-sm text-muted-foreground">
                    Select a teacher to view supervised teams and students
                  </p>
                )}
                {selectedEncadrant && (
                  <>
                    <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        {loadingEnc ? "Loading…" : `${encadrantTeams.length} team(s)`}
                      </span>
                      {loadingEnc && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                    </div>
                    {encadrantTeams.length === 0 && !loadingEnc && (
                      <p className="py-8 text-center text-sm text-muted-foreground">No teams assigned</p>
                    )}
                    <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                      {encadrantTeams.map((team) => (
                        <div
                          key={team.id}
                          className="rounded-lg border border-border/60 bg-secondary/20 p-4"
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <p className="font-semibold">{team.name}</p>
                            <StatusBadge status={team.status} />
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">
                            {team.filiere || "—"} · {team.topic || "No topic"}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {(team.members || []).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  setProfileUser(
                                    resolveUserProfile(userDirectory, m, team.filiere || "")
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs transition hover:bg-chart-3/15 hover:text-chart-3"
                              >
                                <GraduationCap className="h-3 w-3 text-muted-foreground" />
                                {m}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </SectionCard>
            </div>
          )}
        </>
      )}
      {profileUser && (
        <UserProfileModal user={profileUser} onClose={() => setProfileUser(null)} />
      )}
    </DashboardLayout>
  );
}
