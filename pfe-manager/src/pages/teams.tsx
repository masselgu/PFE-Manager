import { useState, useEffect } from "react";
import { fetchFromApi } from "@/api";
import { FileText, GraduationCap, Users, Pencil, Trash2, X } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";

type TeamStatus = "Forming"|"Active"|"Submitted"|"Defended";
const SC: Record<TeamStatus,{label:string;bg:string;text:string}> = {
  Forming:  {label:"Forming",  bg:"bg-warning/15",  text:"text-warning"},
  Active:   {label:"Active",   bg:"bg-chart-3/15",  text:"text-chart-3"},
  Submitted:{label:"Submitted",bg:"bg-chart-4/15",  text:"text-chart-4"},
  Defended: {label:"Defended", bg:"bg-success/15",  text:"text-success"},
};
type Team = {id:number;name:string;filiere:string;members:string[];topic:string|null;status:TeamStatus;};



export default function TeamsPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [open, setOpen] = useState(false);
  const [editT, setEditT] = useState<Team|null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Team|null>(null);
  const [tName, setTName] = useState("");
  const [tFiliere, setTFiliere] = useState(filieres[0]);
  const [tInvitedEmails, setTInvitedEmails] = useState<string[]>([]);
  const [tMembers, setTMembers] = useState("");
  const [tStatus, setTStatus] = useState<TeamStatus>("Forming");
  const [filterFiliere, setFilterFiliere] = useState("All");
  const [filieres, setFilieres] = useState<string[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [confirmInvite, setConfirmInvite] = useState<any>(null);

  const { profile } = useUser();
  const isAdmin = profile?.role === "Admin" || profile?.role === "Administrator";

  const safeTeams = Array.isArray(teams) ? teams : [];
  const filteredTeams = filterFiliere === "All" ? safeTeams : safeTeams.filter(t => t && t.filiere === filterFiliere);
  const counts={"Total":filteredTeams.length,Forming:filteredTeams.filter(t=>t && t.status==="Forming").length,Active:filteredTeams.filter(t=>t && t.status==="Active").length,Submitted:filteredTeams.filter(t=>t && t.status==="Submitted").length};

  useEffect(() => {
    fetchFromApi("/teams/").then(d => setTeams(Array.isArray(d) ? d : [])).catch(() => toast.error("Failed to fetch teams"));
    fetchFromApi("/filieres/").then(d => {
      const names = Array.isArray(d) ? d.map((f: any) => f.name || f).filter(Boolean) : [];
      setFilieres(names);
    }).catch(() => {});
    
    Promise.all([
      fetchFromApi("/auth/whitelist/").catch(() => []),
      fetchFromApi("/auth/users/").catch(() => []),
    ]).then(([wl, us]) => {
      const whitelist: any[] = Array.isArray(wl) ? wl : [];
      const usersList: any[] = Array.isArray(us) ? us : [];

      const map = new Map<string, any>();

      whitelist.forEach((u: any) => {
        const key = (u.email || "").toLowerCase();
        if (key) map.set(key, {
          id: u.id,
          name: (u.full_name || "").trim(),
          email: (u.email || "").trim(),
          role: "Student",
        });
      });

      usersList.forEach((u: any) => {
        const key = (u.email || "").toLowerCase();
        if (!key) return;
        const existing = map.get(key);
        map.set(key, {
          id: u.id,
          name: (u.name || existing?.name || u.username || "").trim(),
          email: (u.email || "").trim(),
          role: u.role || existing?.role || "Student",
          avatarImg: u.avatarImg,
          avatarColor: u.avatarColor
        });
      });

      setUsers(Array.from(map.values()));
    });
  }, []);

  function openAdd(){setTName("");setTFiliere(filieres[0] || "");setTInvitedEmails([]);setTMembers("");setUserSearch("");setTStatus("Forming");setOpen(true);}
  function openEdit(t:Team){setTName(t.name);setTFiliere(t.filiere);setTMembers(t.members.join(", "));setTStatus(t.status);setTInvitedEmails([]);setUserSearch("");setEditT(t);}
  
  async function handleAdd(e:React.FormEvent){
    e.preventDefault();
    try {
      const body: any = { name: tName, filiere: tFiliere, status: tStatus, topic: "" };
      if (isAdmin) {
        // Admin: direct member assignment, no invitations
        const memberList = tMembers.split(",").map(s=>s.trim()).filter(Boolean);
        body.direct_members = memberList.length > 0 ? memberList : [profile?.name || ""];
      } else {
        body.invited_emails = tInvitedEmails;
      }
      const newTeam = await fetchFromApi("/teams/create-with-invites/", {
        method: "POST",
        body: JSON.stringify(body)
      });
      setTeams(p => [...p, newTeam]);
      toast.success(isAdmin ? `Team "${tName}" created` : `Team "${tName}" created and invitations sent`);
      setOpen(false);
    } catch(err: any) { toast.error(err.message || "Failed to add team"); }
  }

  async function handleEdit(e:React.FormEvent){
    e.preventDefault();
    if(!editT) return;
    const m = isAdmin ? tMembers.split(",").map(s=>s.trim()).filter(Boolean) : editT.members;
    const s = isAdmin ? tStatus : editT.status;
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
    } catch(err) { toast.error("Failed to update team"); }
  }

  async function handleConfirmedDelete(){
    if(!deleteTarget) return;
    try {
      await fetchFromApi(`/teams/${deleteTarget.id}/`, { method: "DELETE" });
      setTeams(p => p.filter(t => t.id !== deleteTarget.id));
      toast.success(`Team "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
    } catch(err) { toast.error("Failed to delete team"); }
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
    } catch(err: any) {
      toast.error(err.message || "Failed to leave team");
    }
  }

  const userInTeam = safeTeams.some(t => t && Array.isArray(t.members) && t.members.includes(profile?.name || ""));
  const myTeam = safeTeams.find(t => t && Array.isArray(t.members) && t.members.includes(profile?.name || ""));
  const myFiliere = myTeam?.filiere;
  const canAddTeam = isAdmin || !userInTeam;

  const isUserAvailable = (u: any) => !safeTeams.some(t => t && Array.isArray(t.members) && (t.members.includes(u.name) || t.members.includes(u.username) || t.members.includes(u.email)));
  const filteredSearchUsers = users.filter(u => 
    !tInvitedEmails.includes(u.email) && 
    isUserAvailable(u) && 
    u.role === "Student" && 
    ((u.name||"").toLowerCase().includes(userSearch.toLowerCase()) || (u.email||"").toLowerCase().includes(userSearch.toLowerCase()))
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
              <div className="p-3 text-center text-sm text-muted-foreground">No users found or available</div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const AddFormFields=(<>
    <Field label="Team Name" id="t-name"><input id="t-name" className={inputCls} value={tName} onChange={e=>setTName(e.target.value)} required /></Field>
    <Field label="Filière" id="t-fil"><select id="t-fil" className={inputCls} value={tFiliere} onChange={e=>setTFiliere(e.target.value)} disabled={!isAdmin && !!myFiliere}>{(!isAdmin && myFiliere) ? <option value={myFiliere}>{myFiliere}</option> : filieres.map(f=><option key={f} value={f}>{f}</option>)}</select></Field>
    {isAdmin ? (
      <Field label="Members (comma-separated)" id="t-members-add"><input id="t-members-add" className={inputCls} placeholder="Achraf B., Sara K." value={tMembers} onChange={e=>setTMembers(e.target.value)}/></Field>
    ) : (
      <Field label="Invite Users" id="t-users">{InviteUsersWidget}</Field>
    )}
    <Field label="Status" id="t-status"><select id="t-status" className={inputCls} value={tStatus} onChange={e=>setTStatus(e.target.value as TeamStatus)}>{(Object.keys(SC) as TeamStatus[]).map(s=><option key={s}>{s}</option>)}</select></Field>
  </>);

  const EditFormFields=(<>
    <Field label="Team Name" id="t-name-edit"><input id="t-name-edit" className={inputCls} value={tName} onChange={e=>setTName(e.target.value)} required /></Field>
    <Field label="Filière" id="t-fil-edit"><select id="t-fil-edit" className={inputCls} value={tFiliere} onChange={e=>setTFiliere(e.target.value)} disabled={!isAdmin && !!myFiliere}>{(!isAdmin && myFiliere) ? <option value={myFiliere}>{myFiliere}</option> : filieres.map(f=><option key={f} value={f}>{f}</option>)}</select></Field>
    {(!editT || editT.members.length < 2) && (
      <Field label="Invite Users" id="t-users-edit">
        {InviteUsersWidget}
      </Field>
    )}
    {isAdmin && (
      <>
        <Field label="Members (comma-separated)" id="t-members-edit"><input id="t-members-edit" className={inputCls} placeholder="Achraf B., Sara K." value={tMembers} onChange={e=>setTMembers(e.target.value)}/></Field>
        <Field label="Status" id="t-status-edit"><select id="t-status-edit" className={inputCls} value={tStatus} onChange={e=>setTStatus(e.target.value as TeamStatus)}>{(Object.keys(SC) as TeamStatus[]).map(s=><option key={s}>{s}</option>)}</select></Field>
      </>
    )}
  </>);



  useEffect(() => {
    if (!isAdmin && myFiliere && filterFiliere !== myFiliere) {
      setFilterFiliere(myFiliere);
    }
  }, [isAdmin, myFiliere, filterFiliere]);

  return (
    <DashboardLayout activePage="teams">
      <PageTitle title="Teams" subtitle="Manage student PFE teams" actionLabel={canAddTeam ? "Add Team" : undefined} onAction={canAddTeam ? openAdd : undefined}/>
      
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label htmlFor="filiere-filter" className="text-sm font-semibold text-dashboard-foreground">Filière:</label>
        <select 
          id="filiere-filter"
          className="rounded-lg border border-border/60 bg-dashboard-card px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition hover:border-border focus:border-chart-3 focus:ring-1 focus:ring-chart-3/50"
          value={filterFiliere}
          onChange={(e) => setFilterFiliere(e.target.value)}
          disabled={!isAdmin && !!myFiliere}
        >
          {isAdmin || !myFiliere ? (
            <>
              <option value="All">All Filières</option>
              {filieres.map(f => <option key={f} value={f}>{f}</option>)}
            </>
          ) : (
            <option value={myFiliere}>{myFiliere}</option>
          )}
        </select>
      </div>

      <section className="mb-7 grid gap-3 grid-cols-2 xl:grid-cols-4">
        {Object.entries(counts).map(([label,value])=>(
          <article key={label} className="flex items-center gap-3 rounded-xl border border-border/60 bg-dashboard-card p-4 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-chart-3/15"><Users className="h-4 w-4 text-chart-3"/></div>
            <div><p className="text-xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p></div>
          </article>
        ))}
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[...filteredTeams].sort((a,b) => {
          const aIsMy = a && Array.isArray(a.members) && a.members.includes(profile?.name || "");
          const bIsMy = b && Array.isArray(b.members) && b.members.includes(profile?.name || "");
          if (aIsMy && !bIsMy) return -1;
          if (!aIsMy && bIsMy) return 1;
          return 0;
        }).map(team=>{
          if (!team) return null;
          const isMyTeam = Array.isArray(team.members) && team.members.includes(profile?.name || "");
          const cfg=SC[team.status] || { bg: "bg-surface", text: "text-muted-foreground", label: team.status };
          return(
            <article key={team.id} className={`rounded-xl border ${isMyTeam ? 'border-success border-2 shadow-success/20' : 'border-border/60'} bg-dashboard-card p-5 shadow-sm`}>
              <div className="mb-4 flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface"><GraduationCap className="h-5 w-5 text-muted-foreground"/></div>
                  <div><h2 className="font-body text-base font-bold">{team.name}</h2><p className="text-xs text-muted-foreground">{team.filiere}</p></div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>{cfg.label}</span>
              </div>
              <div className="mb-4">
                <p className="mb-2 text-xs text-muted-foreground">Members ({(team.members || []).length}/2)</p>
                <div className="flex items-center gap-1">
                  {(team.members || []).map((m: string) => {
                    const u = users.find(x => x.name === m || x.username === m || x.email === m);
                    return u?.avatarImg ? (
                      <img key={m} src={u.avatarImg} alt={m} className="h-8 w-8 rounded-full object-cover ring-2 ring-dashboard-card" title={m} />
                    ) : (
                      <span key={m} className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-dashboard-card ${u?.avatarColor || 'bg-chart-3'}`} title={m}>
                        {m.split(" ").map((n: string)=>n[0]).join("").slice(0,2).toUpperCase()}
                      </span>
                    );
                  })}
                  <span className="ml-2 text-sm text-muted-foreground">{(team.members || []).join(", ")}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-surface/60 px-3 py-2 mb-4">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground"/>
                {team.topic?<span className="truncate text-sm">{team.topic}</span>:<span className="text-sm italic text-muted-foreground">No topic assigned</span>}
              </div>
              <div className="flex gap-2">
                {(isAdmin || isMyTeam) && (
                  <button type="button" onClick={()=>openEdit(team)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-chart-3/15 hover:text-chart-3 transition"><Pencil className="h-3.5 w-3.5"/>Edit</button>
                )}
                {isAdmin && (
                  <button type="button" onClick={()=>setDeleteTarget(team)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition"><Trash2 className="h-3.5 w-3.5"/>Delete</button>
                )}
                {isMyTeam && (
                  <button type="button" onClick={()=>handleLeave(team.id)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition">Leave</button>
                )}
              </div>
            </article>
          );
        })}
      </section>
      <Modal open={open} onClose={()=>setOpen(false)} title="Add Team"><form onSubmit={handleAdd}>{AddFormFields}<SubmitBtn label="Add Team"/></form></Modal>
      <Modal open={!!editT} onClose={()=>setEditT(null)} title={`Edit: ${editT?.name??""}`}><form onSubmit={handleEdit}>{EditFormFields}<SubmitBtn label="Save Changes"/></form></Modal>
      <ConfirmDialog open={!!deleteTarget} title="Delete Team" message={`Are you sure you want to delete team "${deleteTarget?.name}"? This cannot be undone.`} onConfirm={handleConfirmedDelete} onCancel={()=>setDeleteTarget(null)}/>
      <ConfirmDialog open={!!confirmInvite} title="Confirm Invitation" message={`Are you sure you want to invite ${confirmInvite?.name || confirmInvite?.email} to your team?`} onConfirm={() => { if(confirmInvite) { setTInvitedEmails(p => [...p, confirmInvite.email]); setUserSearch(""); setConfirmInvite(null); } }} onCancel={() => setConfirmInvite(null)}/>
    </DashboardLayout>
  );
}
