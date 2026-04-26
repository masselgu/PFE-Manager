import { useState, useEffect } from "react";
import { fetchFromApi } from "@/api";
import { BookOpen, Building2, FileText, Users, Pencil, Trash2 } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";

type Filiere = { id:number; name:string; code:string; department:string; teachers:number; teams:number; topics:number; topicsApproved:number; accent:string; border:string; };
const ACCENTS = [
  {accent:"bg-chart-3/15 text-chart-3",border:"border-chart-3/30"},
  {accent:"bg-chart-4/15 text-chart-4",border:"border-chart-4/30"},
  {accent:"bg-warning/15 text-warning", border:"border-warning/30"},
  {accent:"bg-success/15 text-success", border:"border-success/30"},
  {accent:"bg-chart-1/15 text-chart-1",border:"border-chart-1/30"},
];

const depts = ["Informatique","Mathématiques Appliquées","Électronique & Systèmes"];

export default function FilieresPage() {
  const { profile } = useUser();
  const isAdmin = profile?.role === "Admin" || profile?.role === "Administrator";
  const [filieres, setFilieres] = useState<Filiere[]>([]);
  const [open, setOpen] = useState(false);
  const [editF, setEditF] = useState<Filiere|null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Filiere|null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [dept, setDept] = useState(depts[0]);

  useEffect(() => {
    fetchFromApi("/filieres/").then(setFilieres).catch(err => toast.error("Failed to fetch filieres"));
  }, []);

  function openAdd() { setName(""); setCode(""); setDept(depts[0]); setOpen(true); }
  function openEdit(f:Filiere) { setName(f.name); setCode(f.code); setDept(f.department); setEditF(f); }

  async function handleAdd(e:React.FormEvent) {
    e.preventDefault();
    try {
      const newFiliere = await fetchFromApi("/filieres/", {
        method: "POST",
        body: JSON.stringify({ name, code: code.toUpperCase(), department: dept, teachers: 0, teams: 0, topics: 0, topicsApproved: 0 })
      });
      setFilieres(p => [...p, newFiliere]);
      toast.success(`Filière "${name}" added`); setOpen(false);
    } catch(err) { toast.error("Failed to add filiere"); }
  }

  async function handleEdit(e:React.FormEvent) {
    e.preventDefault();
    if(!editF) return;
    try {
      const updated = await fetchFromApi(`/filieres/${editF.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...editF, name, code: code.toUpperCase(), department: dept })
      });
      setFilieres(p => p.map(f => f.id === editF.id ? updated : f));
      toast.success("Filière updated"); setEditF(null);
    } catch(err) { toast.error("Failed to update filiere"); }
  }

  async function handleConfirmedDelete() {
    if(!deleteTarget) return;
    try {
      await fetchFromApi(`/filieres/${deleteTarget.id}/`, { method: "DELETE" });
      setFilieres(p => p.filter(f => f.id !== deleteTarget.id));
      toast.success(`"${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
    } catch(err) { toast.error("Failed to delete filiere"); }
  }

  const FormFields = (<>
    <Field label="Program Name" id="fil-name"><input id="fil-name" className={inputCls} placeholder="e.g. Génie Informatique" value={name} onChange={e=>setName(e.target.value)} required /></Field>
    <Field label="Code" id="fil-code"><input id="fil-code" className={inputCls} placeholder="e.g. GI" value={code} onChange={e=>setCode(e.target.value)} required maxLength={4}/></Field>
    <Field label="Department" id="fil-dept"><select id="fil-dept" className={inputCls} value={dept} onChange={e=>setDept(e.target.value)}>{depts.map(d=><option key={d}>{d}</option>)}</select></Field>
  </>);

  return (
    <DashboardLayout activePage="filieres">
      <PageTitle title="Filières" subtitle="Manage academic programs" actionLabel={isAdmin ? "Add Filière" : undefined} onAction={isAdmin ? openAdd : undefined}/>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filieres.map(f=>{
          const pct = f.topics>0?Math.round((f.topicsApproved/f.topics)*100):0;
          return (
            <article key={f.id} className={`rounded-xl border bg-dashboard-card p-5 shadow-sm ${f.border}`}>
              <div className="mb-4 flex items-start gap-3">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${f.accent}`}>{f.code}</div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-body text-base font-bold text-dashboard-foreground">{f.name}</h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-surface px-2 py-0.5 text-xs text-muted-foreground"><Building2 className="h-3 w-3"/>{f.department}</span>
                </div>
              </div>
              <div className="mb-4 grid grid-cols-3 divide-x divide-border/40 rounded-lg bg-surface/50 py-3 text-center text-xs">
                <div><p className="font-bold text-sm">{f.teachers}</p><p className="text-muted-foreground">Teachers</p></div>
                <div><p className="font-bold text-sm">{f.teams}</p><p className="text-muted-foreground">Teams</p></div>
                <div><p className="font-bold text-sm">{f.topics}</p><p className="text-muted-foreground">Topics</p></div>
              </div>
              <div className="mb-4">
                <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>Approved</span><span>{f.topicsApproved}/{f.topics}</span></div>
                <div className="h-1.5 rounded-full bg-secondary"><div className="h-full rounded-full bg-success" style={{width:`${pct}%`}}/></div>
              </div>
              {isAdmin && (
                <div className="flex gap-2">
                  <button type="button" onClick={()=>openEdit(f)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-chart-3/15 hover:text-chart-3 transition"><Pencil className="h-3.5 w-3.5"/>Edit</button>
                  <button type="button" onClick={()=>setDeleteTarget(f)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition"><Trash2 className="h-3.5 w-3.5"/>Delete</button>
                </div>
              )}
            </article>
          );
        })}
      </section>
      <Modal open={open} onClose={()=>setOpen(false)} title="Add Filière"><form onSubmit={handleAdd}>{FormFields}<SubmitBtn label="Add Filière"/></form></Modal>
      <Modal open={!!editF} onClose={()=>setEditF(null)} title={`Edit: ${editF?.name??""}`}><form onSubmit={handleEdit}>{FormFields}<SubmitBtn label="Save Changes"/></form></Modal>
      <ConfirmDialog open={!!deleteTarget} title="Delete Filière" message={`Are you sure you want to delete "${deleteTarget?.name}"? This cannot be undone.`} onConfirm={handleConfirmedDelete} onCancel={()=>setDeleteTarget(null)}/>
    </DashboardLayout>
  );
}
