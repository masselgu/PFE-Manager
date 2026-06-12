import { useState, useEffect } from "react";
import { fetchFromApi, asApiList } from "@/api";
import { Clock, Megaphone, Pin, Users, Pencil, Trash2, TimerOff } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { canManageAnnouncement,
  announcementMatchesFiliereFilter,
  announcementMatchesTeamFilter,
  canSeeAnnouncement,
  getViewerScopeTeams,
  normalizeAudience,
  sortAnnouncementsNewestFirst,
} from "@/lib/announcementVisibility";
import { canManageScoped, isAdminRole, isTeacherRole, isStudentRole, hasChefFiliere, hasChefDepartement } from "@/lib/roles";
import { markNavSectionSeen, notifyNavBadgesUpdated } from "@/lib/navBadges";

type Audience = "All Users" | "Students" | "Teachers" | "Admins" | string;

/**
 * Smart time formatter:
 * - If the stored value is a valid ISO/Date string:
 *   < 1 min  → "Just now"
 *   < 1 hour → "X minutes ago"
 *   < 24 h   → "X hours ago"
 *   older    → "DD Mon YYYY, HH:MM"
 * - Otherwise (legacy strings like "2 hours ago") → show as-is
 */
function formatTime(raw: string): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw; // legacy string — show as-is
  const diffMs = Date.now() - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  if (diffSec < 60) return "Just now";
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? "" : "s"} ago`;
  if (diffHour < 24) return `${diffHour} hour${diffHour === 1 ? "" : "s"} ago`;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

const normStr = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// Duration presets → number of hours (0 = never)
const EXPIRY_PRESETS = [
  { label: "Never (no expiry)", hours: 0 },
  { label: "1 hour",            hours: 1 },
  { label: "6 hours",           hours: 6 },
  { label: "12 hours",          hours: 12 },
  { label: "24 hours",          hours: 24 },
  { label: "3 days",            hours: 72 },
  { label: "1 week",            hours: 168 },
  { label: "2 weeks",           hours: 336 },
  { label: "1 month",           hours: 720 },
  { label: "Custom date & time…", hours: -1 },
];

function hoursToExpiresAt(hours: number): string | null {
  if (!hours) return null;
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

/** Human-readable countdown: "Expires in 2 days", "Expires today", "Expired" */
function formatExpiry(expiresAt: string | null | undefined): { label: string; urgent: boolean } | null {
  if (!expiresAt) return null;
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return { label: "Expired", urgent: true };
  const mins  = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days  = Math.floor(diff / 86_400_000);
  if (mins  < 60)  return { label: `Expires in ${mins}m`,        urgent: true };
  if (hours < 24)  return { label: `Expires in ${hours}h`,       urgent: true };
  if (days  === 1) return { label: "Expires tomorrow",           urgent: true };
  return { label: `Expires in ${days} days`, urgent: days <= 3 };
}

function emptyForm(isAdmin = false) {
  return { title: "", body: "", audience: (isAdmin ? "All Users" : "My Teams") as Audience, pinned: false, expiryHours: 0, customExpiry: "" };
}

export default function AnnouncementsPage() {
  const { profile } = useUser();
  const isAdmin = isAdminRole(profile?.role);
  const isTeacher = isTeacherRole(profile?.role);
  const isChefFiliere = hasChefFiliere(profile?.responsibilities);
  const isChefDept = hasChefDepartement(profile?.responsibilities);
  const isChef = isChefFiliere || isChefDept;
  const canManageAnns = isAdmin || isTeacher;
  const canManageScopedAnns = canManageScoped(profile?.role, profile?.responsibilities);

  // Auto-select teacher's filière if they only belong to one
  const profileFilieres = isAdmin ? [] : [...new Set([
    ...(profile?.filieres || []),
    ...(profile?.filiere ? [profile.filiere] : []),
  ])].filter(Boolean);
  const defaultFiliere = !isAdmin && profileFilieres.length === 1 ? profileFilieres[0] : "All";

  const [anns, setAnns] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editA, setEditA] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [form, setForm] = useState(emptyForm());

  const [teamsList, setTeamsList] = useState<any[]>([]);
  const [teacherOwnTeams, setTeacherOwnTeams] = useState<any[]>([]);
  const [filieres, setFilieres] = useState<string[]>([]);
  const [filterFiliere, setFilterFiliere] = useState(defaultFiliere);
  const [filterTeam, setFilterTeam] = useState("All");

  useEffect(() => {
    fetchFromApi("/announcements/")
      .then((data) => {
        const now = Date.now();
        const list = asApiList<any>(data)
          .filter(a => !a.expires_at || new Date(a.expires_at).getTime() > now);
        setAnns(list.map((a) => ({ ...a, audience: normalizeAudience(a.audience ?? a.audience_display ?? "") })));
      })
      .catch(() => toast.error("Failed to fetch announcements"));

    fetchFromApi("/teams/").then((d) => {
      setTeamsList(asApiList(d));
    }).catch(() => {});

    fetchFromApi("/filieres/")
      .then((d) => {
        setFilieres(asApiList<{ name: string }>(d).map((f) => f.name).filter(Boolean));
      })
      .catch(() => {});

    if (isTeacher) {
      fetchFromApi("/auth/encadrant-students/")
        .then((data: any) => {
          const list = data?.teams ?? data;
          setTeacherOwnTeams(Array.isArray(list) ? list : []);
        })
        .catch(() => {});
    }
  }, [isTeacher]);

  const myTeam = teamsList.find(
    t => Array.isArray(t.members) && t.members.includes(profile?.name || "")
  );

  const teacherFilieres = [...new Set(
    getViewerScopeTeams(teamsList, teacherOwnTeams, {
      isAdmin,
      isChefFiliere,
      isChefDept,
      isTeacher,
    }).map((t: any) => t.filiere).filter(Boolean)
  )];
  const teacherHasMultiFilieres = teacherFilieres.length > 1;
  const scopeTeams = getViewerScopeTeams(teamsList, teacherOwnTeams, {
    isAdmin,
    isChefFiliere,
    isChefDept,
    isTeacher,
  });
  const teamsForFilter =
    isAdmin
      ? (filterFiliere === "All" ? teamsList : teamsList.filter((t) => normStr(t.filiere) === normStr(filterFiliere)))
      : isTeacher
        ? (filterFiliere === "All"
          ? scopeTeams
          : scopeTeams.filter((t: any) => normStr(t.filiere) === normStr(filterFiliere)))
        : [];
  const teamsForAnnMatching = isAdmin ? teamsList : scopeTeams;

  function openAdd() { setForm(emptyForm(isAdmin)); setOpen(true); }
  function openEdit(a: any) {
    const existingCustom = a.expires_at
      ? new Date(a.expires_at).toISOString().slice(0, 16)
      : "";
    setForm({ title: a.title, body: a.body, audience: a.audience, pinned: a.pinned, expiryHours: a.expires_at ? -1 : 0, customExpiry: existingCustom });
    setEditA(a);
  }

  // Remove expired announcements from local state every minute
  useEffect(() => {
    const id = setInterval(() => {
      setAnns(prev => prev.filter(a => !a.expires_at || new Date(a.expires_at).getTime() > Date.now()));
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  function resolveExpiresAt(): string | null {
    if (form.expiryHours === -1) return form.customExpiry ? new Date(form.customExpiry).toISOString() : null;
    return hoursToExpiresAt(form.expiryHours);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    try {
      const { expiryHours, customExpiry, ...rest } = form;
      const newAnn = await fetchFromApi("/announcements/", {
        method: "POST",
        body: JSON.stringify({
          ...rest,
          author: profile?.name || "Admin",
          time: new Date().toISOString(),
          expires_at: resolveExpiresAt(),
        }),
      });
      newAnn.audience = normalizeAudience(newAnn.audience ?? newAnn.audience_display ?? "");
      setAnns(p => [newAnn, ...p]);
      const expiryLabel = expiryHours === -1
        ? (customExpiry ? ` · expires ${new Date(customExpiry).toLocaleString()}` : "")
        : (expiryHours ? ` · expires in ${EXPIRY_PRESETS.find(p => p.hours === expiryHours)?.label}` : "");
      toast.success(`"${form.title}" published${expiryLabel}`);
      setOpen(false);
    } catch (err) { toast.error("Failed to publish announcement"); }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editA) return;
    try {
      const { expiryHours, customExpiry, ...rest } = form;
      const payload: any = { ...editA, ...rest };
      if (expiryHours !== 0) payload.expires_at = resolveExpiresAt();
      else payload.expires_at = null;
      const updated = await fetchFromApi(`/announcements/${editA.id}/`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      updated.audience = normalizeAudience(updated.audience ?? updated.audience_display ?? "");
      setAnns(p => p.map(a => a.id === editA.id ? updated : a));
      toast.success("Announcement updated");
      setEditA(null);
    } catch (err) { toast.error("Failed to update announcement"); }
  }

  async function handleConfirmedDelete() {
    if (!deleteTarget) return;
    try {
      await fetchFromApi(`/announcements/${deleteTarget.id}/`, { method: "DELETE" });
      setAnns(p => p.filter(a => a.id !== deleteTarget.id));
      toast.success(`"${deleteTarget.title}" deleted`);
      setDeleteTarget(null);
    } catch (err) { toast.error("Failed to delete announcement"); }
  }

  async function togglePin(id: number) {
    const target = anns.find(a => a.id === id);
    if (!target) return;
    try {
      const updated = await fetchFromApi(`/announcements/${id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...target, pinned: !target.pinned })
      });
      updated.audience = normalizeAudience(updated.audience ?? updated.audience_display ?? "");
      setAnns(p => p.map(a => a.id === id ? updated : a));
    } catch (err) { toast.error("Failed to pin/unpin"); }
  }

  const audienceOptions = isAdmin
    ? ["All Users", "Students", "Teachers", "Admins"]
    : ["My Teams", ...teacherOwnTeams.map(t => t.name)];

  const FormFields = (<>
    <Field label="Title" id="ann-title"><input id="ann-title" className={inputCls} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required /></Field>
    <Field label="Message" id="ann-body"><textarea id="ann-body" className={inputCls} rows={4} value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} required /></Field>
    <Field label="Audience" id="ann-aud">
      <select id="ann-aud" className={inputCls} value={form.audience} onChange={e => setForm(f => ({ ...f, audience: e.target.value }))}>
        {audienceOptions.map(a => <option key={a}>{a}</option>)}
      </select>
    </Field>
    <Field label="Expiry (auto-remove after)" id="ann-expiry">
      <div className="relative mb-2">
        <Clock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <select
          id="ann-expiry"
          className={`${inputCls} pl-9`}
          value={form.expiryHours}
          onChange={e => setForm(f => ({ ...f, expiryHours: Number(e.target.value), customExpiry: "" }))}
        >
          {EXPIRY_PRESETS.map(p => (
            <option key={p.hours} value={p.hours}>{p.label}</option>
          ))}
        </select>
      </div>
      {form.expiryHours === -1 && (
        <input
          type="datetime-local"
          className={inputCls}
          value={form.customExpiry}
          min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)}
          onChange={e => setForm(f => ({ ...f, customExpiry: e.target.value }))}
          required
        />
      )}
    </Field>
    <label className="mb-5 flex cursor-pointer items-center gap-3 rounded-lg border border-border/60 bg-surface px-4 py-3 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.pinned} onChange={e => setForm(f => ({ ...f, pinned: e.target.checked }))} id="ann-pin" />
      <span className="text-muted-foreground">Pin this announcement</span>
    </label>
  </>);

  const isStudent = isStudentRole(profile?.role);
  const visibilityCtx = {
    isAdmin,
    isStudent,
    isEncadrant: isTeacher,
    isChefFiliere,
    isChefDept,
    userName: profile?.name || "",
    myTeam: myTeam ?? null,
    supervisedTeams: teacherOwnTeams,
    scopeTeams,
    allTeams: teamsList,
  };

  const visibleAnns = sortAnnouncementsNewestFirst(
    anns
      .filter((a) => canSeeAnnouncement(a, visibilityCtx))
      .filter((a) => {
        if (!isAdmin && !isTeacher) return true;
        return (
          announcementMatchesFiliereFilter(a, filterFiliere, teamsForAnnMatching) &&
          announcementMatchesTeamFilter(a, filterTeam, teamsForAnnMatching)
        );
      })
  );

  const pinned = visibleAnns.filter(a => a.pinned);
  const rest = visibleAnns.filter(a => !a.pinned);

  useEffect(() => {
    if (!profile) return;
    const seen = sortAnnouncementsNewestFirst(
      anns.filter((a) => canSeeAnnouncement(a, visibilityCtx))
    );
    markNavSectionSeen(profile, "announcements", seen);
    notifyNavBadgesUpdated();
  }, [profile, anns, isAdmin, isStudent, isTeacher, myTeam, teacherOwnTeams, teamsList]);

  function AnnCard({ a, isPinned }: { a: any; isPinned: boolean }) {
    const canModify = canManageAnnouncement(a, visibilityCtx) || (isTeacher && a.author === profile?.name);
    const expiry = formatExpiry(a.expires_at);

    return (
      <article className={`rounded-xl border p-5 shadow-sm ${isPinned ? "border-chart-3/30 bg-chart-3/5" : "border-border/60 bg-dashboard-card"}`}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {isPinned && <Pin className="h-3.5 w-3.5 text-chart-3" />}
          <h3 className="font-body text-sm font-bold text-dashboard-foreground">{a.title}</h3>
          {expiry && (
            <span className={`ml-auto flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              expiry.urgent
                ? "bg-destructive/15 text-destructive"
                : "bg-warning/15 text-warning"
            }`}>
              <TimerOff className="h-3 w-3" />
              {expiry.label}
            </span>
          )}
        </div>
        <p className="mb-3 text-sm text-muted-foreground">{a.body}</p>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Users className="h-3 w-3" />{a.author}</span>
            <span>·</span><span>{formatTime(a.time)}</span>
          </div>
          {canModify && (
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => togglePin(a.id)} title={a.pinned ? "Unpin" : "Pin"} className={`flex h-7 w-7 items-center justify-center rounded-lg border border-border/50 transition ${a.pinned ? "text-chart-3 hover:bg-chart-3/15" : "text-muted-foreground hover:bg-surface"}`}><Pin className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => openEdit(a)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/50 text-muted-foreground transition hover:bg-chart-3/15 hover:text-chart-3"><Pencil className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => setDeleteTarget(a)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/50 text-muted-foreground transition hover:bg-destructive/15 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <DashboardLayout activePage="announcements">
      <PageTitle 
        title="Announcements" 
        subtitle="Send and manage role-based academic announcements" 
        actionLabel={canManageAnns ? "New Announcement" : undefined} 
        onAction={canManageAnns ? openAdd : undefined} 
      />

      {(isAdmin || isTeacher) && (
        <div className="mb-6 flex flex-wrap items-center gap-4">
          {(isAdmin || isChef || teacherHasMultiFilieres) && (
            <div className="flex items-center gap-2">
              <label htmlFor="ann-filiere-filter" className="text-sm font-semibold text-dashboard-foreground">
                Filière:
              </label>
              <select
                id="ann-filiere-filter"
                className="rounded-lg border border-border/60 bg-dashboard-card px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition hover:border-border focus:border-chart-3 focus:ring-1 focus:ring-chart-3/50"
                value={filterFiliere}
                onChange={(e) => {
                  setFilterFiliere(e.target.value);
                  setFilterTeam("All");
                }}
              >
                <option value="All">Toutes les filières</option>
                {(isAdmin ? filieres : teacherFilieres).map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-2">
            <label htmlFor="ann-team-filter" className="text-sm font-semibold text-dashboard-foreground">
              Équipe:
            </label>
            <select
              id="ann-team-filter"
              className="rounded-lg border border-border/60 bg-dashboard-card px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition hover:border-border focus:border-chart-3 focus:ring-1 focus:ring-chart-3/50"
              value={filterTeam}
              onChange={(e) => setFilterTeam(e.target.value)}
            >
              <option value="All">Toutes les équipes</option>
              {teamsForFilter.map((t: any) => (
                <option key={t.id ?? t.name} value={t.name}>{t.name}</option>
              ))}
            </select>
          </div>

          {(filterFiliere !== "All" || filterTeam !== "All") && (
            <p className="text-xs text-muted-foreground">
              {visibleAnns.length} announcement{visibleAnns.length !== 1 ? "s" : ""} shown
              {filterFiliere !== "All" ? ` · ${filterFiliere}` : ""}
              {filterTeam !== "All" ? ` · ${filterTeam}` : ""}
            </p>
          )}
        </div>
      )}

      {pinned.length > 0 && (
        <section className="mb-7">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Pin className="h-4 w-4" />Pinned</h2>
          <div className="space-y-3">{pinned.map(a => <AnnCard key={a.id} a={a} isPinned />)}</div>
        </section>
      )}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Megaphone className="h-4 w-4" />All Announcements</h2>
        <div className="space-y-3">
          {rest.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {(isAdmin || isTeacher) && (filterFiliere !== "All" || filterTeam !== "All")
                ? "No announcements for this filter"
                : "No announcements yet"}
            </p>
          )}
          {rest.map(a => <AnnCard key={a.id} a={a} isPinned={false} />)}
        </div>
      </section>
      <Modal open={open} onClose={() => setOpen(false)} title="New Announcement"><form onSubmit={handleAdd}>{FormFields}<SubmitBtn label="Publish" /></form></Modal>
      <Modal open={!!editA} onClose={() => setEditA(null)} title={`Edit: ${editA?.title ?? ""}`}><form onSubmit={handleEdit}>{FormFields}<SubmitBtn label="Save Changes" /></form></Modal>
      <ConfirmDialog open={!!deleteTarget} title="Delete Announcement" message={`Are you sure you want to delete "${deleteTarget?.title}"? This cannot be undone.`} onConfirm={handleConfirmedDelete} onCancel={() => setDeleteTarget(null)} />
    </DashboardLayout>
  );
}
