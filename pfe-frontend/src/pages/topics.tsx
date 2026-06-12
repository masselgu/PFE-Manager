import { useState, useEffect } from "react";
import { fetchFromApi, asApiList } from "@/api";
import {
  CheckCircle2, FileText, Lock, Users, Pencil, Trash2,
  Plus, BookOpen, MousePointerClick, Clock, AlertCircle, ChevronRight, XCircle, UserCheck, Upload, Download,
  EyeOff, Eye,
} from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { canManageScoped, filiereInScope, hasChefDepartement, hasChefFiliere, isAdminRole, isEncadrantRole, isStudentRole, isTopicValidatorRole } from "@/lib/roles";

type TopicStatus = "Proposed" | "Under Review" | "Approved" | "Selected" | "Locked";
type Tab = "proposals" | "available" | "selected";

const STATUS_CFG: Record<TopicStatus, { bg: string; text: string; icon: React.ElementType; label: string }> = {
  "Proposed":     { bg: "bg-warning/15",    text: "text-warning",         icon: Clock,         label: "Proposed" },
  "Under Review": { bg: "bg-chart-4/15",    text: "text-chart-4",         icon: AlertCircle,   label: "Under Review" },
  "Approved":     { bg: "bg-success/15",    text: "text-success",         icon: CheckCircle2,  label: "Approved" },
  "Selected":     { bg: "bg-chart-3/15",    text: "text-chart-3",         icon: MousePointerClick, label: "Selected" },
  "Locked":       { bg: "bg-muted",         text: "text-muted-foreground", icon: Lock,         label: "Locked" },
};

type Topic = {
  id: number;
  title: string;
  description: string;
  proposer: string;
  proposerType: "Teacher" | "Student";
  filiere: string;
  status: TopicStatus;
  assignedTeam: string | null;
  is_hidden?: boolean;
};


export default function TopicsPage() {
  const { profile } = useUser();
  const isAdmin = isAdminRole(profile?.role);
  const isEncadrant = isEncadrantRole(profile?.role);
  const isStudent = isStudentRole(profile?.role) || (!isAdmin && !isEncadrant);
  const isChefFiliere = hasChefFiliere(profile?.responsibilities);
  const isChefDept = hasChefDepartement(profile?.responsibilities);
  const canValidateTopics = isTopicValidatorRole(profile?.role, profile?.responsibilities);
  const canManageTopics = canManageScoped(profile?.role, profile?.responsibilities);

  // Student's filière (auto-filter)
  const myFiliere = profile?.filiere || profile?.dept || "";

  // Teacher/encadrant filières — used to restrict the filter bar
  const teacherFilieres: string[] = isAdmin ? [] : Array.from(new Set([
    ...(profile?.filieres || []),
    ...(profile?.filiere ? [profile.filiere] : []),
  ])).filter(Boolean);

  const defaultFilter = isStudent
    ? myFiliere
    : (!isAdmin && teacherFilieres.length === 1 ? teacherFilieres[0] : "All");

  const [topics, setTopics] = useState<Topic[]>([]);
  const [myTeam, setMyTeam] = useState<{ id: number; name: string; topic?: string | null } | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("available");
  const [filterFiliere, setFilterFiliere] = useState(defaultFilter);
  const [academicStep, setAcademicStep] = useState<number>(1);

  // Form state
  const [open, setOpen] = useState(false);
  const [editT, setEditT] = useState<Topic | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Topic | null>(null);
  const [selectTarget, setSelectTarget] = useState<Topic | null>(null);
  const [deselectTarget, setDeselectTarget] = useState<Topic | null>(null);
  const [adminAssignTarget, setAdminAssignTarget] = useState<Topic | null>(null);
  const [adminPickedTeam, setAdminPickedTeam] = useState("");
  const [bulkHideConfirm, setBulkHideConfirm] = useState<"hide" | "show" | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [allTeams, setAllTeams] = useState<{ id: number; name: string; filiere: string; topic?: string | null }[]>([]);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [fil, setFil] = useState(myFiliere || "");

  // --- Import Topics state ---
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<{ filiere: string; title: string; description: string }[]>([]);
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] = useState<{ created: number; errors: any[] } | null>(null);

  // Filières from DB (source of truth — defined in Filières admin page)
  const [dbFilieres, setDbFilieres] = useState<string[]>([]);

  // Load data
  useEffect(() => {
    fetchFromApi("/topics/")
      .then((data) => setTopics(asApiList<Topic>(data)))
      .catch(() => toast.error("Failed to fetch topics"));
    fetchFromApi("/academic-years/").then((res: any) => {
      const list = asApiList<any>(res);
      const active = list.find((y: any) => y.active);
      if (active) setAcademicStep(active.step);
    }).catch(() => {});
    fetchFromApi("/teams/").then((data) => {
      const teams = asApiList<any>(data);
      if (isStudent) {
        const myT = teams.find((t: any) =>
          Array.isArray(t.members) && t.members.includes(profile?.name)
        );
        if (myT) setMyTeam({ id: myT.id, name: myT.name, topic: myT.topic });
      }
      if (isAdmin || canManageTopics) {
        setAllTeams(teams.map((t: any) => ({ id: t.id, name: t.name, filiere: t.filiere, topic: t.topic })));
      }
    }).catch(() => {});
    fetchFromApi("/filieres/").then((data) => {
      const names = asApiList<any>(data).map((f: any) => f.name).filter(Boolean).sort();
      setDbFilieres(names);
    }).catch(() => {});
  }, [isStudent, isAdmin, canManageTopics, profile?.name]);

  // Normalize accent+case for filière comparisons (e.g. "Genie Informatique" == "Génie Informatique")
  const normFil = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const canValidateTopic = (topic: Topic) => {
    if (isAdmin) return true;
    if (!canValidateTopics) return false;
    return filiereInScope(topic.filiere, dbFilieres);
  };
  const canManageTopic = canValidateTopic;

  // Reset everHid when the filière scope changes so the Show-all button
  // doesn't stay lit after switching to a filière that was never hidden.
  useEffect(() => { setEverHid(false); }, [filterFiliere]);

  const byFiliere = (list: Topic[]) => {
    if (isStudent) return list;           // backend already did the filière filter
    if (filterFiliere === "All") return list;
    const nf = normFil(filterFiliere);
    return list.filter(t => normFil(t.filiere) === nf);
  };

  const proposalTopics = byFiliere(topics.filter(t =>
    t.status === "Proposed" || t.status === "Under Review"
  ));
  const availableTopics = byFiliere(
    topics.filter(t => t.status === "Approved" && (isAdmin || canManageTopics || !t.is_hidden))
  );
  // Students only see their own team's selected topic; admin/teachers see all
  const selectedTopics = byFiliere(topics.filter(t => {
    if (t.status !== "Selected" && t.status !== "Locked") return false;
    if (isAdmin || isEncadrant) return true;
    if (isStudent && myTeam && t.assignedTeam === myTeam.name) return true;
    return false;
  }));

  // A team truly "has" a topic only if there's an actual Selected/Locked topic in the topics table
  // assigned to them — NOT just the team.topic string (which can be stale from team creation)
  const teamSelectedTopic = myTeam
    ? topics.find(t => (t.status === "Selected" || t.status === "Locked") && t.assignedTeam === myTeam.name)
    : null;
  const teamHasTopic = myTeam && teamSelectedTopic != null;
  const canSelectTopic = isStudent && myTeam && !teamHasTopic && academicStep === 3;
  // Only allow proposing during Step 2 (except admin who can always propose)
  const canPropose = isAdmin || ((isStudent || isEncadrant) && academicStep === 2);
  // Chefs (canManageTopics) can add topics at any step; encadrants only during step 2
  const canAdd = isAdmin || canManageTopics || (isEncadrant && academicStep === 2);

  // availableFilieres = filières shown in the filter bar
  // - Admin: all filières
  // - Teacher/encadrant: only their own filière(s)
  // - dbFilieres: all filières from DB (used for form dropdowns, never restricted)
  const allFilieres = dbFilieres.length > 0 ? dbFilieres
    : Array.from(new Set(topics.map(t => t.filiere).filter(Boolean))).sort();
  const availableFilieres = (!isAdmin && teacherFilieres.length > 0)
    ? allFilieres.filter(f => teacherFilieres.some(tf =>
        f.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() ===
        tf.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
      ))
    : allFilieres;

  // --- CRUD Handlers ---
  function openAdd() {
    setTitle(""); setDesc("");
    const defaultFil = isStudent ? myFiliere : (filterFiliere !== "All" ? filterFiliere : dbFilieres[0] || "");
    setFil(defaultFil);
    setOpen(true);
  }

  // --- Import Topics Handlers ---
  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = ev.target?.result as string;
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (!lines.length) return;
      // Detect header row
      const firstRow = lines[0].split(',').map(s => s.trim().toLowerCase());
      const startIdx = firstRow.includes('filiere') || firstRow.includes('title') ? 1 : 0;
      const parsed = lines.slice(startIdx).map(line => {
        // Support comma-separated, handle quoted fields
        const cols = line.match(/(?:"([^"]*)"|([^,]+)|(?<=,)(?=,)|(?<=,)$|^(?=,))/g)
          ?.map(c => c.replace(/^"|"$/g, '').trim()) ?? line.split(',').map(s => s.trim());
        return {
          filiere: cols[0] ?? '',
          title: cols[1] ?? '',
          description: cols[2] ?? '',
        };
      }).filter(r => r.filiere && r.title);
      setImportRows(parsed);
      setImportResult(null);
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    if (!importRows.length) return;
    setImportLoading(true);
    try {
      const data = await fetchFromApi('/topics/import/', {
        method: 'POST',
        body: JSON.stringify(importRows),
      });
      setImportResult({ created: data.created ?? 0, errors: data.errors ?? [] });
      if (data.created) {
        toast.success(`${data.created} topics imported successfully!`);
        fetchFromApi('/topics/').then(setTopics).catch(() => {});
      }
      if (data.errors?.length) toast.warning(`${data.errors.length} rows had errors.`);
    } catch (err: any) {
      toast.error(`Import failed: ${err?.message || 'Check server connection.'}`);
    } finally {
      setImportLoading(false);
    }
  }

  function downloadTemplate() {
    const csv = 'filiere,title,description\nGénie Informatique,Exemple de sujet,Description courte du sujet\nGénie Civil,Smart Bridge Design,IoT sensors for structural health monitoring';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'topics_template.csv'; a.click();
    URL.revokeObjectURL(url);
  }
  function openEdit(t: Topic) { setTitle(t.title); setDesc(t.description); setFil(t.filiere); setEditT(t); }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    try {
      const newTopic = await fetchFromApi("/topics/", {
        method: "POST",
        body: JSON.stringify({
          title, description: desc,
          proposer: profile?.name || "Unknown",
          proposerType: isStudent ? "Student" : "Teacher",
          filiere: fil,
          status: "Proposed",
          assignedTeam: null,
        }),
      });
      setTopics(p => [...p, newTopic]);
      toast.success(`Topic "${title}" submitted for review!`);
      setOpen(false);
      setActiveTab("proposals");
    } catch { toast.error("Failed to submit topic"); }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editT) return;
    try {
      const updated = await fetchFromApi(`/topics/${editT.id}/`, {
        method: "PUT",
        body: JSON.stringify({ title, description: desc, proposer: editT.proposer, proposerType: editT.proposerType, filiere: fil, status: editT.status, assignedTeam: editT.assignedTeam }),
      });
      setTopics(p => p.map(t => t.id === editT.id ? updated : t));
      toast.success("Topic updated"); setEditT(null);
    } catch { toast.error("Failed to update topic"); }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await fetchFromApi(`/topics/${deleteTarget.id}/`, { method: "DELETE" });
      setTopics(p => p.filter(t => t.id !== deleteTarget.id));
      toast.success("Topic deleted"); setDeleteTarget(null);
    } catch { toast.error("Failed to delete topic"); }
  }

  const approvedForBulk = topics.filter(t => {
    if (t.status !== "Approved") return false;
    if (filterFiliere === "All") return true;
    return normFil(t.filiere) === normFil(filterFiliere);
  });
  const approvedVisibleCount = approvedForBulk.filter(t => !t.is_hidden).length;
  const approvedHiddenCount  = approvedForBulk.filter(t => t.is_hidden).length;
  // Track whether a bulk-hide was ever performed so "Show all" stays available
  // even when the backend filters hidden topics out of the re-fetched list.
  const [everHid, setEverHid] = useState(false);

  async function handleBulkVisibility(hide: boolean) {
    setBulkLoading(true);
    try {
      const body: { hide: boolean; status: string; filiere?: string } = { hide, status: "Approved" };
      if (filterFiliere !== "All") body.filiere = filterFiliere;
      const res = await fetchFromApi("/topics/bulk-visibility/", {
        method: "POST",
        body: JSON.stringify(body),
      });
      const updated = await fetchFromApi("/topics/");
      setTopics(Array.isArray(updated) ? updated : []);
      toast.success(res?.message || (hide ? "All topics hidden" : "All topics visible"));
      if (hide) setEverHid(true);
      else setEverHid(false);
      setBulkHideConfirm(null);
    } catch (err: any) {
      toast.error(err?.message || "Bulk update failed");
    } finally {
      setBulkLoading(false);
    }
  }

  async function handleToggleHide(topic: Topic) {
    try {
      const updated = await fetchFromApi(`/topics/${topic.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ is_hidden: !topic.is_hidden }),
      });
      setTopics(p => p.map(t => (t.id === topic.id ? { ...t, ...updated } : t)));
      toast.success(
        updated.is_hidden
          ? `"${topic.title}" is hidden from all users`
          : `"${topic.title}" is visible again`
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to update topic visibility");
    }
  }

  async function handleApprove(topic: Topic, decision: "Approved" | "Rejected") {
    try {
      await fetchFromApi(`/topics/${topic.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ status: decision }),
      });
      setTopics(p => p.map(t => t.id === topic.id ? { ...t, status: decision === "Approved" ? "Approved" : "Proposed" } : t));
      toast.success(`Topic "${topic.title}" ${decision === "Approved" ? "approved ✓" : "sent back to Proposed"}`);
    } catch { toast.error("Failed to update topic status"); }
  }

  async function handleSelect() {
    if (!selectTarget || !myTeam) return;
    try {
      await fetchFromApi(`/topics/${selectTarget.id}/select/`, {
        method: "POST",
        body: JSON.stringify({ team_name: myTeam.name }),
      });
      setTopics(p => p.map(t => t.id === selectTarget.id ? { ...t, status: "Selected", assignedTeam: myTeam.name } : t));
      setMyTeam(prev => prev ? { ...prev, topic: selectTarget.title } : prev);
      toast.success(`You selected "${selectTarget.title}" for team ${myTeam.name}!`);
      setSelectTarget(null);
      setActiveTab("selected");
    } catch (err: any) {
      toast.error(err.message || "This topic was already taken — try another!");
      setSelectTarget(null);
    }
  }

  async function handleAdminAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!adminAssignTarget || !adminPickedTeam) return;
    try {
      await fetchFromApi(`/topics/${adminAssignTarget.id}/select/`, {
        method: "POST",
        body: JSON.stringify({ team_name: adminPickedTeam }),
      });
      setTopics(p => p.map(t => t.id === adminAssignTarget.id
        ? { ...t, status: "Selected", assignedTeam: adminPickedTeam } : t));
      setAllTeams(prev => prev.map(t => t.name === adminPickedTeam ? { ...t, topic: adminAssignTarget.title } : t));
      toast.success(`Topic "${adminAssignTarget.title}" assigned to team "${adminPickedTeam}"!`);
      setAdminAssignTarget(null);
      setAdminPickedTeam("");
      setActiveTab("selected");
    } catch (err: any) {
      toast.error(err.message || "Failed to assign topic to team");
    }
  }

  async function handleDeselect() {
    if (!deselectTarget) return;
    try {
      await fetchFromApi(`/topics/${deselectTarget.id}/deselect/`, { method: "POST" });
      const prevTeam = deselectTarget.assignedTeam;
      setTopics(p => p.map(t => t.id === deselectTarget.id
        ? { ...t, status: "Approved", assignedTeam: null } : t));
      // Clear student's local team topic
      if (isStudent && myTeam && myTeam.name === prevTeam) {
        setMyTeam(prev => prev ? { ...prev, topic: null } : prev);
      }
      // Clear admin allTeams entry
      if ((isAdmin || canManageTopics) && prevTeam) {
        setAllTeams(prev => prev.map(t => t.name === prevTeam ? { ...t, topic: '' } : t));
      }
      toast.success(`Topic "${deselectTarget.title}" released — back to Available.`);
      setDeselectTarget(null);
      setActiveTab("available");
    } catch (err: any) {
      toast.error(err.message || "Failed to release topic selection");
      setDeselectTarget(null);
    }
  }

  const formFields = (
    <>
      <Field label="Title" id="top-title">
        <input id="top-title" className={inputCls} value={title} onChange={e => setTitle(e.target.value)} required placeholder="e.g. AI-based Scheduling System" />
      </Field>
      <Field label="Description" id="top-desc">
        <textarea id="top-desc" className={inputCls} rows={3} value={desc} onChange={e => setDesc(e.target.value)} required placeholder="Briefly describe the topic scope and objectives..." />
      </Field>
      {!isStudent && (
        <Field label="Filière" id="top-fil">
          <select id="top-fil" className={inputCls} value={fil} onChange={e => setFil(e.target.value)} required>
            {availableFilieres.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </Field>
      )}
    </>
  );

  const tabs: { id: Tab; label: string; icon: React.ElementType; count: number; color: string }[] = [
    { id: "proposals", label: "Proposals", icon: FileText, count: proposalTopics.length, color: "text-warning" },
    { id: "available", label: "Available", icon: CheckCircle2, count: availableTopics.length, color: "text-success" },
    { id: "selected",  label: "Selected",  icon: Lock,        count: selectedTopics.length,  color: "text-chart-3" },
  ];

  const currentList = activeTab === "proposals" ? proposalTopics : activeTab === "available" ? availableTopics : selectedTopics;

  return (
    <DashboardLayout activePage="topics">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-1">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-body text-2xl font-bold text-dashboard-foreground">PFE Topics</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {isStudent
                ? `Browsing topics for ${myFiliere || "your filière"}`
                : "Manage and review PFE topic proposals across all filières"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isStudent && academicStep === 2 && (
              <button
                type="button" onClick={openAdd}
                className="flex items-center gap-2 rounded-lg border border-chart-4/50 bg-chart-4/10 px-4 py-2 text-sm font-semibold text-chart-4 hover:bg-chart-4/20 transition"
              >
                <Plus className="h-4 w-4" /> Propose a Topic
              </button>
            )}
            {canAdd && (
              <button
                type="button" onClick={openAdd}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition"
              >
                <Plus className="h-4 w-4" /> Add Topic
              </button>
            )}
            {(isAdmin || canManageTopics) && (
              <button
                type="button"
                onClick={() => { setImportRows([]); setImportResult(null); setIsImportOpen(true); }}
                className="flex items-center gap-2 rounded-lg border border-chart-3/50 bg-chart-3/10 px-4 py-2 text-sm font-semibold text-chart-3 hover:bg-chart-3/20 transition"
              >
                <Upload className="h-4 w-4" /> Import CSV
              </button>
            )}
          </div>
        </div>

        {/* Workflow banner for students */}
        {isStudent && (
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-border/60 bg-dashboard-card px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${myTeam ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                Step 1 {myTeam ? "✓" : "—"}
              </span>
              <span className="text-muted-foreground/50">Team Formation</span>
            </div>
            <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded-full bg-chart-4/15 px-2 py-0.5 text-[10px] font-bold text-chart-4">Step 2</span>
              <span>Propose Topics</span>
            </div>
            <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${teamHasTopic ? "bg-success/15 text-success" : "bg-chart-3/15 text-chart-3"}`}>
                Step 3 {teamHasTopic ? "✓" : ""}
              </span>
              <span>Select Topic</span>
            </div>
            {myTeam && (
              <div className="ml-auto flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">Team:</span>
                <span className="font-semibold text-dashboard-foreground">{myTeam.name}</span>
                {teamHasTopic && (
                  <><span className="text-muted-foreground">·</span>
                  <span className="font-semibold text-success">Topic selected ✓</span></>
                )}
              </div>
            )}
            {!myTeam && (
              <div className="ml-auto text-xs text-warning font-medium">⚠ Join a team first to select a topic</div>
            )}
          </div>
        )}
      </div>

      {/* Filière Filter (admin/encadrant only) */}
      {!isStudent && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <label className="text-sm font-semibold text-dashboard-foreground">Filière:</label>
          <div className="flex flex-wrap gap-2">
            {(isAdmin || teacherFilieres.length !== 1) && (
              <button
                type="button"
                onClick={() => setFilterFiliere("All")}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${filterFiliere === "All" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-muted-foreground hover:text-foreground"}`}
              >All</button>
            )}
            {availableFilieres.map(f => (
              <button
                key={f} type="button"
                onClick={() => setFilterFiliere(f)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${filterFiliere === f ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-muted-foreground hover:text-foreground"}`}
              >{f}</button>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 flex items-center gap-1 rounded-xl border border-border/60 bg-dashboard-card p-1">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id} type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition ${active ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-surface"}`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className={`rounded-full px-1.5 text-[10px] font-bold ${active ? "bg-white/20" : "bg-muted"}`}>{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Tab description */}
      <div className="mb-5 rounded-lg border-l-4 border-l-chart-3 bg-dashboard-card px-4 py-3">
        {activeTab === "proposals" && (
          <p className="text-sm text-muted-foreground">
            {isAdmin ? "Review student and teacher proposals. Approve topics to make them available for selection." :
             canValidateTopics ? "Review proposals in your filière scope. Approve topics to make them available for selection." :
             academicStep !== 2 ? <span className="text-warning">⚠ Proposing topics is only available during Step 2. Currently at Step {academicStep}.</span> :
             isEncadrant ? "Your proposed topics await admin approval before students can select them." :
             "Your submitted proposals are shown here. The admin will review and approve them."}
          </p>
        )}
        {activeTab === "available" && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {isStudent && teamHasTopic ? "Your team has already selected a topic. See the Selected tab." :
               isStudent && !myTeam ? "You need to be in a team first before you can select a topic." :
               isStudent && academicStep !== 3 ? <span className="text-warning">⚠ Topic selection is only available during Step 3. Currently at Step {academicStep}.</span> :
               isStudent && canSelectTopic ? "✓ You can select a topic for your team. First come, first served — once selected, it's reserved for your team." :
               isAdmin ? "Approved topics for selection. Hidden topics are only visible to you." :
               "Approved topics available for student teams to select."}
            </p>
            {canManageTopics && (
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  disabled={bulkLoading || approvedVisibleCount === 0}
                  onClick={() => setBulkHideConfirm("hide")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-warning/40 bg-warning/10 px-3 py-1.5 text-xs font-semibold text-warning transition hover:bg-warning/20 disabled:opacity-40"
                >
                  <EyeOff className="h-3.5 w-3.5" /> Hide all
                </button>
                {/* Show all stays visible/enabled even when hidden topics aren't
                    returned by the API for non-admin users (backend may filter them) */}
                <button
                  type="button"
                  disabled={bulkLoading || (approvedHiddenCount === 0 && !everHid)}
                  onClick={() => setBulkHideConfirm("show")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-success/40 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success transition hover:bg-success/20 disabled:opacity-40"
                >
                  <Eye className="h-3.5 w-3.5" /> Show all
                </button>
              </div>
            )}
          </div>
        )}
        {activeTab === "selected" && (
          <p className="text-sm text-muted-foreground">Topics that have been claimed by teams. These are no longer available for selection.</p>
        )}
      </div>

      {/* Topic Cards */}
      {currentList.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/60 bg-dashboard-card py-16 text-center">
          <BookOpen className="mb-3 h-10 w-10 text-muted-foreground/40" />
          <p className="text-sm font-medium text-muted-foreground">No topics in this section yet</p>
          {activeTab === "proposals" && canPropose && (
            <button type="button" onClick={openAdd} className="mt-4 flex items-center gap-2 rounded-lg border border-chart-4/50 px-4 py-2 text-xs font-semibold text-chart-4 hover:bg-chart-4/10 transition">
              <Plus className="h-3.5 w-3.5" /> Propose a Topic
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {currentList.map(topic => {
            const cfg = STATUS_CFG[topic.status] || STATUS_CFG["Proposed"];
            const Icon = cfg.icon;
            const isOwnTopic = topic.proposer === profile?.name;
            const isMyTeamTopic = myTeam && topic.assignedTeam === myTeam.name;
            const hideProposerInfo = isStudent && activeTab !== "proposals";

            return (
              <article
                key={topic.id}
                className={`group relative flex flex-col rounded-xl border bg-dashboard-card p-5 shadow-sm transition-all hover:shadow-md ${
                  isMyTeamTopic ? "border-success/40 ring-1 ring-success/20" : "border-border/60"
                } ${topic.is_hidden ? "border-warning/40 opacity-75" : ""} ${
                  topic.status === "Selected" || topic.status === "Locked" ? "opacity-80" : ""
                }`}
              >
                {/* Top row */}
                <div className="mb-3 flex items-start justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>
                    <Icon className="h-3 w-3" />{cfg.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {!hideProposerInfo && (
                      <span className={`rounded-full border border-border/50 px-2 py-0.5 text-[10px] font-medium ${topic.proposerType === "Teacher" ? "text-chart-3" : "text-chart-4"}`}>
                        {topic.proposerType}
                      </span>
                    )}
                    {isMyTeamTopic && <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-bold text-success">Your Team</span>}
                    {(isAdmin || canManageTopics) && topic.is_hidden && (
                      <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">Hidden</span>
                    )}
                  </div>
                </div>

                {/* Content */}
                <h2 className="mb-1.5 font-body text-sm font-bold text-dashboard-foreground">{topic.title}</h2>
                <p className="mb-4 flex-1 text-xs text-muted-foreground line-clamp-3">{topic.description}</p>

                {/* Meta */}
                <div className="mb-4 space-y-1.5 border-t border-border/40 pt-3">
                  <div className={`flex items-center text-xs text-muted-foreground ${hideProposerInfo ? "" : "justify-between"}`}>
                    <span className="rounded bg-surface px-2 py-0.5 font-mono text-[10px]">{topic.filiere}</span>
                    {!hideProposerInfo && <span>{topic.proposer}</span>}
                  </div>
                  {topic.assignedTeam && (
                    <div className="flex items-center gap-1.5 rounded-md bg-chart-3/10 px-2.5 py-1.5">
                      <Users className="h-3 w-3 text-chart-3" />
                      <span className="text-xs font-semibold text-chart-3">{topic.assignedTeam}</span>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap gap-2">
                  {/* Admin / Chef: Approve/Reject (proposal tab only, in scope) */}
                  {canValidateTopic(topic) && activeTab === "proposals" && topic.status !== "Approved" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleApprove(topic, "Approved")}
                        className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-success/40 py-1.5 text-xs font-semibold text-success hover:bg-success/15 transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(topic, "Rejected")}
                        className="flex items-center justify-center gap-1 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/15 transition"
                      >
                        Reject
                      </button>
                    </>
                  )}

                  {/* Student: Select (available tab) */}
                  {isStudent && activeTab === "available" && canSelectTopic && (
                    <button
                      type="button"
                      onClick={() => setSelectTarget(topic)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-chart-3 px-3 py-1.5 text-xs font-bold text-white hover:bg-chart-3/90 transition"
                    >
                      <MousePointerClick className="h-3.5 w-3.5" /> Select for My Team
                    </button>
                  )}

                  {/* Admin: Assign to Team (available tab) */}
                  {canManageTopic(topic) && activeTab === "available" && !topic.is_hidden && (
                    <button
                      type="button"
                      onClick={() => { setAdminAssignTarget(topic); setAdminPickedTeam(""); }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-chart-4 px-3 py-1.5 text-xs font-bold text-white hover:bg-chart-4/90 transition"
                    >
                      <UserCheck className="h-3.5 w-3.5" /> Assign to Team
                    </button>
                  )}

                  {/* Admin: Hide / unhide (available tab) */}
                  {canManageTopic(topic) && activeTab === "available" && (
                    <button
                      type="button"
                      onClick={() => handleToggleHide(topic)}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        topic.is_hidden
                          ? "border-success/40 text-success hover:bg-success/15"
                          : "border-warning/40 text-warning hover:bg-warning/15"
                      }`}
                    >
                      {topic.is_hidden ? (
                        <><Eye className="h-3.5 w-3.5" /> Show to users</>
                      ) : (
                        <><EyeOff className="h-3.5 w-3.5" /> Hide from users</>
                      )}
                    </button>
                  )}

                  {/* Student & Admin: Deselect (selected tab) */}
                  {activeTab === "selected" && (canManageTopic(topic) || (isStudent && myTeam && topic.assignedTeam === myTeam.name)) && (
                    <button
                      type="button"
                      onClick={() => setDeselectTarget(topic)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10 transition"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Remove Selection
                    </button>
                  )}

                  {/* Edit / Delete — non-admin can only edit during Step 2 */}
                  {(canManageTopic(topic) || ((isEncadrant && isOwnTopic) || (isStudent && isOwnTopic && activeTab === "proposals")) && academicStep === 2) && (
                    <>
                      {(activeTab === "proposals" || canManageTopic(topic)) && (
                        <button
                          type="button" onClick={() => openEdit(topic)}
                          className="flex items-center justify-center gap-1 rounded-lg border border-border/50 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-chart-3/10 hover:text-chart-3 transition"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                      {canManageTopic(topic) && (
                        <button
                          type="button" onClick={() => setDeleteTarget(topic)}
                          className="flex items-center justify-center gap-1 rounded-lg border border-border/50 px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <Modal open={open} onClose={() => setOpen(false)} title={isStudent ? "Propose a Topic" : "Add Topic"}>
        <form onSubmit={handleAdd}>{formFields}<SubmitBtn label={isStudent ? "Submit Proposal" : "Add Topic"} /></form>
      </Modal>

      <Modal open={!!editT} onClose={() => setEditT(null)} title={`Edit: ${editT?.title ?? ""}`}>
        <form onSubmit={handleEdit}>{formFields}<SubmitBtn label="Save Changes" /></form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Topic"
        message={`Are you sure you want to delete "${deleteTarget?.title}"? This cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={bulkHideConfirm === "hide"}
        title="Hide all available topics?"
        message={`Hide ${approvedVisibleCount} approved topic(s)${filterFiliere !== "All" ? ` in ${filterFiliere}` : ""}? Students and teachers will no longer see them.`}
        confirmLabel={bulkLoading ? "Hiding…" : "Hide all"}
        confirmStyle="primary"
        onConfirm={() => handleBulkVisibility(true)}
        onCancel={() => !bulkLoading && setBulkHideConfirm(null)}
      />

      <ConfirmDialog
        open={bulkHideConfirm === "show"}
        title="Show all available topics?"
        message={`Make ${approvedHiddenCount} hidden topic(s) visible again${filterFiliere !== "All" ? ` in ${filterFiliere}` : ""}?`}
        confirmLabel={bulkLoading ? "Updating…" : "Show all"}
        confirmStyle="primary"
        onConfirm={() => handleBulkVisibility(false)}
        onCancel={() => !bulkLoading && setBulkHideConfirm(null)}
      />

      {/* Student select confirm */}
      <Modal open={!!selectTarget} onClose={() => setSelectTarget(null)} title="Confirm Topic Selection">
        <div className="space-y-4">
          <div className="rounded-lg border border-chart-3/30 bg-chart-3/10 p-4">
            <p className="text-sm font-bold text-dashboard-foreground mb-1">{selectTarget?.title}</p>
            <p className="text-xs text-muted-foreground">{selectTarget?.description}</p>
          </div>
          <div className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3">
            <p className="text-xs text-warning font-semibold">⚠ This is a permanent action (FIFO)</p>
            <p className="text-xs text-muted-foreground mt-1">Once you confirm, this topic is reserved for <strong>{myTeam?.name}</strong> and no other team can select it.</p>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setSelectTarget(null)} className="flex-1 rounded-lg border border-border/60 py-2 text-sm text-muted-foreground hover:bg-surface transition">Cancel</button>
            <button type="button" onClick={handleSelect} className="flex-1 rounded-lg bg-chart-3 py-2 text-sm font-bold text-white hover:bg-chart-3/90 transition">Confirm Selection</button>
          </div>
        </div>
      </Modal>

      {/* Admin: Assign topic to team */}
      <Modal open={!!adminAssignTarget} onClose={() => { setAdminAssignTarget(null); setAdminPickedTeam(""); }} title="Assign Topic to Team">
        <form onSubmit={handleAdminAssign} className="space-y-4">
          <div className="rounded-lg border border-chart-4/30 bg-chart-4/10 p-3">
            <p className="text-xs text-muted-foreground mb-0.5">Topic</p>
            <p className="text-sm font-bold text-dashboard-foreground">{adminAssignTarget?.title}</p>
            <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{adminAssignTarget?.description}</p>
          </div>
          <Field label="Select a Team" id="admin-team-pick">
            <select
              id="admin-team-pick"
              className={inputCls}
              value={adminPickedTeam}
              onChange={e => setAdminPickedTeam(e.target.value)}
              required
            >
              <option value="">— Choose a team —</option>
              {allTeams
                .filter(t => !t.topic && adminAssignTarget &&
                  t.filiere.toLowerCase().replace(/[^a-z]/g,'') ===
                  adminAssignTarget.filiere.toLowerCase().replace(/[^a-z]/g,''))
                .map(t => (
                  <option key={t.id} value={t.name}>{t.name} ({t.filiere})</option>
                ))}
            </select>
          </Field>
          {allTeams.filter(t => !t.topic && adminAssignTarget &&
              t.filiere.toLowerCase().replace(/[^a-z]/g,'') ===
              adminAssignTarget.filiere.toLowerCase().replace(/[^a-z]/g,'')).length === 0 && (
            <p className="text-xs text-warning">⚠ No available teams for filière <strong>{adminAssignTarget?.filiere}</strong>.</p>
          )}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={() => { setAdminAssignTarget(null); setAdminPickedTeam(""); }}
              className="flex-1 rounded-lg border border-border/60 py-2 text-sm text-muted-foreground hover:bg-surface transition">Cancel</button>
            <button type="submit" disabled={!adminPickedTeam}
              className="flex-1 rounded-lg bg-chart-4 py-2 text-sm font-bold text-white hover:bg-chart-4/90 transition disabled:opacity-50">Assign Topic</button>
          </div>
        </form>
      </Modal>

      {/* Deselect confirm */}
      <Modal open={!!deselectTarget} onClose={() => setDeselectTarget(null)} title="Remove Topic Selection">
        <div className="space-y-4">
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
            <p className="text-sm font-bold text-dashboard-foreground mb-1">{deselectTarget?.title}</p>
            <p className="text-xs text-muted-foreground">Currently assigned to: <strong>{deselectTarget?.assignedTeam}</strong></p>
          </div>
          <div className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3">
            <p className="text-xs text-warning font-semibold">⚠ This will release the topic</p>
            <p className="text-xs text-muted-foreground mt-1">The topic will return to <strong>Available</strong> and other teams can select it. The team will no longer have a topic assigned.</p>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setDeselectTarget(null)} className="flex-1 rounded-lg border border-border/60 py-2 text-sm text-muted-foreground hover:bg-surface transition">Cancel</button>
            <button type="button" onClick={handleDeselect} className="flex-1 rounded-lg bg-destructive py-2 text-sm font-bold text-white hover:bg-destructive/80 transition">Remove Selection</button>
          </div>
        </div>
      </Modal>

      {/* ── Import Topics CSV Modal (Admin only) ── */}
      <Modal open={isImportOpen} onClose={() => setIsImportOpen(false)} title="Import Topics from CSV">
        <div className="space-y-5">

          {/* Instructions + template download */}
          <div className="rounded-lg border border-border/60 bg-surface/60 p-4 space-y-2">
            <p className="text-xs text-muted-foreground">
              Upload a <strong>.csv</strong> file with the columns below. All imported topics go directly to <span className="text-success font-semibold">Available</span> status.
            </p>
            <div className="flex items-center gap-2 rounded bg-dashboard-card border border-border/40 px-3 py-1.5 font-mono text-xs text-muted-foreground">
              <span className="text-chart-3 font-bold">filiere</span>
              <span>,</span>
              <span className="text-chart-4 font-bold">title</span>
              <span>,</span>
              <span className="text-foreground/60">description</span>
            </div>
            <button
              type="button"
              onClick={downloadTemplate}
              className="flex items-center gap-1.5 text-xs text-primary hover:underline mt-1"
            >
              <Download className="h-3 w-3" /> Download sample template
            </button>
          </div>

          {/* File picker */}
          <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border hover:border-primary/60 bg-dashboard-card cursor-pointer transition p-6">
            <Upload className="h-7 w-7 text-muted-foreground" />
            <span className="text-sm font-medium text-muted-foreground">Click to choose a CSV file</span>
            <span className="text-xs text-muted-foreground/60">filiere, title, description</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFile} />
          </label>

          {/* Preview table */}
          {importRows.length > 0 && !importResult && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-dashboard-foreground">
                  Preview — <span className="text-primary">{importRows.length}</span> rows
                </p>
                <button
                  type="button"
                  onClick={() => setImportRows([])}
                  className="text-xs text-destructive hover:underline"
                >Clear</button>
              </div>
              <div className="max-h-52 overflow-y-auto rounded-lg border border-border/60">
                <table className="w-full text-xs">
                  <thead className="bg-dashboard-card sticky top-0">
                    <tr>
                      <th className="py-2 px-3 text-left text-muted-foreground font-semibold border-b border-border/40">Filière</th>
                      <th className="py-2 px-3 text-left text-muted-foreground font-semibold border-b border-border/40">Title</th>
                      <th className="py-2 px-3 text-left text-muted-foreground font-semibold border-b border-border/40 hidden sm:table-cell">Description</th>
                      <th className="py-2 px-2 border-b border-border/40"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {importRows.map((row, i) => (
                      <tr key={i} className="border-b border-border/20 hover:bg-surface/40">
                        <td className="py-1.5 px-3 text-chart-3 font-medium whitespace-nowrap">{row.filiere}</td>
                        <td className="py-1.5 px-3 text-foreground">{row.title}</td>
                        <td className="py-1.5 px-3 text-muted-foreground hidden sm:table-cell truncate max-w-[160px]">{row.description || <span className="italic opacity-50">—</span>}</td>
                        <td className="py-1.5 px-2">
                          <button
                            type="button"
                            onClick={() => setImportRows(r => r.filter((_, j) => j !== i))}
                            className="text-destructive/70 hover:text-destructive transition"
                          ><XCircle className="h-3.5 w-3.5" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Result summary */}
          {importResult && (
            <div className="space-y-2">
              {importResult.created > 0 && (
                <div className="flex items-center gap-2 rounded-lg bg-success/15 border border-success/30 px-4 py-3">
                  <CheckCircle2 className="h-4 w-4 text-success" />
                  <span className="text-sm font-semibold text-success">{importResult.created} topics imported to Available</span>
                </div>
              )}
              {importResult.errors.length > 0 && (
                <div className="rounded-lg bg-destructive/10 border border-destructive/30 px-4 py-3 space-y-1">
                  <p className="text-xs font-bold text-destructive">{importResult.errors.length} row(s) failed:</p>
                  {importResult.errors.map((e: any, i: number) => (
                    <p key={i} className="text-xs text-muted-foreground">Row {e.row}: {e.reason}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => { setIsImportOpen(false); setImportRows([]); setImportResult(null); }}
              className="flex-1 rounded-lg border border-border/60 py-2 text-sm text-muted-foreground hover:bg-surface transition"
            >
              {importResult ? 'Close' : 'Cancel'}
            </button>
            {!importResult && (
              <button
                type="button"
                onClick={handleImport}
                disabled={!importRows.length || importLoading}
                className="flex-1 rounded-lg bg-chart-3 py-2 text-sm font-bold text-white hover:bg-chart-3/90 transition disabled:opacity-40"
              >
                {importLoading ? 'Importing…' : `Import ${importRows.length || ''} Topics`}
              </button>
            )}
          </div>
        </div>
      </Modal>

    </DashboardLayout>
  );
}
