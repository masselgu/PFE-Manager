import { useState, useEffect } from "react";
import { fetchFromApi, asApiList } from "@/api";
import { FileText, GraduationCap, Users, Pencil, Trash2, X } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { UserProfileModal } from "@/components/pfe/UserProfileModal";
import { useUser } from "@/context/UserContext";
import { matchesUserSearchQuery } from "@/lib/searchMatch";
import { canManageScoped, filiereInScope, isAdminRole, isTeacherRole, userInFiliere } from "@/lib/roles";
import { loadUserDirectory, resolveUserProfile, type DirectoryUser } from "@/lib/userDirectory";
import { notifyAcademicDataUpdated } from "@/lib/academicStats";

type TeamStatus = "Forming" | "Active" | "Submitted" | "Defended";
const SC: Record<TeamStatus, { label: string; bg: string; text: string }> = {
  Forming: { label: "Forming", bg: "bg-warning/15", text: "text-warning" },
  Active: { label: "Active", bg: "bg-chart-3/15", text: "text-chart-3" },
  Submitted: { label: "Submitted", bg: "bg-chart-4/15", text: "text-chart-4" },
  Defended: { label: "Defended", bg: "bg-success/15", text: "text-success" },
};
type Team = { id: number; name: string; filiere: string; members: string[]; topic: string | null; status: TeamStatus; encadrant?: string; };

const normStr = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function getUserFilieres(u: { filiere?: string; filieres?: string[] }): string[] {
  const list: string[] = [];
  if (u.filiere) list.push(u.filiere);
  if (Array.isArray(u.filieres)) list.push(...u.filieres.filter(Boolean));
  return list;
}

function userInFiliere(u: { filiere?: string; filieres?: string[] }, targetFiliere: string): boolean {
  if (!targetFiliere?.trim()) return true;
  const target = normStr(targetFiliere);
  return getUserFilieres(u).some((f) => normStr(f) === target);
}

export default function TeamsPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [filieres, setFilieres] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [editT, setEditT] = useState<Team | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);
  const [tName, setTName] = useState("");
  const [tFiliere, setTFiliere] = useState("");
  const [tInvitedEmails, setTInvitedEmails] = useState<string[]>([]);
  const [tAdminMembers, setTAdminMembers] = useState<string[]>([]);
  const [tStatus, setTStatus] = useState<TeamStatus>("Forming");
  const [filterFiliere, setFilterFiliere] = useState("All");
  const [users, setUsers] = useState<any[]>([]);
  const [encadrants, setEncadrants] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [confirmInvite, setConfirmInvite] = useState<any>(null);
  const [assignTarget, setAssignTarget] = useState<Team | null>(null);
  const [assignEncadrant, setAssignEncadrant] = useState("");
  const [profileUser, setProfileUser] = useState<DirectoryUser | null>(null);
  const [userDirectory, setUserDirectory] = useState<DirectoryUser[]>([]);

  const { profile } = useUser();
  const isAdmin = isAdminRole(profile?.role);
  const isEncadrant = isTeacherRole(profile?.role);
  const isStudent = !isAdmin && !isEncadrant;
  const canManageTeams = canManageScoped(profile?.role, profile?.responsibilities);
  const useAdminTeamForm = canManageTeams;

  const canManageTeam = (team: Team) => {
    if (isAdmin) return true;
    if (!canManageTeams) return false;
    const scope = filieres.length > 0 ? filieres : (profile?.filieres || (profile?.filiere ? [profile.filiere] : []));
    return filiereInScope(team.filiere, scope);
  };

  const safeTeams = Array.isArray(teams) ? teams : [];
  const filteredTeams =
    filterFiliere === "All"
      ? safeTeams
      : safeTeams.filter((t) => t && normStr(t.filiere) === normStr(filterFiliere));
  const counts = {
    Total: filteredTeams.length,
    Forming: filteredTeams.filter((t) => t && t.status === "Forming").length,
    Active: filteredTeams.filter((t) => t && t.status === "Active").length,
    Submitted: filteredTeams.filter((t) => t && t.status === "Submitted").length,
  };

  async function loadTeams() {
    setLoading(true);
    setFetchError("");
    try {
      const data = await fetchFromApi("/teams/");
      setTeams(asApiList<Team>(data));
    } catch (err: unknown) {
      setTeams([]);
      setFetchError(err instanceof Error ? err.message : "Failed to fetch teams");
      toast.error("Failed to fetch teams");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!profile) return;
    loadTeams();
    fetchFromApi("/filieres/")
      .then((d) => {
        const names = asApiList<{ name?: string }>(d)
          .map((f) => f.name || "")
          .filter(Boolean);
        setFilieres(names);
      })
      .catch(() => {});

    loadUserDirectory(fetchFromApi, {
      role: profile?.role,
      filiere: profile?.filiere,
      filieres: profile?.filieres,
      email: profile?.email,
      name: profile?.name,
    })
      .then(setUserDirectory)
      .catch(() => {});

    Promise.all([
      fetchFromApi("/auth/whitelist/").catch(() => []),
      fetchFromApi("/auth/users/").catch(() => []),
    ]).then(([wl, us]) => {
      const whitelist = asApiList<any>(wl);
      const usersList = asApiList<any>(us);

      const map = new Map<string, any>();

      whitelist.forEach((u: any) => {
        const name = (u.full_name || "").trim();
        const email = (u.email || "").toLowerCase();
        const entry = {
          id: u.id,
          name,
          email: (u.email || "").trim(),
          role: u.role || "Student",
          filiere: u.filiere || "",
          filieres: Array.isArray(u.filieres) ? u.filieres : (u.filiere ? [u.filiere] : []),
        };
        if (email) map.set(email, entry);
        if (name) map.set(`name:${normStr(name)}`, entry);
      });

      usersList.forEach((u: any) => {
        const key = (u.email || "").toLowerCase();
        const name = (u.name || u.username || "").trim();
        const mapKey = key || (name ? `name:${normStr(name)}` : "");
        if (!mapKey) return;
        const existing = map.get(mapKey) || (name ? map.get(`name:${normStr(name)}`) : undefined);
        const filiere = u.filiere || existing?.filiere || "";
        const filieres = Array.isArray(u.filieres) && u.filieres.length > 0
          ? u.filieres
          : (existing?.filieres?.length ? existing.filieres : (filiere ? [filiere] : []));
        map.set(mapKey, {
          id: u.id,
          name: name || existing?.name || "",
          email: (u.email || existing?.email || "").trim(),
          role: u.role || existing?.role || "Student",
          filiere,
          filieres,
          avatarImg: u.avatarImg ?? existing?.avatarImg,
          avatarColor: u.avatarColor ?? existing?.avatarColor,
        });
        if (name) map.set(`name:${normStr(name)}`, map.get(mapKey)!);
      });

      const seen = new Set<string>();
      const allUsers = Array.from(map.values()).filter((u) => {
        const key = normStr(u.name || u.email);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      setUsers(allUsers);
      // Encadrants are Teacher/Encadrant role users
      setEncadrants(allUsers.filter((u) => isTeacherRole(u.role)));
    });
  }, [profile?.role, profile?.filiere, profile?.filieres, profile?.email, profile?.name]);

  function openMemberProfile(memberName: string, teamFiliere = "") {
    setProfileUser(resolveUserProfile(userDirectory, memberName, teamFiliere));
  }

  function openAdd() {
    setTName("");
    setTFiliere((!isAdmin && profile?.filiere) ? profile.filiere : (filieres[0] || ""));
    setTInvitedEmails([]);
    setTAdminMembers([]);
    setUserSearch("");
    setTStatus("Forming");
    setOpen(true);
  }
  function openEdit(t: Team) { setTName(t.name); setTFiliere(t.filiere); setTAdminMembers(t.members || []); setTStatus(t.status); setTInvitedEmails([]); setUserSearch(""); setEditT(t); }
  function openAssign(t: Team) {
    const eligible = encadrants.filter((e) => userInFiliere(e, t.filiere));
    const current =
      t.encadrant && eligible.some((e) => e.name === t.encadrant) ? t.encadrant : "";
    setAssignTarget(t);
    setAssignEncadrant(current);
  }

  const assignableEncadrants = assignTarget
    ? encadrants.filter((e) => userInFiliere(e, assignTarget.filiere))
    : [];

  async function handleAssignEncadrant(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTarget) return;
    try {
      const res = await fetchFromApi(`/teams/${assignTarget.id}/assign-encadrant/`, {
        method: "POST",
        body: JSON.stringify({ encadrant: assignEncadrant }),
      });
      setTeams(p => p.map(t => t.id === assignTarget.id ? { ...t, encadrant: assignEncadrant } : t));
      toast.success(assignEncadrant ? `Encadrant "${assignEncadrant}" assigned` : "Encadrant removed");
      setAssignTarget(null);
      notifyAcademicDataUpdated();
    } catch (err: any) {
      toast.error(err.message || "Failed to assign encadrant");
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (teams.some(t => t.name.trim().toLowerCase() === tName.trim().toLowerCase())) {
      toast.error(`Team name "${tName}" already exists.`);
      return;
    }
    try {
      const body: any = { name: tName, filiere: tFiliere, status: tStatus, topic: "" };
      if (useAdminTeamForm) {
        // Admin: direct member assignment, no invitations
        const memberList = tAdminMembers;
        // Frontend conflict check — catch duplicates before hitting API
        const conflicts = memberList.filter(m =>
          teams.some(t => Array.isArray(t.members) && t.members.includes(m))
        );
        if (conflicts.length > 0) {
          toast.error(`${conflicts.join(", ")} is already in another team. A student can only be in one team.`);
          return;
        }
        body.direct_members = memberList.length > 0 ? memberList : [profile?.name || ""];
      } else {
        body.invited_emails = tInvitedEmails;
      }
      const newTeam = await fetchFromApi("/teams/create-with-invites/", {
        method: "POST",
        body: JSON.stringify(body)
      });
      setTeams(p => [...p, newTeam]);
      toast.success(useAdminTeamForm ? `Team "${tName}" created` : `Team "${tName}" created and invitations sent`);
      setOpen(false);
      notifyAcademicDataUpdated();
    } catch (err: any) { toast.error(err.message || "Failed to add team"); }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editT) return;
    if (teams.some(t => t.id !== editT.id && t.name.trim().toLowerCase() === tName.trim().toLowerCase())) {
      toast.error(`Team name "${tName}" already exists.`);
      return;
    }
    const m = useAdminTeamForm && editT && canManageTeam(editT) ? tAdminMembers : editT.members;
    const s = useAdminTeamForm && editT && canManageTeam(editT) ? tStatus : editT.status;
    // Frontend conflict check — exclude current team from check
    const conflicts = m.filter(name =>
      teams.some(t => t.id !== editT.id && Array.isArray(t.members) && t.members.includes(name))
    );
    if (conflicts.length > 0) {
      toast.error(`${conflicts.join(", ")} is already in another team. A student can only be in one team.`);
      return;
    }
    try {
      const updated = await fetchFromApi(`/teams/${editT.id}/`, {
        method: "PUT",
        body: JSON.stringify({ name: tName, filiere: tFiliere, members: m, status: s, topic: editT.topic || "" })
      });
      if (tInvitedEmails.length > 0) {
        await fetchFromApi(`/teams/${editT.id}/invite-users/`, {
          method: "POST",
          body: JSON.stringify({ invited_emails: tInvitedEmails })
        });
      }
      setTeams(p => p.map(t => t.id === editT.id ? updated : t));
      toast.success(tInvitedEmails.length > 0 ? "Team updated and invitations sent" : "Team updated");
      setEditT(null);
      notifyAcademicDataUpdated();
    } catch (err: any) { toast.error(err.message || "Failed to update team"); }
  }

  async function handleConfirmedDelete() {
    if (!deleteTarget) return;
    try {
      await fetchFromApi(`/teams/${deleteTarget.id}/`, { method: "DELETE" });
      setTeams(p => p.filter(t => t.id !== deleteTarget.id));
      toast.success(`Team "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
      notifyAcademicDataUpdated();
    } catch (err) { toast.error("Failed to delete team"); }
  }

  async function handleLeave(teamId: number) {
    try {
      const res = await fetchFromApi(`/teams/${teamId}/leave/`, { method: "POST" });
      setTeams(p => {
        if (res.message && res.message.includes("was deleted")) {
          return p.filter(t => t.id !== teamId);
        } else {
          return p.map(t => t.id === teamId && res.team ? res.team : t);
        }
      });
      toast.success(res.message || "Left the team");
    } catch (err: any) {
      toast.error(err.message || "Failed to leave team");
    }
  }

  const userInTeam = safeTeams.some(t => t && Array.isArray(t.members) && t.members.includes(profile?.name || ""));
  const myTeam = safeTeams.find(t => t && Array.isArray(t.members) && t.members.includes(profile?.name || ""));
  const myFiliere = myTeam?.filiere;
  const canAddTeam = canManageTeams || (!isEncadrant && !userInTeam);
  const inviteFiliere = tFiliere || myFiliere || profile?.filiere || "";

  const isUserAvailable = (u: any) => !safeTeams.some(t => t && Array.isArray(t.members) && (t.members.includes(u.name) || t.members.includes(u.username) || t.members.includes(u.email)));

  const matchesUserSearch = (u: any) =>
    matchesUserSearchQuery(userSearch, { name: u.name, email: u.email });

  const isInvitableStudent = (u: any) =>
    u.role === "Student" &&
    isUserAvailable(u) &&
    userInFiliere(u, inviteFiliere);

  const filteredSearchUsers = users.filter(u =>
    !tInvitedEmails.includes(u.email) &&
    isInvitableStudent(u) &&
    matchesUserSearch(u)
  );

  const InviteUsersWidget = (
    <div className="flex flex-col gap-2">
      {tInvitedEmails.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {tInvitedEmails.map(email => {
            const u = users.find(x => x.email === email);
            if (!u) return null;
            return (
              <span key={email} className="flex items-center gap-1 rounded-full bg-chart-3/15 pl-3 pr-1.5 py-1 text-xs font-semibold text-chart-3">
                {u.name || u.email}
                <button type="button" onClick={() => setTInvitedEmails(p => p.filter(x => x !== email))} className="ml-1 rounded-full p-0.5 hover:bg-chart-3/20 transition"><X className="h-3 w-3" /></button>
              </span>
            );
          })}
        </div>
      )}
      <div className="relative">
        <input
          type="text"
          placeholder="Type a name or email to search..."
          className={inputCls}
          value={userSearch}
          onChange={e => setUserSearch(e.target.value)}
        />
        {userSearch.trim().length > 0 && (
          <div className="absolute left-0 top-full z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-border/60 bg-dashboard-card shadow-xl">
            {filteredSearchUsers.slice(0, 5).map(u => (
              <div key={u.id || u.email} className="flex items-center justify-between px-4 py-2 hover:bg-surface/60 transition-colors">
                <div className="flex items-center gap-3">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${u.avatarImg ? '' : (u.avatarColor || 'bg-chart-3')}`}>
                    {u.avatarImg ? <img src={u.avatarImg} alt="Avatar" className="h-full w-full rounded-full object-cover" /> : (u.name || u.email).substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{u.name || u.email}</p>
                    <p className="text-[10px] text-muted-foreground">{u.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmInvite(u)}
                  className="rounded bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/20"
                >
                  Invite
                </button>
              </div>
            ))}
            {filteredSearchUsers.length === 0 && (
              <div className="p-3 text-center text-sm text-muted-foreground">
                {inviteFiliere
                  ? `No students found in ${inviteFiliere} or all are already in a team`
                  : "No users found or available"}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const AdminMembersWidget = (
    <div className="flex flex-col gap-2">
      {tAdminMembers.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {tAdminMembers.map(name => {
            const u = users.find(x => x.name === name || x.email === name || x.username === name);
            return (
              <span key={name} className="flex items-center gap-1 rounded-full bg-chart-3/15 pl-3 pr-1.5 py-1 text-xs font-semibold text-chart-3">
                {u?.name || name}
                <button type="button" onClick={() => setTAdminMembers(p => p.filter(x => x !== name))} className="ml-1 rounded-full p-0.5 hover:bg-chart-3/20 transition"><X className="h-3 w-3" /></button>
              </span>
            );
          })}
        </div>
      )}
      <div className="relative">
        <input
          type="text"
          placeholder="Type a name or email to search and add..."
          className={inputCls}
          value={userSearch}
          onChange={e => setUserSearch(e.target.value)}
        />
        {userSearch.trim().length > 0 && (
          <div className="absolute left-0 top-full z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-border/60 bg-dashboard-card shadow-xl">
            {users.filter(u =>
              !tAdminMembers.includes(u.name) &&
              !tAdminMembers.includes(u.username) &&
              isInvitableStudent(u) &&
              matchesUserSearch(u)
            ).slice(0, 5).map(u => (
              <div key={u.id || u.email} className="flex items-center justify-between px-4 py-2 hover:bg-surface/60 transition-colors">
                <div className="flex items-center gap-3">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${u.avatarImg ? '' : (u.avatarColor || 'bg-chart-3')}`}>
                    {u.avatarImg ? <img src={u.avatarImg} alt="Avatar" className="h-full w-full rounded-full object-cover" /> : (u.name || u.email).substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{u.name || u.email}</p>
                    <p className="text-[10px] text-muted-foreground">{u.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTAdminMembers(p => [...p, u.name || u.username]);
                    setUserSearch("");
                  }}
                  className="rounded bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/20"
                >
                  Add
                </button>
              </div>
            ))}
            {users.filter(u => !tAdminMembers.includes(u.name) && !tAdminMembers.includes(u.username) && isInvitableStudent(u) && matchesUserSearch(u)).length === 0 && (
              <div className="p-3 text-center text-sm text-muted-foreground">
                {inviteFiliere
                  ? `No students found in ${inviteFiliere} or all are already in a team`
                  : "No users found or available"}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const AddFormFields = (<>
    <Field label="Team Name" id="t-name"><input id="t-name" className={inputCls} value={tName} onChange={e => setTName(e.target.value)} required /></Field>
    <Field label="Filière" id="t-fil"><select id="t-fil" className={inputCls} value={tFiliere} onChange={e => setTFiliere(e.target.value)} disabled={!useAdminTeamForm && !!myFiliere}>{(!useAdminTeamForm && myFiliere) ? <option value={myFiliere}>{myFiliere}</option> : filieres.map(f => <option key={f} value={f}>{f}</option>)}</select></Field>
    {useAdminTeamForm ? (
      <Field label="Members" id="t-members-add">{AdminMembersWidget}</Field>
    ) : (
      <Field label="Invite Users" id="t-users">{InviteUsersWidget}</Field>
    )}
    <Field label="Status" id="t-status"><select id="t-status" className={inputCls} value={tStatus} onChange={e => setTStatus(e.target.value as TeamStatus)}>{(Object.keys(SC) as TeamStatus[]).map(s => <option key={s}>{s}</option>)}</select></Field>
  </>);

  const EditFormFields = (<>
    <Field label="Team Name" id="t-name-edit"><input id="t-name-edit" className={inputCls} value={tName} onChange={e => setTName(e.target.value)} required /></Field>
    <Field label="Filière" id="t-fil-edit"><select id="t-fil-edit" className={inputCls} value={tFiliere} onChange={e => setTFiliere(e.target.value)} disabled={!useAdminTeamForm && !!myFiliere}>{(!useAdminTeamForm && myFiliere) ? <option value={myFiliere}>{myFiliere}</option> : filieres.map(f => <option key={f} value={f}>{f}</option>)}</select></Field>
    {!useAdminTeamForm && (!editT || editT.members.length < 2) && (
      <Field label="Invite Users" id="t-users-edit">
        {InviteUsersWidget}
      </Field>
    )}
    {(useAdminTeamForm && editT && canManageTeam(editT)) && (
      <>
        <Field label="Members" id="t-members-edit">{AdminMembersWidget}</Field>
        <Field label="Status" id="t-status-edit"><select id="t-status-edit" className={inputCls} value={tStatus} onChange={e => setTStatus(e.target.value as TeamStatus)}>{(Object.keys(SC) as TeamStatus[]).map(s => <option key={s}>{s}</option>)}</select></Field>
      </>
    )}
  </>);



  useEffect(() => {
    if (!canManageTeams && myFiliere && filterFiliere !== myFiliere) {
      setFilterFiliere(myFiliere);
    }
  }, [canManageTeams, myFiliere, filterFiliere]);

  return (
    <DashboardLayout activePage="teams">
      <PageTitle title="Teams" subtitle="Manage student PFE teams" actionLabel={canAddTeam ? "Add Team" : undefined} onAction={canAddTeam ? openAdd : undefined} />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label htmlFor="filiere-filter" className="text-sm font-semibold text-dashboard-foreground">Filière:</label>
        <select
          id="filiere-filter"
          className="rounded-lg border border-border/60 bg-dashboard-card px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition hover:border-border focus:border-primary focus:ring-1 focus:ring-primary/30"
          value={filterFiliere}
          onChange={(e) => setFilterFiliere(e.target.value)}
          disabled={!canManageTeams && !!myFiliere}
        >
          {canManageTeams || !myFiliere ? (
            <>
              <option value="All">All Filières</option>
              {filieres.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </>
          ) : (
            <option value={myFiliere}>{myFiliere}</option>
          )}
        </select>
        {isEncadrant && (
          <p className="text-xs text-muted-foreground">Showing teams you supervise</p>
        )}
        {isStudent && !userInTeam && (
          <p className="text-xs text-muted-foreground">Browse teams in your filière or create one</p>
        )}
      </div>

      <section className="mb-7 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Object.entries(counts).map(([label, value]) => (
          <article key={label} className="flex items-center gap-3 rounded-xl border border-border/60 bg-dashboard-card p-4 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
              <Users className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="text-xl font-bold">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          </article>
        ))}
      </section>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-primary" />
          Loading teams…
        </div>
      ) : fetchError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-10 text-center">
          <p className="font-semibold text-destructive">Could not load teams</p>
          <p className="mt-2 text-sm text-muted-foreground">{fetchError}</p>
          <button
            type="button"
            onClick={loadTeams}
            className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Retry
          </button>
        </div>
      ) : filteredTeams.length === 0 ? (
        <div className="rounded-xl border border-border/60 bg-dashboard-card p-12 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
          <p className="text-lg font-semibold text-dashboard-foreground">No teams found</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {isAdmin
              ? "Create a team to get started."
              : isEncadrant
                ? "No teams are assigned to you yet. Ask an administrator to assign encadrant."
                : userInTeam
                  ? "Your team is not visible for the selected filière filter."
                  : "Create a team or wait for an invitation from classmates."}
          </p>
          {canAddTeam && (
            <button
              type="button"
              onClick={openAdd}
              className="mt-5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Add Team
            </button>
          )}
        </div>
      ) : (
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[...filteredTeams].sort((a, b) => {
          const aIsMy = a && Array.isArray(a.members) && a.members.includes(profile?.name || "");
          const bIsMy = b && Array.isArray(b.members) && b.members.includes(profile?.name || "");
          if (aIsMy && !bIsMy) return -1;
          if (!aIsMy && bIsMy) return 1;
          return 0;
        }).map(team => {
          if (!team) return null;
          const isMyTeam = Array.isArray(team.members) && team.members.includes(profile?.name || "");
          const cfg = SC[team.status] || { bg: "bg-surface", text: "text-muted-foreground", label: team.status };
          return (
            <article key={team.id} className={`rounded-xl border ${isMyTeam ? 'border-success border-2 shadow-success/20' : 'border-border/60'} bg-dashboard-card p-5 shadow-sm`}>
              <div className="mb-4 flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface"><GraduationCap className="h-5 w-5 text-muted-foreground" /></div>
                  <div><h2 className="font-body text-base font-bold">{team.name}</h2><p className="text-xs text-muted-foreground">{team.filiere}</p></div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>{cfg.label}</span>
              </div>
              {/* Encadrant badge */}
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                {team.encadrant ? (
                  <button
                    type="button"
                    onClick={() => openMemberProfile(team.encadrant!, team.filiere)}
                    className="text-xs font-semibold text-chart-3 hover:underline"
                  >
                    {team.encadrant}
                  </button>
                ) : (
                  <span className="text-xs italic text-muted-foreground">No encadrant assigned</span>
                )}
                {canManageTeam(team) && (
                  <button type="button" onClick={() => openAssign(team)} className="ml-auto flex items-center gap-1 rounded-md border border-border/60 px-2 py-1 text-[10px] text-muted-foreground hover:bg-chart-3/10 hover:text-chart-3 transition">
                    <Pencil className="h-3 w-3" /> Assign
                  </button>
                )}
              </div>
              <div className="mb-4">
                <p className="mb-2 text-xs text-muted-foreground">Members ({(team.members || []).length}/2)</p>
                <div className="flex flex-wrap items-center gap-2">
                  {(team.members || []).map((m: string) => {
                    const u = users.find(x => x.name === m || x.username === m || x.email === m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => openMemberProfile(m, team.filiere)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-surface/60 px-2 py-1 text-xs font-medium transition hover:border-chart-3/40 hover:bg-chart-3/10"
                        title={`View profile — ${m}`}
                      >
                        {u?.avatarImg ? (
                          <img src={u.avatarImg} alt={m} className="h-6 w-6 rounded-full object-cover" />
                        ) : (
                          <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ${u?.avatarColor || "bg-chart-3"}`}>
                            {m.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-surface/60 px-3 py-2 mb-4">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                {team.topic ? <span className="truncate text-sm">{team.topic}</span> : <span className="text-sm italic text-muted-foreground">No topic assigned</span>}
              </div>
              <div className="flex gap-2">
                {(canManageTeam(team) || isMyTeam) && (
                  <button type="button" onClick={() => openEdit(team)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-chart-3/15 hover:text-chart-3 transition"><Pencil className="h-3.5 w-3.5" />Edit</button>
                )}
                {canManageTeam(team) && (
                  <button type="button" onClick={() => setDeleteTarget(team)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition"><Trash2 className="h-3.5 w-3.5" />Delete</button>
                )}
                {isMyTeam && (
                  <button type="button" onClick={() => handleLeave(team.id)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition">Leave</button>
                )}
              </div>
            </article>
          );
        })}
      </section>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add Team"><form onSubmit={handleAdd}>{AddFormFields}<SubmitBtn label="Add Team" /></form></Modal>
      <Modal open={!!editT} onClose={() => setEditT(null)} title={`Edit: ${editT?.name ?? ""}`}><form onSubmit={handleEdit}>{EditFormFields}<SubmitBtn label="Save Changes" /></form></Modal>
      <Modal open={!!assignTarget} onClose={() => setAssignTarget(null)} title={`Assign Encadrant — ${assignTarget?.name ?? ""}`}>
        <form onSubmit={handleAssignEncadrant}>
          <Field label="Select Encadrant" id="enc-select">
            <select id="enc-select" className={inputCls} value={assignEncadrant} onChange={e => setAssignEncadrant(e.target.value)}>
              <option value="">— None (remove encadrant) —</option>
              {assignableEncadrants.length === 0 ? (
                <option value="" disabled>No encadrant in {assignTarget?.filiere || "this filière"}</option>
              ) : (
                assignableEncadrants.map(e => <option key={e.id || e.email} value={e.name}>{e.name}</option>)
              )}
            </select>
          </Field>
          {assignTarget?.filiere && (
            <p className="mb-4 text-xs text-muted-foreground">
              Showing encadrants for filière: {assignTarget.filiere}
            </p>
          )}
          <SubmitBtn label="Save Assignment" />
        </form>
      </Modal>
      <ConfirmDialog open={!!deleteTarget} title="Delete Team" message={`Are you sure you want to delete team "${deleteTarget?.name}"? This cannot be undone.`} onConfirm={handleConfirmedDelete} onCancel={() => setDeleteTarget(null)} />
      <ConfirmDialog open={!!confirmInvite} title="Confirm Invitation" message={`Are you sure you want to invite ${confirmInvite?.name || confirmInvite?.email} to your team?`} confirmLabel="Invite" confirmStyle="primary" onConfirm={() => { if (confirmInvite) { setTInvitedEmails(p => [...p, confirmInvite.email]); setUserSearch(""); setConfirmInvite(null); } }} onCancel={() => setConfirmInvite(null)} />
      {profileUser && (
        <UserProfileModal user={profileUser} onClose={() => setProfileUser(null)} />
      )}
    </DashboardLayout>
  );
}
