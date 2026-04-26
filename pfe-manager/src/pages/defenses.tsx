import { useState, useEffect } from "react";
import { fetchFromApi } from "@/api";
import { Calendar, CheckCircle2, Clock, MapPin, Shield, Star, Users, Trash2, Pencil } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";

type DefStatus = "Scheduled" | "Not Scheduled" | "Done";
const statusConfig: Record<DefStatus, { bg: string; text: string }> = {
  "Scheduled":     { bg: "bg-chart-3/15", text: "text-chart-3" },
  "Not Scheduled": { bg: "bg-muted",      text: "text-muted-foreground" },
  "Done":          { bg: "bg-success/15", text: "text-success" },
};

type Defense = { id?: number; team: string; topic: string; room: string; date: string; time: string; jury: string[]; status: DefStatus; grade: number | null; filiere: string; };
const allTeams = ["EmbedTech","DataMinds","wlad lkhayriya","MathFlow","NetCore","Team Alpha","MathFlow"];
const rooms    = ["Salle A01","Salle A02","Salle A03","Salle B12","Salle C01","Salle D05"];
const filieres=["Génie Informatique","Intelligence Artificielle","Réseaux & Systèmes","Mathématiques & Modélisation","Statistiques & Data","Systèmes Embarqués"];

export default function DefensesPage() {
  const { profile } = useUser();
  const isAdmin = profile?.role === "Admin" || profile?.role === "Administrator";
  const [defenses, setDefenses] = useState<Defense[]>([]);
  const [filterFiliere, setFilterFiliere] = useState("All");
  const [schedOpen, setSchedOpen] = useState(false);
  const [preTeam, setPreTeam]   = useState("");
  // Form fields
  const [sTeam, setSTeam]       = useState(allTeams[0]);
  const [sRoom, setSRoom]       = useState(rooms[0]);
  const [sDate, setSDate]       = useState("");
  const [sTime, setSTime]       = useState("");
  const [sJury, setSJury]       = useState("");

  useEffect(() => {
    fetchFromApi("/defenses/").then(setDefenses).catch(err => toast.error("Failed to fetch defenses"));
  }, []);

  function openSchedule(team = "") {
    setPreTeam(team);
    setSTeam(team || allTeams[0]);
    setSRoom(rooms[0]); setSDate(""); setSTime(""); setSJury("");
    setSchedOpen(true);
  }

  async function handleSchedule(e: React.FormEvent) {
    e.preventDefault();
    const juryList = sJury.split(",").map((j) => j.trim()).filter(Boolean);
    const dateLabel = sDate ? new Date(sDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "TBD";
    
    const existing = defenses.find(d => d.team === sTeam);
    if (!existing || !existing.id) {
      toast.error("Defense record not found in DB to update.");
      return;
    }
    try {
      const updated = await fetchFromApi(`/defenses/${existing.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...existing, room: sRoom, date: dateLabel, time: sTime, jury: juryList, status: "Scheduled" })
      });
      setDefenses((prev) => prev.map((d) => d.id === updated.id ? updated : d));
      toast.success(`Defense for "${sTeam}" scheduled`);
      setSchedOpen(false);
    } catch(err) { toast.error("Failed to schedule defense"); }
  }

  async function handleDelete(team: string) {
    const existing = defenses.find(d => d.team === team);
    if (existing && existing.id) {
      try {
        await fetchFromApi(`/defenses/${existing.id}/`, { method: "DELETE" });
        setDefenses(defenses.filter(d => d.team !== team));
        toast.success("Defense deleted");
      } catch(err) { toast.error("Failed to delete defense"); }
    }
  }

  const defensesByFiliere = filterFiliere === "All" ? defenses : defenses.filter(d => d.filiere === filterFiliere);

  const statItems = [
    { label: "Total",         value: defensesByFiliere.length },
    { label: "Scheduled",     value: defensesByFiliere.filter((d) => d.status === "Scheduled").length },
    { label: "Not Scheduled", value: defensesByFiliere.filter((d) => d.status === "Not Scheduled").length },
    { label: "Done",          value: defensesByFiliere.filter((d) => d.status === "Done").length },
  ];

  return (
    <DashboardLayout activePage="defenses">
      <PageTitle title="Defenses" subtitle="Schedule jury, rooms and grading for PFE defenses" actionLabel="Schedule Defense" onAction={() => openSchedule()} />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label htmlFor="filiere-filter" className="text-sm font-semibold text-dashboard-foreground">Filière:</label>
        <select 
          id="filiere-filter"
          className="rounded-lg border border-border/60 bg-dashboard-card px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition hover:border-border focus:border-chart-3 focus:ring-1 focus:ring-chart-3/50"
          value={filterFiliere}
          onChange={(e) => setFilterFiliere(e.target.value)}
        >
          <option value="All">All Filières</option>
          {filieres.map(f => <option key={f} value={f}>{f}</option>)}
        </select>
      </div>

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
        {defensesByFiliere.map((d) => {
          const cfg = statusConfig[d.status];
          return (
            <article key={d.team} className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm transition hover:shadow-elegant">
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
                  {d.grade !== null ? (
                    <div className="flex items-center gap-1.5 rounded-xl bg-success/15 px-4 py-2">
                      <Star className="h-4 w-4 text-success" />
                      <span className="text-lg font-bold text-success">{d.grade}</span>
                      <span className="text-xs text-success/70">/20</span>
                    </div>
                  ) : d.status === "Not Scheduled" ? (
                    <button type="button" onClick={() => openSchedule(d.team)}
                      className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm text-muted-foreground transition hover:text-foreground">
                      <Clock className="h-4 w-4" /> Schedule
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm text-chart-3">
                      <CheckCircle2 className="h-4 w-4" /> Confirmed
                    </span>
                  )}
                  {isAdmin && (
                    <div className="flex items-center gap-1 border-l border-border/60 pl-2 ml-1">
                      <button type="button" onClick={() => openSchedule(d.team)} className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-surface hover:text-chart-3 transition" title="Edit">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => handleDelete(d.team)} className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition" title="Delete">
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
          <Field label="Team" id="def-team">
            <select id="def-team" className={inputCls} value={sTeam} onChange={(e) => setSTeam(e.target.value)}>
              {allTeams.map((t) => <option key={t} value={t}>{t}</option>)}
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
    </DashboardLayout>
  );
}
