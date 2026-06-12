import { useRef, useState, useEffect } from "react";
import { fetchFromApi, fetchFromApiFormData, asApiList } from "@/api";
import { canManageScoped, isAdminRole, isTeacherRole, hasChefFiliere, hasChefDepartement } from "@/lib/roles";
import { filterItemsByScopeTeams, getViewerScopeTeams } from "@/lib/announcementVisibility";
import {
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  Upload,
  XCircle,
  FilePlus2,
  ExternalLink,
  Tag,
  AlignLeft,
  BookOpen,
  Trash2,
  Pencil,
  Download,
  Eye
} from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { markNavSectionSeen, notifyNavBadgesUpdated } from "@/lib/navBadges";

type SubStatus = "Waiting" | "Accepted" | "Needs Revision";
const statusConfig: Record<SubStatus, { bg: string; text: string; icon: React.ElementType }> = {
  "Waiting": { bg: "bg-warning/15", text: "text-warning", icon: Clock },
  "Accepted": { bg: "bg-success/15", text: "text-success", icon: CheckCircle2 },
  "Needs Revision": { bg: "bg-destructive/15", text: "text-destructive", icon: XCircle },
};

type Submission = {
  id: number;
  title: string;
  team: string;
  topic: string;
  size: string;
  date: string;
  status: SubStatus;
  hasRepo: boolean;
  repoUrl: string;
  reportType: string;
  abstract: string;
  keywords: string;
  pageCount: string;
  filiere: string;
  fileUrl?: string;   // URL of the uploaded PDF/document
};

const reportTypes = ["Final Report", "Draft", "Appendix", "Technical Document", "Research Paper"];
const normStr = (s: string) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Reads a File and returns it as a base64 data-URL (persists across reloads). */
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
const LS_KEY = (id: number | string) => `pfe_submission_file_${id}`;

/**
 * Converts a base64 data-URL to a Blob URL.
 * Blob URLs have no size limit (unlike data: URLs which Chrome caps at ~2 MB).
 */
function dataUrlToBlobUrl(dataUrl: string): string {
  const [header, base64] = dataUrl.split(",");
  const mime = header.match(/:(.*?);/)?.[1] || "application/pdf";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });
  return URL.createObjectURL(blob);
}

export default function SubmissionsPage() {
  const { profile } = useUser();
  const isAdmin = isAdminRole(profile?.role);
  const isTeacher = isTeacherRole(profile?.role);
  const isChefFiliere = hasChefFiliere(profile?.responsibilities);
  const isChefDept = hasChefDepartement(profile?.responsibilities);
  const isChef = isChefFiliere || isChefDept;
  const canManageSubs = canManageScoped(profile?.role, profile?.responsibilities);
  const canReview = isAdmin || isTeacher;

  const profileFilieres = isAdmin ? [] : [...new Set([
    ...(profile?.filieres || []),
    ...(profile?.filiere ? [profile.filiere] : []),
  ])].filter(Boolean);
  const defaultFiliere = !isAdmin && profileFilieres.length === 1 ? profileFilieres[0] : "All";

  const [subs, setSubs] = useState<Submission[]>([]);
  const [filterFiliere, setFilterFiliere] = useState(defaultFiliere);
  const [filterTeam, setFilterTeam] = useState("All");
  const [addOpen, setAddOpen] = useState(false);
  const [reviewSub, setReviewSub] = useState<Submission | null>(null);
  const [detailSub, setDetailSub] = useState<Submission | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Submission | null>(null);
  const [filieres, setFilieres] = useState<string[]>([]);
  const [allTeams, setAllTeams] = useState<any[]>([]);
  // Teacher's own supervised teams (fetched from dedicated endpoint, same as My Teams page)
  const [teacherOwnTeams, setTeacherOwnTeams] = useState<any[]>([]);

  // ── Add-form state ──
  const [aTitle, setATitle] = useState("");
  const [aTeam, setATeam] = useState("");
  const [aType, setAType] = useState(reportTypes[0]);
  const [aAbstract, setAAbstract] = useState("");
  const [aKeywords, setAKeywords] = useState("");
  const [aPages, setAPages] = useState("");
  const [aRepo, setARepo] = useState("");
  const [aFile, setAFile] = useState<File | null>(null);
  const [aDragging, setADragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // ── Review state ──
  const [rStatus, setRStatus] = useState<SubStatus>("Accepted");
  const [rFeedback, setRFeedback] = useState("");

  // ── Derived role helpers ──

  // Student's own team
  const myTeam = allTeams.find(
    t => Array.isArray(t.members) && t.members.includes(profile?.name || "")
  );

  // Only students with a team (or admins) can submit
  const canSubmit = isAdmin || (!isTeacher && !!myTeam);

  // Teams shown in the dropdown (add-form): admin sees all, student sees only their own
  const teamsForDropdown = isAdmin ? allTeams : myTeam ? [myTeam] : [];

  // Filière auto-derived from the selected team object (add-form)
  const selectedTeamObj = allTeams.find(t => t.name === aTeam);
  const aFiliere =
    selectedTeamObj?.filiere ||
    (filterFiliere !== "All" ? filterFiliere : filieres[0]) ||
    "";

  // ── Teacher's scope (from dedicated API endpoint — same as My Teams page) ──
  // teacherOwnTeams is populated from /auth/encadrant-students/ in the data fetch below.
  const scopeTeams = getViewerScopeTeams(allTeams, teacherOwnTeams, {
    isAdmin,
    isChefFiliere,
    isChefDept,
    isTeacher,
  });
  const teacherFilieres = [...new Set(scopeTeams.map((t: any) => t.filiere).filter(Boolean))];
  const teacherHasMultiFilieres = teacherFilieres.length > 1;

  // Teams available in the team-filter dropdown (role-aware)
  const teamsForFilter =
    isAdmin
      ? (filterFiliere === "All" ? allTeams : allTeams.filter(t => normStr(t.filiere) === normStr(filterFiliere)))
      : isTeacher
        ? (filterFiliere === "All" ? scopeTeams : scopeTeams.filter((t: any) => normStr(t.filiere) === normStr(filterFiliere)))
        : [];

  // ── Data fetching ──
  useEffect(() => {
    fetchFromApi("/submissions/")
      .then((d) => {
        const arr: Submission[] = asApiList<Submission>(d);
        const withFiles = arr.map(sub => {
          if (sub.fileUrl) return sub;
          // Fallback: check localStorage for legacy local base64 files
          const stored = localStorage.getItem(LS_KEY(sub.id));
          return stored ? { ...sub, fileUrl: stored } : sub;
        });
        setSubs(withFiles);
      })
      .catch(() => toast.error("Failed to fetch submissions"));

    fetchFromApi("/filieres/")
      .then((d: any[]) =>
        setFilieres(Array.isArray(d) ? d.map((f: any) => f.name).filter(Boolean) : [])
      )
      .catch(() => { });

    fetchFromApi("/teams/")
      .then((d) => setAllTeams(asApiList<any>(d)))
      .catch(() => { });

    // Teacher: fetch own supervised teams from the same endpoint as My Teams page
    if (isTeacher) {
      fetchFromApi("/auth/encadrant-students/")
        .then((data: any) => {
          const list = data.teams ?? data;
          setTeacherOwnTeams(Array.isArray(list) ? list : []);
        })
        .catch(() => { });
    }
  }, [isTeacher]);

  // Auto-set aTeam once teams are loaded
  useEffect(() => {
    if (!aTeam) {
      if (myTeam) {
        setATeam(myTeam.name);
      } else if (isAdmin && allTeams.length > 0) {
        setATeam(allTeams[0].name);
      }
    }
  }, [myTeam, allTeams, isAdmin, aTeam]);

  // ── File view / download helpers ──
  function handleViewFile(sub: Submission) {
    if (!sub.fileUrl) return;
    // If stored as base64 data-URL, convert to a Blob URL first
    // (Chrome blocks window.open with data: URLs larger than ~2 MB)
    const url = sub.fileUrl.startsWith("data:")
      ? dataUrlToBlobUrl(sub.fileUrl)
      : sub.fileUrl;
    const win = window.open(url, "_blank", "noopener,noreferrer");
    // Revoke after opening so memory is freed
    if (sub.fileUrl.startsWith("data:")) setTimeout(() => URL.revokeObjectURL(url), 5000);
    if (!win) toast.info("Veuillez autoriser les pop-ups pour voir le fichier.");
  }

  function handleDownloadFile(sub: Submission) {
    if (!sub.fileUrl) return;
    const url = sub.fileUrl.startsWith("data:")
      ? dataUrlToBlobUrl(sub.fileUrl)
      : sub.fileUrl;
    const link = document.createElement("a");
    link.href = url;
    link.download = sub.title || "rapport.pdf";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (sub.fileUrl.startsWith("data:")) setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ── Handlers ──
  function handleFileDrop(e: React.DragEvent) {
    e.preventDefault();
    setADragging(false);
    const file = e.dataTransfer.files[0];
    if (file?.type === "application/pdf") { setAFile(file); setATitle(file.name); }
    else toast.error("Please drop a PDF file");
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) { setAFile(file); setATitle(file.name); }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!aFile) return toast.error("Please upload a PDF file");
    if (!aTeam) return toast.error("Please select a team");
    if (!aFiliere) return toast.error("Could not determine filière for the selected team");

    const formData = new FormData();
    formData.append("title", aTitle);
    formData.append("team", aTeam);
    formData.append("topic", selectedTeamObj?.topic || "PFE Project");
    formData.append("size", (aFile.size / 1024 / 1024).toFixed(1) + " MB");
    formData.append("date", new Date().toLocaleDateString("en-GB", { month: "short", day: "numeric", year: "numeric" }));
    formData.append("status", "Waiting");
    formData.append("hasRepo", String(!!aRepo));
    formData.append("repoUrl", aRepo);
    formData.append("reportType", aType);
    formData.append("abstract", aAbstract);
    formData.append("keywords", aKeywords);
    formData.append("pageCount", aPages);
    formData.append("filiere", aFiliere);
    formData.append("file", aFile);

    try {
      const newSub = await fetchFromApiFormData("/submissions/", formData);
      setSubs((p) => [newSub, ...p]);
      toast.success("Submission uploaded successfully");
      setAddOpen(false);
      setAFile(null); setATitle(""); setAAbstract(""); setAKeywords(""); setAPages(""); setARepo("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload submission");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await fetchFromApi(`/submissions/${deleteTarget.id}/`, { method: "DELETE" });
      localStorage.removeItem(LS_KEY(deleteTarget.id));
      setSubs(subs.filter(s => s.id !== deleteTarget.id));
      toast.success("Submission deleted");
      setDeleteTarget(null);
    } catch { toast.error("Failed to delete submission"); }
  }

  async function handleReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewSub) return;
    try {
      const updated = await fetchFromApi(`/submissions/${reviewSub.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...reviewSub, status: rStatus }),
      });
      setSubs(prev => prev.map(s => s.id === reviewSub.id ? updated : s));
      toast.success(`Status updated to "${rStatus}"`);
      setReviewSub(null); setRFeedback("");
    } catch { toast.error("Failed to update status"); }
  }

  // ── Visible submissions (role-aware) ──
  const visibleSubs = (() => {
    let result: Submission[] = [];
    
    // Student: only their own team's submissions
    if (!isAdmin && !isTeacher) {
      result = myTeam ? subs.filter(s => normStr(s.team) === normStr(myTeam.name)) : [];
    }
    // Teacher: ONLY submissions belonging to their supervised teams — never all
    else if (isTeacher && !isAdmin) {
      result = filterItemsByScopeTeams(subs, scopeTeams, filterFiliere, filterTeam);
    }
    // Admin: all, with filière + team cascade
    else {
      result = subs;
      if (filterFiliere !== "All") result = result.filter(s => normStr(s.filiere) === normStr(filterFiliere));
      if (filterTeam    !== "All") result = result.filter(s => normStr(s.team)    === normStr(filterTeam));
    }

    // Sort by ID descending so newest is at the top
    return [...result].sort((a, b) => b.id - a.id);
  })();

  const statItems = [
    { label: "Total", value: visibleSubs.length, color: "text-chart-3", bg: "bg-chart-3/15" },
    { label: "Waiting Review", value: visibleSubs.filter(s => s.status === "Waiting").length, color: "text-warning", bg: "bg-warning/15" },
    { label: "Accepted", value: visibleSubs.filter(s => s.status === "Accepted").length, color: "text-success", bg: "bg-success/15" },
    { label: "Needs Revision", value: visibleSubs.filter(s => s.status === "Needs Revision").length, color: "text-destructive", bg: "bg-destructive/15" },
  ];

  useEffect(() => {
    if (!profile) return;
    let seen: Submission[] = [];
    if (!isAdmin && !isTeacher) {
      seen = myTeam ? subs.filter((s) => normStr(s.team) === normStr(myTeam.name)) : [];
    } else if (isTeacher && !isAdmin) {
      seen = filterItemsByScopeTeams(subs, scopeTeams, "All", "All");
    } else {
      seen = subs;
    }
    markNavSectionSeen(profile, "submissions", seen);
    notifyNavBadgesUpdated();
  }, [profile, subs, isAdmin, isTeacher, myTeam, teacherOwnTeams, allTeams]);

  return (
    <DashboardLayout activePage="submissions">
      <PageTitle
        title="Submissions"
        subtitle="Track final reports and project documents"
        actionLabel={canSubmit ? "Submit Report" : undefined}
        onAction={canSubmit ? () => setAddOpen(true) : undefined}
      />

      {/* ── Role-aware filters ── */}
      {(isAdmin || isTeacher) && (
        <div className="mb-6 flex flex-wrap items-center gap-4">

          {/* Filière filter — Admin always, Teacher only if multi-filière */}
          {(isAdmin || isChef || teacherHasMultiFilieres) && (
            <div className="flex items-center gap-2">
              <label htmlFor="filiere-filter" className="text-sm font-semibold text-dashboard-foreground">Filière:</label>
              <select
                id="filiere-filter"
                className="rounded-lg border border-border/60 bg-dashboard-card px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition hover:border-border focus:border-chart-3 focus:ring-1 focus:ring-chart-3/50"
                value={filterFiliere}
                onChange={e => { setFilterFiliere(e.target.value); setFilterTeam("All"); }}
              >
                <option value="All">Toutes les filières</option>
                {(isAdmin ? filieres : teacherFilieres).map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
          )}

          {/* Team filter — Admin & Teacher */}
          <div className="flex items-center gap-2">
            <label htmlFor="team-filter" className="text-sm font-semibold text-dashboard-foreground">Équipe:</label>
            <select
              id="team-filter"
              className="rounded-lg border border-border/60 bg-dashboard-card px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition hover:border-border focus:border-chart-3 focus:ring-1 focus:ring-chart-3/50"
              value={filterTeam}
              onChange={e => setFilterTeam(e.target.value)}
            >
              <option value="All">Toutes les équipes</option>
              {teamsForFilter.map((t: any) => <option key={t.id ?? t.name} value={t.name}>{t.name}</option>)}
            </select>
          </div>

        </div>
      )}

      {/* Stats */}
      <section className="mb-7 grid gap-3 grid-cols-2 lg:grid-cols-4" aria-label="Stats">
        {statItems.map(s => (
          <article key={s.label} className="flex items-center gap-3 rounded-xl border border-border/60 bg-dashboard-card p-4 shadow-sm">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${s.bg}`}>
              <Upload className={`h-4 w-4 ${s.color}`} />
            </div>
            <div>
              <p className="text-xl font-bold leading-none">{s.value}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{s.label}</p>
            </div>
          </article>
        ))}
      </section>

      {/* Submissions list */}
      <section className="space-y-3" aria-label="Submissions">
        {visibleSubs.length === 0 && (
          <div className="rounded-xl border border-border/60 bg-dashboard-card p-10 text-center text-muted-foreground text-sm">
            No submissions found.
          </div>
        )}
        {visibleSubs.map(sub => {
          const cfg = statusConfig[sub.status] ?? statusConfig["Waiting"];
          const StatusIcon = cfg.icon;
          return (
            <article key={sub.id} className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm transition hover:shadow-elegant">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                {/* Left */}
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-destructive/10">
                    <FileText className="h-6 w-6 text-destructive" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-body text-sm font-bold text-dashboard-foreground">{sub.title}</h2>
                      <span className="rounded-full border border-border/50 bg-surface px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{sub.reportType}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{sub.team} · {sub.topic}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {sub.size}{sub.pageCount ? ` · ${sub.pageCount} pages` : ""} · {sub.date}
                    </p>
                    {sub.filiere && (
                      <span className="mt-1 inline-block rounded-full bg-chart-3/10 px-2 py-0.5 text-[10px] font-medium text-chart-3">{sub.filiere}</span>
                    )}
                    {sub.keywords && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {sub.keywords.split(",").map(k => (
                          <span key={k} className="rounded-full bg-surface px-2 py-0.5 text-[10px] text-muted-foreground">{k.trim()}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right */}
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {sub.hasRepo && (
                    <a href={`https://${sub.repoUrl}`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-surface px-2.5 py-1 text-xs text-muted-foreground transition hover:text-foreground">
                      <GitBranch className="h-3 w-3" /> Repo <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>
                    <StatusIcon className="h-3.5 w-3.5" />{sub.status}
                  </span>

                  {/* View File + Download — only rendered when a file actually exists */}
                  {sub.fileUrl && (
                    <>
                      <button type="button" onClick={() => handleViewFile(sub)}
                        title="Voir le rapport"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-chart-3/50 hover:text-chart-3">
                        <Eye className="h-3.5 w-3.5" /> View File
                      </button>
                      <button type="button" onClick={() => handleDownloadFile(sub)}
                        title="Télécharger le rapport"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-success/50 hover:text-success">
                        <Download className="h-3.5 w-3.5" /> Télécharger
                      </button>
                    </>
                  )}

                  <button type="button" onClick={() => setDetailSub(sub)}
                    className="rounded-lg border border-border/60 bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground">
                    Détails
                  </button>
                  {canReview && (
                    <button type="button" onClick={() => { setReviewSub(sub); setRStatus(sub.status); setRFeedback(""); }}
                      className="rounded-lg border border-border/60 bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground">
                      Review
                    </button>
                  )}
                  {/* Student can delete their own submission */}
                  {!canReview && myTeam && normStr(sub.team) === normStr(myTeam.name) && (
                    <button type="button" onClick={() => setDeleteTarget(sub)}
                      title="Supprimer ma soumission"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs font-medium text-destructive transition hover:bg-destructive/20">
                      <Trash2 className="h-3.5 w-3.5" /> Supprimer
                    </button>
                  )}
                  {canManageSubs && (
                    <div className="flex items-center gap-1 border-l border-border/60 pl-2 ml-1">
                      <button type="button" onClick={() => setDetailSub(sub)}
                        className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-surface hover:text-chart-3 transition" title="Détails">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(sub)}
                        className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition" title="Supprimer">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* ── Submit Report Modal ── */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Submit PFE Report" size="lg">
        <form onSubmit={handleAdd}>
          {/* PDF drop zone */}
          <div
            onDragOver={e => { e.preventDefault(); setADragging(true); }}
            onDragLeave={() => setADragging(false)}
            onDrop={handleFileDrop}
            onClick={() => fileRef.current?.click()}
            className={`mb-5 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed py-8 text-center transition
              ${aDragging ? "border-primary bg-primary/10" : "border-border/60 bg-surface/50 hover:border-primary/50 hover:bg-surface"}`}
          >
            <FilePlus2 className={`h-10 w-10 ${aDragging ? "text-primary" : "text-muted-foreground"}`} />
            {aFile ? (
              <div>
                <p className="font-semibold text-foreground">{aFile.name}</p>
                <p className="text-xs text-muted-foreground">{(aFile.size / 1024 / 1024).toFixed(2)} MB · PDF</p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-foreground">Drop your PDF report here</p>
                <p className="text-xs text-muted-foreground">or click to browse — PDF only</p>
              </div>
            )}
            <input ref={fileRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleFileSelect} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Report Title" id="sub-title">
              <input id="sub-title" className={inputCls} placeholder="e.g. final_report.pdf"
                value={aTitle} onChange={e => setATitle(e.target.value)} required />
            </Field>
            <Field label="Team" id="sub-team">
              <select id="sub-team" className={inputCls}
                value={aTeam} onChange={e => setATeam(e.target.value)}
                disabled={!isAdmin && !!myTeam}>
                {teamsForDropdown.length === 0
                  ? <option value="">No team available</option>
                  : teamsForDropdown.map(t => <option key={t.id ?? t.name} value={t.name}>{t.name}</option>)
                }
              </select>
            </Field>
          </div>

          {/* Show derived filière */}
          {aFiliere && (
            <div className="mb-3 rounded-lg border border-border/60 bg-surface px-3 py-2 text-xs text-muted-foreground">
              Filière: <span className="font-semibold text-dashboard-foreground">{aFiliere}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Report Type" id="sub-type">
              <select id="sub-type" className={inputCls} value={aType} onChange={e => setAType(e.target.value)}>
                {reportTypes.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Number of Pages" id="sub-pages">
              <input id="sub-pages" type="number" min="1" className={inputCls}
                placeholder="e.g. 80" value={aPages} onChange={e => setAPages(e.target.value)} />
            </Field>
          </div>

          <Field label="Abstract / Summary" id="sub-abstract">
            <div className="relative">
              <AlignLeft className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <textarea id="sub-abstract" className={`${inputCls} pl-9`} rows={3}
                placeholder="Brief description of the project and its contributions…"
                value={aAbstract} onChange={e => setAAbstract(e.target.value)} />
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Keywords" id="sub-keywords">
              <div className="relative">
                <Tag className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="sub-keywords" className={`${inputCls} pl-9`}
                  placeholder="e.g. AI, NLP, Platform" value={aKeywords} onChange={e => setAKeywords(e.target.value)} />
              </div>
            </Field>
            <Field label="GitHub Repository URL" id="sub-repo">
              <div className="relative">
                <GitBranch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="sub-repo" className={`${inputCls} pl-9`}
                  placeholder="github.com/user/repo" value={aRepo} onChange={e => setARepo(e.target.value)} />
              </div>
            </Field>
          </div>

          <SubmitBtn label="Submit Report" />
        </form>
      </Modal>

      {/* ── View Detail Modal ── */}
      <Modal open={!!detailSub} onClose={() => setDetailSub(null)} title="Report Details" size="md">
        {detailSub && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-destructive/10 p-4">
              <FileText className="h-8 w-8 shrink-0 text-destructive" />
              <div>
                <p className="font-bold text-dashboard-foreground">{detailSub.title}</p>
                <p className="text-xs text-muted-foreground">
                  {detailSub.reportType} · {detailSub.size}{detailSub.pageCount ? ` · ${detailSub.pageCount} pages` : ""}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[["Team", detailSub.team], ["Topic", detailSub.topic], ["Submitted", detailSub.date], ["Status", detailSub.status]].map(([l, v]) => (
                <div key={l} className="rounded-xl border border-border/60 bg-surface p-3">
                  <p className="text-xs text-muted-foreground">{l}</p>
                  <p className="mt-0.5 text-sm font-semibold text-dashboard-foreground">{v}</p>
                </div>
              ))}
            </div>
            {detailSub.abstract && (
              <div className="rounded-xl border border-border/60 bg-surface p-4">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <BookOpen className="h-3.5 w-3.5" /> Abstract
                </p>
                <p className="text-sm leading-relaxed text-dashboard-foreground">{detailSub.abstract}</p>
              </div>
            )}
            {detailSub.keywords && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Keywords</p>
                <div className="flex flex-wrap gap-1.5">
                  {detailSub.keywords.split(",").map(k => (
                    <span key={k} className="rounded-full bg-chart-3/15 px-3 py-1 text-xs font-medium text-chart-3">{k.trim()}</span>
                  ))}
                </div>
              </div>
            )}
            {detailSub.hasRepo && (
              <a href={`https://${detailSub.repoUrl}`} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-xl border border-border/60 bg-surface px-4 py-3 text-sm text-muted-foreground transition hover:text-foreground">
                <GitBranch className="h-4 w-4" />{detailSub.repoUrl}<ExternalLink className="ml-auto h-3.5 w-3.5" />
              </a>
            )}

            {/* ── File actions ── */}
            <div className="rounded-xl border border-border/60 bg-surface p-4">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <FileText className="h-3.5 w-3.5" /> Rapport / Document uploadé
              </p>
              {detailSub.fileUrl ? (
                <div className="flex flex-wrap gap-3">
                  {/* Open in browser */}
                  <button
                    type="button"
                    onClick={() => handleViewFile(detailSub)}
                    className="inline-flex items-center gap-2 rounded-lg border border-chart-3/40 bg-chart-3/10 px-4 py-2 text-sm font-medium text-chart-3 transition hover:bg-chart-3/20"
                  >
                    <Eye className="h-4 w-4" /> Voir le rapport
                  </button>
                  {/* Download */}
                  <button
                    type="button"
                    onClick={() => handleDownloadFile(detailSub)}
                    className="inline-flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 px-4 py-2 text-sm font-medium text-success transition hover:bg-success/20"
                  >
                    <Download className="h-4 w-4" /> Télécharger
                  </button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">
                  Aucun fichier disponible — le rapport n'a pas encore été lié à une URL de stockage.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ── Review Modal ── */}
      <Modal open={!!reviewSub} onClose={() => setReviewSub(null)} title={`Review: ${reviewSub?.title ?? ""}`}>
        <form onSubmit={handleReview}>
          <div className="mb-4 rounded-xl border border-border/60 bg-surface p-3 text-sm text-muted-foreground">
            <p><span className="font-semibold text-foreground">Team:</span> {reviewSub?.team}</p>
            <p><span className="font-semibold text-foreground">Topic:</span> {reviewSub?.topic}</p>
          </div>
          <Field label="New Status" id="review-status">
            <select id="review-status" className={inputCls} value={rStatus}
              onChange={e => setRStatus(e.target.value as SubStatus)}>
              <option value="Waiting">Waiting</option>
              <option value="Accepted">Accepted</option>
              <option value="Needs Revision">Needs Revision</option>
            </select>
          </Field>
          <Field label="Feedback" id="review-feedback">
            <textarea id="review-feedback" className={inputCls} rows={3}
              placeholder="Leave feedback for the team…"
              value={rFeedback} onChange={e => setRFeedback(e.target.value)} />
          </Field>
          <SubmitBtn label="Save Review" />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Submission"
        message={deleteTarget ? `Are you sure you want to delete the submission "${deleteTarget.title}" by team "${deleteTarget.team}"? This cannot be undone.` : ""}
        confirmLabel="Delete"
        confirmStyle="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
