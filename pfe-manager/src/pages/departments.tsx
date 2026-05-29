import { useState, useEffect } from "react";
import { fetchFromApi, asApiList } from "@/api";
import { Building2, BookOpen, ChevronRight, FileText, Users, Pencil, Trash2 } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { isAdminRole, isTeacherRole } from "@/lib/roles";

type Dept = {
  id: number;
  name: string;
  head: string;
  filieres?: number;
  teams?: number;
  teachers?: number;
  accentBorder?: string;
  accentBg?: string;
  iconColor?: string;
  iconBg?: string;
};

function deptAccent(dept: Dept, index: number) {
  const fallback = ACCENTS[index % ACCENTS.length];
  return {
    accentBorder: dept.accentBorder || fallback.accentBorder,
    accentBg: dept.accentBg || fallback.accentBg,
    iconColor: dept.iconColor || fallback.iconColor,
    iconBg: dept.iconBg || fallback.iconBg,
  };
}

function isTeacherUser(u: { role?: string }) {
  return isTeacherRole(u.role);
}
const ACCENTS = [
  { accentBorder: "border-chart-3/30", accentBg: "bg-chart-3/5", iconColor: "text-chart-3", iconBg: "bg-chart-3/15" },
  { accentBorder: "border-chart-4/30", accentBg: "bg-chart-4/5", iconColor: "text-chart-4", iconBg: "bg-chart-4/15" },
  { accentBorder: "border-success/30", accentBg: "bg-success/5", iconColor: "text-success", iconBg: "bg-success/15" },
  { accentBorder: "border-warning/30", accentBg: "bg-warning/5", iconColor: "text-warning", iconBg: "bg-warning/15" },
];

const statAccents = [
  { label: "Departments", icon: Building2, color: "text-chart-3", bg: "bg-chart-3/15" },
  { label: "Filières", icon: BookOpen, color: "text-chart-4", bg: "bg-chart-4/15" },
  { label: "Teachers", icon: Users, color: "text-success", bg: "bg-success/15" },
  { label: "Active Topics", icon: FileText, color: "text-warning", bg: "bg-warning/15" },
];

export default function DepartmentsPage() {
  const { profile } = useUser();
  const isAdmin = isAdminRole(profile?.role);
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [allFilieres, setAllFilieres] = useState<any[]>([]);
  const [allTeams, setAllTeams] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [allTopics, setAllTopics] = useState<any[]>([]);
  const [detail, setDetail] = useState<Dept | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editDept, setEditDept] = useState<Dept | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Dept | null>(null);
  const [form, setForm] = useState({ name: "", head: "", desc: "" });

  useEffect(() => {
    fetchFromApi("/departments/")
      .then((d) => setDepartments(asApiList<Dept>(d)))
      .catch(() => toast.error("Failed to fetch departments"));
    fetchFromApi("/filieres/").then((d) => setAllFilieres(asApiList(d))).catch(() => {});
    fetchFromApi("/teams/").then((d) => setAllTeams(asApiList(d))).catch(() => {});
    fetchFromApi("/auth/users/").then((d) => setAllUsers(asApiList(d))).catch(() => {});
    fetchFromApi("/topics/").then((d) => setAllTopics(asApiList(d))).catch(() => {});
  }, []);

  const normStr = (s: string) => (s || "").normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const totalFilieres = allFilieres.length;
  const totalTeachers = allUsers.filter(isTeacherUser).length;
  const activeTopicsCount = allTopics.filter(t => t.status === "Approved" || t.status === "Accepted").length;
  const totals = {
    Departments: departments.length,
    "Filières": totalFilieres,
    Teachers: totalTeachers,
    "Active Topics": activeTopicsCount
  };

  function openAdd() { setForm({ name: "", head: "", desc: "" }); setAddOpen(true); }
  function openEdit(d: Dept) {
    setForm({ name: d.name, head: (d.head || "").replace(/^Prof\.\s*/i, ""), desc: "" });
    setEditDept(d);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const accent = ACCENTS[departments.length % ACCENTS.length];
    try {
      const newDept = await fetchFromApi("/departments/", {
        method: "POST",
        body: JSON.stringify({ name: form.name, head: `Prof. ${form.head}`, filieres: 0, teams: 0, teachers: 0, ...accent })
      });
      setDepartments(p => [...p, newDept]);
      toast.success(`Department "${form.name}" added`);
      setAddOpen(false); setForm({ name: "", head: "", desc: "" });
    } catch (err) { toast.error("Failed to add department"); }
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editDept) return;
    try {
      const updated = await fetchFromApi(`/departments/${editDept.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...editDept, name: form.name, head: `Prof. ${form.head}` })
      });
      setDepartments(p => p.map(d => d.id === editDept.id ? updated : d));
      toast.success("Department updated");
      setEditDept(null);
    } catch (err) { toast.error("Failed to update department"); }
  }

  async function handleConfirmedDelete() {
    if (!deleteTarget) return;
    try {
      await fetchFromApi(`/departments/${deleteTarget.id}/`, { method: "DELETE" });
      setDepartments(p => p.filter(d => d.id !== deleteTarget.id));
      toast.success(`Department "${deleteTarget.name}" deleted`);
      setDeleteTarget(null);
    } catch (err) { toast.error("Failed to delete department"); }
  }

  const FormFields = (<>
    <Field label="Department Name" id="dept-name"><input id="dept-name" className={inputCls} placeholder="e.g. Informatique" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required /></Field>
    <Field label="Department Head" id="dept-head"><input id="dept-head" className={inputCls} placeholder="e.g. Mohammed Alami" value={form.head} onChange={e => setForm(f => ({ ...f, head: e.target.value }))} required /></Field>
    <Field label="Description (optional)" id="dept-desc"><textarea id="dept-desc" className={inputCls} rows={2} value={form.desc} onChange={e => setForm(f => ({ ...f, desc: e.target.value }))} /></Field>
  </>);

  return (
    <DashboardLayout activePage="departments">
      <PageTitle title="Departments" subtitle="Manage academic departments and their programs" actionLabel={isAdmin ? "Add Department" : undefined} onAction={isAdmin ? openAdd : undefined} />

      <section className="mb-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Department stats">
        {statAccents.map(s => (
          <article key={s.label} className="flex items-center gap-4 rounded-xl border border-border/60 bg-dashboard-card p-4 shadow-sm">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${s.bg}`}><s.icon className={`h-5 w-5 ${s.color}`} /></div>
            <div><p className="text-2xl font-bold">{totals[s.label as keyof typeof totals]}</p><p className="mt-0.5 text-sm text-muted-foreground">{s.label}</p></div>
          </article>
        ))}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {departments.length === 0 && (
          <p className="col-span-full py-12 text-center text-sm text-muted-foreground">No departments yet</p>
        )}
        {departments.map((dept, idx) => {
          const accent = deptAccent(dept, idx);
          return (
          <article key={dept.id} className={`rounded-xl border bg-dashboard-card p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-elegant ${accent.accentBorder} ${accent.accentBg}`}>
            <div className="mb-5 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent.iconBg}`}><Building2 className={`h-5 w-5 ${accent.iconColor}`} /></div>
                <div><h2 className="font-body text-base font-bold">{dept.name}</h2><p className="text-xs text-muted-foreground">{dept.head || "—"}</p></div>
              </div>
              <span className="shrink-0 rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">Active</span>
            </div>
            <div className="grid grid-cols-3 divide-x divide-border/40 rounded-lg bg-surface/50 py-3">
              {(() => {
                const dFils = allFilieres.filter(f => normStr(f.department) === normStr(dept.name));
                const dTeams = allTeams.filter(t => dFils.some(f => normStr(f.name) === normStr(t.filiere)));
                const dTeachers = allUsers.filter(
                  (u) => isTeacherUser(u) && normStr(u.department) === normStr(dept.name)
                );
                return (<>
                  <div className="text-center"><p className="text-lg font-bold">{dFils.length}</p><p className="text-xs text-muted-foreground">Filières</p></div>
                  <div className="text-center"><p className="text-lg font-bold">{dTeams.length}</p><p className="text-xs text-muted-foreground">Teams</p></div>
                  <div className="text-center"><p className="text-lg font-bold">{dTeachers.length}</p><p className="text-xs text-muted-foreground">Encadrants</p></div>
                </>);
              })()}
            </div>
            <div className="mt-4 flex gap-2">
              <button className="flex flex-1 items-center justify-between rounded-lg border border-border/50 px-3 py-2 text-sm text-muted-foreground transition hover:bg-surface hover:text-foreground" type="button" onClick={() => setDetail(dept)}>
                <span>View details</span><ChevronRight className="h-4 w-4" />
              </button>
              {isAdmin && (
                <>
                  <button type="button" onClick={() => openEdit(dept)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-border/50 text-muted-foreground transition hover:bg-chart-3/15 hover:text-chart-3" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setDeleteTarget(dept)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-border/50 text-muted-foreground transition hover:bg-destructive/15 hover:text-destructive" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                </>
              )}
            </div>
          </article>
          );
        })}
      </section>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Department"><form onSubmit={handleAdd}>{FormFields}<SubmitBtn label="Add Department" /></form></Modal>
      <Modal open={!!editDept} onClose={() => setEditDept(null)} title={`Edit: ${editDept?.name ?? ""}`}><form onSubmit={handleEdit}>{FormFields}<SubmitBtn label="Save Changes" /></form></Modal>
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.name ?? ""}>
        {detail && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border/60 bg-surface p-4"><p className="mb-1 text-xs text-muted-foreground">Head</p><p className="font-semibold">{detail.head || "—"}</p></div>
            <div className="grid grid-cols-3 gap-3">
              {(() => {
                const dFils = allFilieres.filter(f => normStr(f.department) === normStr(detail.name));
                const dTeams = allTeams.filter(t => dFils.some(f => normStr(f.name) === normStr(t.filiere)));
                const dTeachers = allUsers.filter(
                  (u) => isTeacherUser(u) && normStr(u.department) === normStr(detail.name)
                );
                return [["Filières", dFils.length],["Teams", dTeams.length],["Encadrants", dTeachers.length]].map(([l,v]) => (
                  <div key={String(l)} className="rounded-xl border border-border/60 bg-surface p-3 text-center"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-muted-foreground">{l}</p></div>
                ));
              })()}
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Department"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`}
        onConfirm={handleConfirmedDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
