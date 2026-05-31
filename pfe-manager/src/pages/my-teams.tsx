import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fetchFromApi } from "@/api";
import { FileText, GraduationCap, Users, BookOpen, CheckCircle2, Clock, Pencil } from "lucide-react";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { UserProfileModal } from "@/components/pfe/UserProfileModal";
import { useUser } from "@/context/UserContext";
import { loadUserDirectory, resolveUserProfile, type DirectoryUser } from "@/lib/userDirectory";
import { canManageScoped } from "@/lib/roles";
import { toast } from "sonner";

type Team = {
  id: number;
  name: string;
  filiere: string;
  members: string[];
  topic: string | null;
  status: string;
  encadrant?: string;
};

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  Forming:   { bg: "bg-warning/15",    text: "text-warning" },
  Active:    { bg: "bg-chart-3/15",   text: "text-chart-3" },
  Submitted: { bg: "bg-chart-4/15",   text: "text-chart-4" },
  Defended:  { bg: "bg-success/15",   text: "text-success" },
};

export default function MyTeamsPage() {
  const { profile } = useUser();
  const navigate = useNavigate();
  const canManageTeams = canManageScoped(profile?.role, profile?.responsibilities);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [userDirectory, setUserDirectory] = useState<DirectoryUser[]>([]);
  const [profileUser, setProfileUser] = useState<DirectoryUser | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchFromApi("/auth/encadrant-students/")
      .then((data) => {
        const list = data.teams ?? data;
        setTeams(Array.isArray(list) ? list : []);
      })
      .catch(() => toast.error("Failed to fetch your teams"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadUserDirectory(fetchFromApi, {
      role: profile?.role,
      filiere: profile?.filiere,
      filieres: profile?.filieres,
      email: profile?.email,
      name: profile?.name,
    }).then(setUserDirectory).catch(() => {});
  }, [profile?.role, profile?.filiere, profile?.filieres, profile?.email, profile?.name]);

  function openMemberProfile(name: string, teamFiliere = "") {
    setProfileUser(resolveUserProfile(userDirectory, name, teamFiliere));
  }

  const total      = teams.length;
  const forming    = teams.filter((t) => t.status === "Forming").length;
  const active     = teams.filter((t) => t.status === "Active").length;
  const submitted  = teams.filter((t) => t.status === "Submitted").length;
  const defended   = teams.filter((t) => t.status === "Defended").length;

  return (
    <DashboardLayout activePage="my-teams">
      <PageTitle
        title="My Teams"
        subtitle={canManageTeams
          ? `Teams in your scope — assign encadrants and manage from Teams`
          : `Teams under your supervision — ${profile?.name ?? ""}`}
        actionLabel={canManageTeams ? "Open Teams" : undefined}
        onAction={canManageTeams ? () => navigate("/teams") : undefined}
      />

      <section className="mb-7 grid gap-3 grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Total Teams",   value: total,     icon: Users,         bg: "bg-chart-3/15",    tone: "text-chart-3" },
          { label: "Forming",       value: forming,   icon: Clock,         bg: "bg-warning/15",    tone: "text-warning" },
          { label: "Active",        value: active,    icon: BookOpen,      bg: "bg-chart-4/15",    tone: "text-chart-4" },
          { label: "Submitted",     value: submitted, icon: FileText,      bg: "bg-blue-500/15",   tone: "text-blue-400" },
          { label: "Defended",      value: defended,  icon: CheckCircle2,  bg: "bg-success/15",   tone: "text-success" },
        ].map(({ label, value, icon: Icon, bg, tone }) => (
          <article key={label} className="flex items-center gap-3 rounded-xl border border-border/60 bg-dashboard-card p-4 shadow-sm">
            <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${bg}`}>
              <Icon className={`h-4 w-4 ${tone}`} />
            </div>
            <div>
              <p className="text-xl font-bold">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          </article>
        ))}
      </section>

      {loading ? (
        <div className="py-16 text-center text-muted-foreground">Loading your teams…</div>
      ) : teams.length === 0 ? (
        <div className="py-16 text-center">
          <GraduationCap className="mx-auto mb-4 h-12 w-12 text-muted-foreground/40" />
          <p className="text-lg font-semibold">No teams assigned yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ask the admin to assign teams to you from the Teams page.
          </p>
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {teams.map((team) => {
            const cfg = STATUS_COLORS[team.status] || { bg: "bg-surface", text: "text-muted-foreground" };
            return (
              <article key={team.id} className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm hover:border-chart-3/40 transition-colors">
                <div className="mb-4 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-chart-3/15">
                      <GraduationCap className="h-5 w-5 text-chart-3" />
                    </div>
                    <div>
                      <h2 className="font-body text-base font-bold">{team.name}</h2>
                      <p className="text-xs text-muted-foreground">{team.filiere}</p>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>
                    {team.status}
                  </span>
                </div>

                <div className="mb-4">
                  <p className="mb-2 text-xs text-muted-foreground">
                    Members ({(team.members || []).length}/2) — click for profile
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(team.members || []).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => openMemberProfile(m, team.filiere)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-surface/60 border border-border/60 px-2.5 py-1 text-xs font-medium transition hover:border-chart-3/40 hover:bg-chart-3/10"
                      >
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-chart-3/15 text-[10px] font-bold text-chart-3">
                          {m.charAt(0).toUpperCase()}
                        </span>
                        {m}
                      </button>
                    ))}
                    {team.members?.length === 0 && (
                      <span className="text-xs italic text-muted-foreground">No members yet</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-lg bg-surface/60 px-3 py-2">
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {team.topic ? (
                    <span className="truncate text-sm">{team.topic}</span>
                  ) : (
                    <span className="text-sm italic text-muted-foreground">No topic assigned</span>
                  )}
                </div>
                {canManageTeams && (
                  <button
                    type="button"
                    onClick={() => navigate("/teams")}
                    className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-chart-3/15 hover:text-chart-3 transition"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Manage team
                  </button>
                )}
              </article>
            );
          })}
        </section>
      )}

      {profileUser && (
        <UserProfileModal user={profileUser} onClose={() => setProfileUser(null)} />
      )}
    </DashboardLayout>
  );
}
