import { useState, useEffect } from "react";
import { fetchFromApi } from "@/api";
import { Megaphone, Pin, Users, Pencil, Trash2 } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";

type Audience="All Users"|"Students"|"Teachers"|"Admins";
const AC:Record<Audience,{bg:string;text:string}>={
  "All Users":{bg:"bg-chart-3/15",text:"text-chart-3"},
  Students:   {bg:"bg-chart-4/15",text:"text-chart-4"},
  Teachers:   {bg:"bg-success/15",text:"text-success"},
  Admins:     {bg:"bg-warning/15",text:"text-warning"},
};
type Ann={id:number;title:string;body:string;author:string;audience:Audience;time:string;pinned:boolean;};

function emptyForm(){return{title:"",body:"",audience:"All Users" as Audience,pinned:false};}

export default function AnnouncementsPage(){
  const { profile } = useUser();
  const isAdmin = profile?.role === "Admin" || profile?.role === "Administrator";

  const [anns,setAnns]=useState<Ann[]>([]);
  const [open,setOpen]=useState(false);
  const [editA,setEditA]=useState<Ann|null>(null);
  const [deleteTarget,setDeleteTarget]=useState<Ann|null>(null);
  const [form,setForm]=useState(emptyForm());

  const pinned=anns.filter(a=>a.pinned);
  const rest=anns.filter(a=>!a.pinned);

  useEffect(() => {
    fetchFromApi("/announcements/").then(setAnns).catch(err => toast.error("Failed to fetch announcements"));
  }, []);

  function openAdd(){setForm(emptyForm());setOpen(true);}
  function openEdit(a:Ann){setForm({title:a.title,body:a.body,audience:a.audience,pinned:a.pinned});setEditA(a);}

  async function handleAdd(e:React.FormEvent){
    e.preventDefault();
    try {
      const newAnn = await fetchFromApi("/announcements/", {
        method: "POST",
        body: JSON.stringify({ ...form, author: "Asselgui Amin", time: "Just now" })
      });
      setAnns(p => form.pinned ? [newAnn, ...p] : [...p, newAnn]);
      toast.success(`"${form.title}" published`);
      setOpen(false);
    } catch(err) { toast.error("Failed to publish announcement"); }
  }

  async function handleEdit(e:React.FormEvent){
    e.preventDefault();
    if(!editA) return;
    try {
      const updated = await fetchFromApi(`/announcements/${editA.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...editA, ...form })
      });
      setAnns(p => p.map(a => a.id === editA.id ? updated : a));
      toast.success("Announcement updated");
      setEditA(null);
    } catch(err) { toast.error("Failed to update announcement"); }
  }

  async function handleConfirmedDelete(){
    if(!deleteTarget) return;
    try {
      await fetchFromApi(`/announcements/${deleteTarget.id}/`, { method: "DELETE" });
      setAnns(p => p.filter(a => a.id !== deleteTarget.id));
      toast.success(`"${deleteTarget.title}" deleted`);
      setDeleteTarget(null);
    } catch(err) { toast.error("Failed to delete announcement"); }
  }

  async function togglePin(id:number){
    const target = anns.find(a => a.id === id);
    if (!target) return;
    try {
      const updated = await fetchFromApi(`/announcements/${id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...target, pinned: !target.pinned })
      });
      setAnns(p => p.map(a => a.id === id ? updated : a));
    } catch(err) { toast.error("Failed to pin/unpin"); }
  }

  const FormFields=(<>
    <Field label="Title" id="ann-title"><input id="ann-title" className={inputCls} value={form.title} onChange={e=>setForm(f=>({...f,title:e.target.value}))} required /></Field>
    <Field label="Message" id="ann-body"><textarea id="ann-body" className={inputCls} rows={4} value={form.body} onChange={e=>setForm(f=>({...f,body:e.target.value}))} required /></Field>
    <Field label="Audience" id="ann-aud">
      <select id="ann-aud" className={inputCls} value={form.audience} onChange={e=>setForm(f=>({...f,audience:e.target.value as Audience}))}>
        {(["All Users","Students","Teachers","Admins"] as Audience[]).map(a=><option key={a}>{a}</option>)}
      </select>
    </Field>
    <label className="mb-5 flex cursor-pointer items-center gap-3 rounded-lg border border-border/60 bg-surface px-4 py-3 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.pinned} onChange={e=>setForm(f=>({...f,pinned:e.target.checked}))} id="ann-pin"/>
      <span className="text-muted-foreground">Pin this announcement</span>
    </label>
  </>);

  function AnnCard({a,isPinned}:{a:Ann;isPinned:boolean}){
    const cfg=AC[a.audience];
    return(
      <article className={`rounded-xl border p-5 shadow-sm ${isPinned?"border-chart-3/30 bg-chart-3/5":"border-border/60 bg-dashboard-card"}`}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          {isPinned&&<Pin className="h-3.5 w-3.5 text-chart-3"/>}
          <h3 className="font-body text-sm font-bold text-dashboard-foreground">{a.title}</h3>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>{a.audience}</span>
        </div>
        <p className="mb-3 text-sm text-muted-foreground">{a.body}</p>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Users className="h-3 w-3"/>{a.author}</span>
            <span>·</span><span>{a.time}</span>
          </div>
          {isAdmin && (
            <div className="flex items-center gap-1">
              <button type="button" onClick={()=>togglePin(a.id)} title={a.pinned?"Unpin":"Pin"} className={`flex h-7 w-7 items-center justify-center rounded-lg border border-border/50 transition ${a.pinned?"text-chart-3 hover:bg-chart-3/15":"text-muted-foreground hover:bg-surface"}`}><Pin className="h-3.5 w-3.5"/></button>
              <button type="button" onClick={()=>openEdit(a)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/50 text-muted-foreground transition hover:bg-chart-3/15 hover:text-chart-3"><Pencil className="h-3.5 w-3.5"/></button>
              <button type="button" onClick={()=>setDeleteTarget(a)} className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/50 text-muted-foreground transition hover:bg-destructive/15 hover:text-destructive"><Trash2 className="h-3.5 w-3.5"/></button>
            </div>
          )}
        </div>
      </article>
    );
  }

  return(
    <DashboardLayout activePage="announcements">
      <PageTitle title="Announcements" subtitle="Send and manage role-based academic announcements" actionLabel={isAdmin ? "New Announcement" : undefined} onAction={isAdmin ? openAdd : undefined}/>
      {pinned.length>0&&(
        <section className="mb-7">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Pin className="h-4 w-4"/>Pinned</h2>
          <div className="space-y-3">{pinned.map(a=><AnnCard key={a.id} a={a} isPinned/>)}</div>
        </section>
      )}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground"><Megaphone className="h-4 w-4"/>All Announcements</h2>
        <div className="space-y-3">
          {rest.length===0&&<p className="py-8 text-center text-sm text-muted-foreground">No announcements yet</p>}
          {rest.map(a=><AnnCard key={a.id} a={a} isPinned={false}/>)}
        </div>
      </section>
      <Modal open={open} onClose={()=>setOpen(false)} title="New Announcement"><form onSubmit={handleAdd}>{FormFields}<SubmitBtn label="Publish"/></form></Modal>
      <Modal open={!!editA} onClose={()=>setEditA(null)} title={`Edit: ${editA?.title??""}`}><form onSubmit={handleEdit}>{FormFields}<SubmitBtn label="Save Changes"/></form></Modal>
      <ConfirmDialog open={!!deleteTarget} title="Delete Announcement" message={`Are you sure you want to delete "${deleteTarget?.title}"? This cannot be undone.`} onConfirm={handleConfirmedDelete} onCancel={()=>setDeleteTarget(null)}/>
    </DashboardLayout>
  );
}
