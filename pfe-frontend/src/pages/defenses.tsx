import { useState, useEffect } from "react";
import { fetchFromApi, asApiList } from "@/api";
import { canManageScoped, isAdminRole, isTeacherRole, hasChefFiliere, hasChefDepartement } from "@/lib/roles";
import { filterItemsByScopeTeams, getViewerScopeTeams } from "@/lib/announcementVisibility";
import { Calendar, CheckCircle2, Clock, MapPin, Shield, Users, Trash2, Pencil, Undo2 } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { markNavSectionSeen, notifyNavBadgesUpdated } from "@/lib/navBadges";

type DefStatus = "Scheduled" | "Not Scheduled" | "Done";
const statusConfig: Record<DefStatus, { bg: string; text: string }> = {
  "Scheduled":     { bg: "bg-chart-3/15", text: "text-chart-3" },
  "Not Scheduled": { bg: "bg-muted",      text: "text-muted-foreground" },
  "Done":          { bg: "bg-success/15", text: "text-success" },
};

type Defense = { id?: number; team: string; topic: string; room: string; date: string; time: string; jury: string[]; status: DefStatus; grade: number | null; filiere: string; };
const rooms    = ["Salle A01","Salle A02","Salle A03","Salle B12","Salle C01","Salle D05"];
const normStr = (s: string) => (s || "").normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export default function DefensesPage() {
  const { profile } = useUser();
  const isAdmin = isAdminRole(profile?.role);
  const isTeacher = isTeacherRole(profile?.role);
  const isChefFiliere = hasChefFiliere(profile?.responsibilities);
  const isChefDept = hasChefDepartement(profile?.responsibilities);
  const isChef = isChefFiliere || isChefDept;
  const canManageDefenses = canManageScoped(profile?.role, profile?.responsibilities);

  const profileFilieres = isAdmin ? [] : [...new Set([
    ...(profile?.filieres || []),
    ...(profile?.filiere ? [profile.filiere] : []),
  ])].filter(Boolean);
  const defaultFiliere = !isAdmin && profileFilieres.length === 1 ? profileFilieres[0] : "All";

  const [defenses, setDefenses] = useState<Defense[]>([]);
  const [filterFiliere, setFilterFiliere] = useState(defaultFiliere);
  const [filterTeam, setFilterTeam] = useState("All");
  const [schedOpen, setSchedOpen] = useState(false);
  const [preTeam, setPreTeam]   = useState("");
  const [modalFiliere, setModalFiliere] = useState("All");
  const [completingId, setCompletingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Defense | null>(null);
  const [filieres, setFilieres] = useState<string[]>([]);
  const [allTeams, setAllTeams] = useState<string[]>([]);
  const [teamsList, setTeamsList] = useState<any[]>([]);
  const [teacherOwnTeams, setTeacherOwnTeams] = useState<any[]>([]);

  // Form fields
  const [sTeam, setSTeam]       = useState("");
  const [sRoom, setSRoom]       = useState(rooms[0]);
  const [sDate, setSDate]       = useState("");
  const [sTime, setSTime]       = useState("");
  const [sJury, setSJury]       = useState("");

  useEffect(() => {
    fetchFromApi("/defenses/")
      .then((d) => setDefenses(asApiList<Defense>(d)))
      .catch(() => toast.error("Failed to fetch defenses"));
    fetchFromApi("/filieres/").then((d: any[]) => {
      setFilieres(Array.isArray(d) ? d.map((f: any) => f.name).filter(Boolean) : []);
    }).catch(() => {});
    fetchFromApi("/teams/").then((d) => {
      const arr = asApiList<any>(d);
      setTeamsList(arr);
      const names = arr.map((t: any) => t.name).filter(Boolean);
      setAllTeams(names);
      if (names.length > 0) setSTeam(names[0]);
    }).catch(() => {});

    if (isTeacher) {
      fetchFromApi("/auth/encadrant-students/")
        .then((data: any) => {
          const list = data.teams ?? data;
          setTeacherOwnTeams(Array.isArray(list) ? list : []);
        })
        .catch(() => {});
    }
  }, [isTeacher]);

  const myTeam = teamsList.find(
    t => Array.isArray(t.members) && t.members.includes(profile?.name || "")
  );

  const scopeTeams = getViewerScopeTeams(teamsList, teacherOwnTeams, {
    isAdmin,
    isChefFiliere,
    isChefDept,
    isTeacher,
  });
  const teacherFilieres = [...new Set(scopeTeams.map((t: any) => t.filiere).filter(Boolean))];
  const teacherHasMultiFilieres = teacherFilieres.length > 1;

  const teamsForFilter =
    isAdmin
      ? (filterFiliere === "All" ? teamsList : teamsList.filter(t => normStr(t.filiere) === normStr(filterFiliere)))
      : isTeacher
        ? (filterFiliere === "All" ? scopeTeams : scopeTeams.filter((t: any) => normStr(t.filiere) === normStr(filterFiliere)))
        : [];

  function openSchedule(team = "") {
    setPreTeam(team);
    setSTeam(team || allTeams[0]);
    if (team) {
      const teamObj = teamsList.find(t => t.name === team);
      if (teamObj && teamObj.filiere) {
        setModalFiliere(teamObj.filiere);
      } else {
        setModalFiliere("All");
      }
    } else {
      setModalFiliere("All");
    }
    setSRoom(rooms[0]); setSDate(""); setSTime(""); setSJury("");
    setSchedOpen(true);
  }

  async function handleSchedule(e: React.FormEvent) {
    e.preventDefault();
    const juryList = sJury.split(",").map((j) => j.trim()).filter(Boolean);
    const dateLabel = sDate ? new Date(sDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "TBD";
    
    const existing = defenses.find(d => d.team === sTeam);
    const teamObj = teamsList.find(t => t.name === sTeam);

    if (existing && existing.id) {
      try {
        const updated = await fetchFromApi(`/defenses/${existing.id}/`, {
          method: "PUT",
          body: JSON.stringify({ ...existing, room: sRoom, date: dateLabel, time: sTime, jury: juryList, status: "Scheduled" })
        });
        setDefenses((prev) => prev.map((d) => d.id === updated.id ? updated : d));
        toast.success(`Defense for "${sTeam}" scheduled`);
        setSchedOpen(false);
      } catch(err) { toast.error("Failed to schedule defense"); }
    } else {
      try {
        const created = await fetchFromApi("/defenses/", {
          method: "POST",
          body: JSON.stringify({
            team: sTeam,
            topic: teamObj?.topic || "PFE Project",
            room: sRoom,
            date: dateLabel,
            time: sTime,
            jury: juryList,
            status: "Scheduled",
            filiere: teamObj?.filiere || "",
            grade: null
          })
        });
        setDefenses((prev) => [...prev, created]);
        toast.success(`Defense for "${sTeam}" scheduled`);
        setSchedOpen(false);
      } catch(err) { toast.error("Failed to schedule defense"); }
    }
  }

  async function updateDefenseStatus(d: Defense, status: DefStatus) {
    if (!d.id || completingId === d.id) return;
    setCompletingId(d.id);
    try {
      const updated = await fetchFromApi(`/defenses/${d.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...d, status, grade: null }),
      });
      setDefenses((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      if (status === "Done") {
        toast.success(`Defense for "${d.team}" marked as done`);
      } else {
        toast.success(`Defense for "${d.team}" marked as scheduled again`);
      }
    } catch {
      toast.error(status === "Done" ? "Failed to mark defense as done" : "Failed to undo");
    } finally {
      setCompletingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget?.id) return;
    try {
      await fetchFromApi(`/defenses/${deleteTarget.id}/`, { method: "DELETE" });
      setDefenses(defenses.filter(d => d.team !== deleteTarget.team));
      toast.success("Defense deleted");
      setDeleteTarget(null);
    } catch { toast.error("Failed to delete defense"); }
  }

  // ── Visible Defenses (role-aware) ──
  const visibleDefenses = (() => {
    let result: Defense[] = [];

    // Student: only their own team's defense
    if (!isAdmin && !isTeacher) {
      result = myTeam ? defenses.filter(d => normStr(d.team) === normStr(myTeam.name)) : [];
    }
    // Teacher: ONLY defenses belonging to supervised teams — never all
    else if (isTeacher && !isAdmin) {
      result = filterItemsByScopeTeams(defenses, scopeTeams, filterFiliere, filterTeam);
    }
    // Admin: all defenses with filière + team cascade
    else {
      result = defenses;
      if (filterFiliere !== "All") result = result.filter(d => normStr(d.filiere) === normStr(filterFiliere));
      if (filterTeam !== "All") result = result.filter(d => normStr(d.team) === normStr(filterTeam));
    }

    return result;
  })();

  const statItems = [
    { label: "Total",         value: visibleDefenses.length },
    { label: "Scheduled",     value: visibleDefenses.filter((d) => d.status === "Scheduled").length },
    { label: "Not Scheduled", value: visibleDefenses.filter((d) => d.status === "Not Scheduled").length },
    { label: "Done",          value: visibleDefenses.filter((d) => d.status === "Done").length },
  ];

  useEffect(() => {
    if (!profile) return;
    let seen: Defense[] = [];
    if (!isAdmin && !isTeacher) {
      seen = myTeam ? defenses.filter((d) => normStr(d.team) === normStr(myTeam.name)) : [];
    } else if (isTeacher && !isAdmin) {
      seen = filterItemsByScopeTeams(defenses, scopeTeams, "All", "All");
    } else {
      seen = defenses;
    }
    markNavSectionSeen(profile, "defenses", seen);
    notifyNavBadgesUpdated();
  }, [profile, defenses, isAdmin, isTeacher, myTeam, teacherOwnTeams, teamsList]);

  return (
    <DashboardLayout activePage="defenses">
      <PageTitle 
        title="Defenses" 
        subtitle="Schedule jury, rooms and grading for PFE defenses" 
        actionLabel={canManageDefenses ? "Schedule Defense" : undefined}
        onAction={canManageDefenses ? () => openSchedule() : undefined}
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
                onChange={(e) => {
                  setFilterFiliere(e.target.value);
                  setFilterTeam("All");
                }}
              >
                <option value="All">Toutes les filières</option>
                {(isAdmin ? filieres : teacherFilieres).map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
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
              onChange={(e) => setFilterTeam(e.target.value)}
            >
              <option value="All">Toutes les équipes</option>
              {teamsForFilter.map((t: any) => (
                <option key={t.id ?? t.name} value={t.name}>{t.name}</option>
              ))}
            </select>
          </div>

        </div>
      )}

      {/* Stats */}
      <section className="mb-7 grid gap-3 grid-cols-2 lg:grid-cols-4" aria-label="Defense stats">
        {statItems.map((s) => (
          <article key={s.label} className="flex items-center gap-3 rounded-xl border border-border/60 bg-dashboard-card p-4 shadow-sm">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-chart-3/15">
              <Shield className="h-4 w-4 text-chart-3" />
            </div>
            <div>
              <p className="text-xl font-bold leading-none">{s.value}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{s.label}</p>
            </div>
          </article>
        ))}
      </section>

      {/* Defense cards */}
      <section className="space-y-3" aria-label="Defense sessions">
        {visibleDefenses.map((d) => {
          const cfg = statusConfig[d.status] ?? statusConfig["Not Scheduled"];
          return (
            <article key={d.id ?? d.team} className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm transition hover:shadow-elegant">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface">
                    <Shield className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-body text-base font-bold text-dashboard-foreground">{d.team}</h2>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>{d.status}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">{d.topic}</p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {d.room !== "—" && <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{d.room}</span>}
                      {d.date !== "—" && <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Calendar className="h-3.5 w-3.5" />{d.date} at {d.time}</span>}
                      {d.jury.length > 0 && <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" />{d.jury.join(", ")}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {d.status === "Done" ? (
                    isAdmin || canManageDefenses ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-success/15 px-3 py-1.5 text-xs font-semibold text-success">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Done
                        </span>
                        <button
                          type="button"
                          disabled={completingId === d.id}
                          onClick={() => updateDefenseStatus(d, "Scheduled")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground hover:bg-surface/80 disabled:opacity-50"
                          title="Mark as scheduled again"
                        >
                          <Undo2 className="h-3.5 w-3.5" /> {completingId === d.id ? "Saving…" : "Undo"}
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-success/15 px-3 py-1.5 text-xs font-semibold text-success">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Done
                      </span>
                    )
                  ) : d.status === "Not Scheduled" && canManageDefenses ? (
                    <button type="button" onClick={() => openSchedule(d.team)}
                      className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm text-muted-foreground transition hover:text-foreground">
                      <Clock className="h-4 w-4" /> Schedule
                    </button>
                  ) : canManageDefenses ? (
                    <button
                      type="button"
                      disabled={completingId === d.id}
                      onClick={() => updateDefenseStatus(d, "Done")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-success px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-success/90 transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> {completingId === d.id ? "Saving…" : "Done"}
                    </button>
                  ) : null}
                  {canManageDefenses && (
                    <div className="flex items-center gap-1 border-l border-border/60 pl-2 ml-1">
                      <button type="button" onClick={() => openSchedule(d.team)} className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-surface hover:text-chart-3 transition" title="Edit">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(d)} className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition" title="Delete defense">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Schedule Modal */}
      <Modal open={schedOpen} onClose={() => setSchedOpen(false)} title="Schedule Defense">
        <form onSubmit={handleSchedule}>
          <Field label="Filière" id="def-modal-filiere">
            <select id="def-modal-filiere" className={inputCls} value={modalFiliere} onChange={(e) => {
              const selectedF = e.target.value;
              setModalFiliere(selectedF);
              const filtered = selectedF === "All" 
                ? teamsList 
                : teamsList.filter(t => normStr(t.filiere) === normStr(selectedF));
              if (filtered.length > 0) {
                setSTeam(filtered[0].name);
              } else {
                setSTeam("");
              }
            }}>
              <option value="All">All Filières</option>
              {filieres.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </Field>
          <Field label="Team" id="def-team">
            <select id="def-team" className={inputCls} value={sTeam} onChange={(e) => setSTeam(e.target.value)}>
              {(modalFiliere === "All" 
                ? teamsList 
                : teamsList.filter(t => normStr(t.filiere) === normStr(modalFiliere))
              ).map((t) => <option key={t.id ?? t.name} value={t.name}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Room" id="def-room">
            <select id="def-room" className={inputCls} value={sRoom} onChange={(e) => setSRoom(e.target.value)}>
              {rooms.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Date" id="def-date">
            <input id="def-date" type="date" className={inputCls} value={sDate} onChange={(e) => setSDate(e.target.value)} required />
          </Field>
          <Field label="Time" id="def-time">
            <input id="def-time" type="time" className={inputCls} value={sTime} onChange={(e) => setSTime(e.target.value)} required />
          </Field>
          <Field label="Jury Members (comma-separated)" id="def-jury">
            <input id="def-jury" className={inputCls} placeholder="e.g. Prof. Alami, Prof. Benali" value={sJury} onChange={(e) => setSJury(e.target.value)} required />
          </Field>
          <SubmitBtn label="Confirm Schedule" />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Defense"
        message={deleteTarget ? `Are you sure you want to delete the defense for team "${deleteTarget.team}"? This cannot be undone.` : ""}
        confirmLabel="Delete"
        confirmStyle="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
