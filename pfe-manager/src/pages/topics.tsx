import { useState, useEffect } from "react";
import { fetchFromApi } from "@/api";
import { CheckCircle2, FileText, Lock, Users, Pencil, Trash2 } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";

type TopicStatus="Proposed"|"Under Review"|"Approved"|"Locked";
const SC:Record<TopicStatus,{bg:string;text:string;icon:React.ElementType}>={
  "Proposed":    {bg:"bg-warning/15", text:"text-warning",         icon:FileText},
  "Under Review":{bg:"bg-chart-4/15", text:"text-chart-4",         icon:FileText},
  "Approved":    {bg:"bg-success/15", text:"text-success",          icon:CheckCircle2},
  "Locked":      {bg:"bg-muted",      text:"text-muted-foreground", icon:Lock},
};
type Topic={id:number;title:string;description:string;proposer:string;proposerType:"Teacher"|"Student";filiere:string;status:TopicStatus;assignedTeam:string|null;};

const filieres=["Génie Informatique","Intelligence Artificielle","Réseaux & Systèmes","Mathématiques & Modélisation","Statistiques & Data","Systèmes Embarqués"];
type Filter="All"|TopicStatus;

import { useUser } from "@/context/UserContext";

export default function TopicsPage(){
  const { profile } = useUser();
  const isAdmin = profile?.role === "Admin" || profile?.role === "Administrator";

  const [topics,setTopics]=useState<Topic[]>([]);
  const [filter,setFilter]=useState<Filter>("All");
  const [open,setOpen]=useState(false);
  const [editT,setEditT]=useState<Topic|null>(null);
  const [deleteTarget,setDeleteTarget]=useState<Topic|null>(null);
  const [title,setTitle]=useState("");
  const [desc,setDesc]=useState("");
  const [fil,setFil]=useState(filieres[0]);
  const [pType,setPType]=useState<"Teacher"|"Student">("Teacher");
  const [tStatus,setTStatus]=useState<TopicStatus>("Proposed");
  const [filterFiliere, setFilterFiliere] = useState("All");

  const topicsByFiliere = filterFiliere === "All" ? topics : topics.filter(t => t.filiere === filterFiliere);
  const visible = filter === "All" ? topicsByFiliere : topicsByFiliere.filter(t => t.status === filter);
  const counts:Record<Filter,number>={All:topicsByFiliere.length,Proposed:topicsByFiliere.filter(t=>t.status==="Proposed").length,"Under Review":topicsByFiliere.filter(t=>t.status==="Under Review").length,Approved:topicsByFiliere.filter(t=>t.status==="Approved").length,Locked:topicsByFiliere.filter(t=>t.status==="Locked").length};

  useEffect(() => {
    fetchFromApi("/topics/").then(setTopics).catch(err => toast.error("Failed to fetch topics"));
  }, []);

  function openAdd(){setTitle("");setDesc("");setFil(filieres[0]);setPType("Teacher");setTStatus("Proposed");setOpen(true);}
  function openEdit(t:Topic){setTitle(t.title);setDesc(t.description);setFil(t.filiere);setPType(t.proposerType);setTStatus(t.status);setEditT(t);}
  
  async function handleAdd(e:React.FormEvent){
    e.preventDefault();
    try {
      const newTopic = await fetchFromApi("/topics/", {
        method: "POST",
        body: JSON.stringify({ title, description: desc, proposer: pType==="Teacher"?"Prof. New":"New Team", proposerType: pType, filiere: fil, status: tStatus, assignedTeam: null })
      });
      setTopics(p => [...p, newTopic]);
      toast.success(`"${title}" added`);
      setOpen(false);
    } catch(err) { toast.error("Failed to add topic"); }
  }

  async function handleEdit(e:React.FormEvent){
    e.preventDefault();
    if(!editT) return;
    try {
      const updated = await fetchFromApi(`/topics/${editT.id}/`, {
        method: "PUT",
        body: JSON.stringify({ title, description: desc, proposer: editT.proposer, proposerType: pType, filiere: fil, status: tStatus, assignedTeam: editT.assignedTeam })
      });
      setTopics(p => p.map(t => t.id === editT.id ? updated : t));
      toast.success("Topic updated");
      setEditT(null);
    } catch(err) { toast.error("Failed to update topic"); }
  }

  async function handleConfirmedDelete(){
    if(!deleteTarget) return;
    try {
      await fetchFromApi(`/topics/${deleteTarget.id}/`, { method: "DELETE" });
      setTopics(p => p.filter(t => t.id !== deleteTarget.id));
      toast.success(`"${deleteTarget.title}" deleted`);
      setDeleteTarget(null);
    } catch(err) { toast.error("Failed to delete topic"); }
  }

  const FormFields=(<>
    <Field label="Title" id="top-title"><input id="top-title" className={inputCls} value={title} onChange={e=>setTitle(e.target.value)} required /></Field>
    <Field label="Description" id="top-desc"><textarea id="top-desc" className={inputCls} rows={3} value={desc} onChange={e=>setDesc(e.target.value)} required /></Field>
    <div className="grid grid-cols-2 gap-4">
      <Field label="Filière" id="top-fil"><select id="top-fil" className={inputCls} value={fil} onChange={e=>setFil(e.target.value)}>{filieres.map(f=><option key={f}>{f}</option>)}</select></Field>
      <Field label="Proposer" id="top-pt"><select id="top-pt" className={inputCls} value={pType} onChange={e=>setPType(e.target.value as "Teacher"|"Student")}><option>Teacher</option><option>Student</option></select></Field>
    </div>
    <Field label="Status" id="top-st"><select id="top-st" className={inputCls} value={tStatus} onChange={e=>setTStatus(e.target.value as TopicStatus)}>{(Object.keys(SC) as TopicStatus[]).map(s=><option key={s}>{s}</option>)}</select></Field>
  </>);

  return(
    <DashboardLayout activePage="topics">
      <PageTitle title="Topics" subtitle="Manage PFE topic proposals" actionLabel="Add Topic" onAction={openAdd}/>
      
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

      <nav className="mb-7 flex flex-wrap gap-2">
        {(Object.keys(counts) as Filter[]).map(label=>(
          <button key={label} type="button" onClick={()=>setFilter(label)} className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition ${filter===label?"border-primary bg-primary text-primary-foreground":"border-border bg-surface text-muted-foreground hover:text-foreground"}`}>
            {label}<span className="rounded-full bg-white/10 px-1.5 text-xs">{counts[label]}</span>
          </button>
        ))}
      </nav>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map(topic=>{
          const cfg=SC[topic.status];const Icon=cfg.icon;
          return(
            <article key={topic.id} className="flex flex-col rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.bg} ${cfg.text}`}><Icon className="h-3 w-3"/>{topic.status}</span>
                <span className={`rounded-full border border-border/50 px-2.5 py-0.5 text-xs ${topic.proposerType==="Teacher"?"text-chart-3":"text-chart-4"}`}>{topic.proposerType}</span>
              </div>
              <h2 className="font-body mb-1.5 text-base font-bold">{topic.title}</h2>
              <p className="mb-4 flex-1 text-sm text-muted-foreground">{topic.description}</p>
              <div className="mb-3 space-y-2 border-t border-border/40 pt-3">
                <div className="flex justify-between text-xs text-muted-foreground"><span>{topic.filiere}</span><span>{topic.proposer}</span></div>
                <div className="flex items-center gap-2 rounded-md bg-surface/60 px-2.5 py-1.5"><Users className="h-3.5 w-3.5 text-muted-foreground"/>{topic.assignedTeam?<span className="text-xs">{topic.assignedTeam}</span>:<span className="text-xs italic text-muted-foreground">No team</span>}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={()=>openEdit(topic)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-chart-3/15 hover:text-chart-3 transition"><Pencil className="h-3.5 w-3.5"/>Edit</button>
                {isAdmin && (
                  <button type="button" onClick={()=>setDeleteTarget(topic)} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border/50 py-1.5 text-xs text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition"><Trash2 className="h-3.5 w-3.5"/>Delete</button>
                )}
              </div>
            </article>
          );
        })}
        {visible.length===0&&<p className="col-span-3 py-16 text-center text-muted-foreground">No topics with status "{filter}"</p>}
      </section>
      <Modal open={open} onClose={()=>setOpen(false)} title="Add Topic"><form onSubmit={handleAdd}>{FormFields}<SubmitBtn label="Submit Topic"/></form></Modal>
      <Modal open={!!editT} onClose={()=>setEditT(null)} title={`Edit: ${editT?.title??""}`}><form onSubmit={handleEdit}>{FormFields}<SubmitBtn label="Save Changes"/></form></Modal>
      <ConfirmDialog open={!!deleteTarget} title="Delete Topic" message={`Are you sure you want to delete "${deleteTarget?.title}"? This cannot be undone.`} onConfirm={handleConfirmedDelete} onCancel={()=>setDeleteTarget(null)}/>
    </DashboardLayout>
  );
}
