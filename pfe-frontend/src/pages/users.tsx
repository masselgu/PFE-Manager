import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { ConfirmDialog } from "@/components/pfe/Modal";
import {
  Shield, Trash2, Pencil, X, Check, ChevronDown, Search,
  UserCheck, UserX, BookOpen, Users, GraduationCap, Crown,
  ChevronLeft, ChevronRight, Upload,
} from "lucide-react";
import { toast } from "sonner";
import { fetchFromApi, asApiList } from "@/api";
import { useUser } from "@/context/UserContext";
import { matchesUserSearchQuery, normSearch } from "@/lib/searchMatch";
import { isAdminRole, isTeacherRole, displayResponsibilities } from "@/lib/roles";
import { notifyAcademicDataUpdated } from "@/lib/academicStats";
import type React from "react";

type WhitelistEntry = {
  id: number;
  full_name: string;
  email: string;
  code_apogee: string | null;
  role: string;
  responsibilities: string[];
  filiere: string | null;
  department: string | null;
  is_active: boolean;
};

type UserTab = "Student" | "Teacher" | "Admin";

const PAGE_SIZE = 25;

const ROLE_OPTIONS = ["Student", "Teacher", "Admin"];
/** Encadrant is implicit for every teacher — only extra management roles are stored. */
const RESPONSIBILITY_OPTIONS = ["Chef_Filiere", "Chef_Departement"];

const ROLE_COLORS: Record<string, string> = {
  Admin: "bg-destructive/15 text-destructive",
  Teacher: "bg-blue-500/15 text-blue-400",
  Student: "bg-success/15 text-success",
};

const RESP_COLORS: Record<string, string> = {
  Encadrant: "bg-purple-500/15 text-purple-400",
  Chef_Filiere: "bg-orange-500/15 text-orange-400",
  Chef_Departement: "bg-yellow-500/15 text-yellow-400",
};

const RESP_ICONS: Record<string, React.ReactNode> = {
  Encadrant: <BookOpen className="h-3 w-3" />,
  Chef_Filiere: <Users className="h-3 w-3" />,
  Chef_Departement: <Crown className="h-3 w-3" />,
};

const TAB_CONFIG: Record<UserTab, { label: string; icon: React.ElementType }> = {
  Student: { label: "Students", icon: GraduationCap },
  Teacher: { label: "Teachers", icon: BookOpen },
  Admin: { label: "Admins", icon: Shield },
};

const emptyForm = (role: UserTab = "Student"): Omit<WhitelistEntry, "id" | "is_active"> => ({
  full_name: "",
  email: "",
  code_apogee: "",
  role,
  responsibilities: [],
  filiere: "",
  department: "",
});

function PaginationBar({
  page,
  totalPages,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-3 border-t border-border/60 bg-secondary/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted-foreground">
        Showing <strong className="text-foreground">{from}–{to}</strong> of{" "}
        <strong className="text-foreground">{total}</strong>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium disabled:opacity-40 hover:bg-surface transition"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Previous
        </button>
        <span className="text-xs text-muted-foreground px-1">
          Page {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium disabled:opacity-40 hover:bg-surface transition"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function UsersPage() {
  const { profile } = useUser();
  const isAdmin = isAdminRole(profile?.role);

  const [entries, setEntries] = useState<WhitelistEntry[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<UserTab>("Student");
  const [filterFiliere, setFilterFiliere] = useState("All");
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WhitelistEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchEntries();
    fetchTeams();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [activeTab, search, filterFiliere]);

  async function fetchEntries() {
    setLoading(true);
    try {
      const data = await fetchFromApi("/auth/whitelist/");
      setEntries(asApiList(data));
    } catch {
      toast.error("Failed to load whitelist");
    } finally {
      setLoading(false);
    }
  }

  async function fetchTeams() {
    try {
      const data = await fetchFromApi("/teams/");
      setTeams(asApiList(data));
    } catch {
      /* optional */
    }
  }

  const counts = useMemo(
    () => ({
      Student: entries.filter((e) => e.role === "Student").length,
      Teacher: entries.filter((e) => e.role === "Teacher").length,
      Admin: entries.filter((e) => e.role === "Admin").length,
      active: entries.filter((e) => e.is_active).length,
    }),
    [entries]
  );

  const filieresInTab = useMemo(() => {
    const set = new Set<string>();
    entries
      .filter((e) => e.role === activeTab && e.filiere)
      .forEach((e) => set.add(e.filiere!));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [entries, activeTab]);

  const filtered = useMemo(() => {
    return entries
      .filter((e) => e.role === activeTab)
      .filter((e) => {
        if (
          !matchesUserSearchQuery(
            search,
            { full_name: e.full_name, email: e.email, code_apogee: e.code_apogee || "" },
            { allowEmail: true, allowApogee: activeTab === "Student" }
          )
        ) {
          return false;
        }
        if (filterFiliere !== "All" && activeTab === "Student") {
          return normSearch(e.filiere || "") === normSearch(filterFiliere);
        }
        if (filterFiliere !== "All" && activeTab === "Teacher") {
          return normSearch(e.filiere || "") === normSearch(filterFiliere);
        }
        return true;
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }, [entries, activeTab, search, filterFiliere]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function openEdit(e: WhitelistEntry) {
    setEditId(e.id);
    setForm({
      full_name: e.full_name,
      email: e.email,
      code_apogee: e.code_apogee || "",
      role: e.role as UserTab,
      responsibilities: e.responsibilities || [],
      filiere: e.filiere || "",
      department: e.department || "",
    });
    setShowModal(true);
  }

  async function handleSave() {
    if (!form.full_name || !form.email || !form.role) {
      toast.error("Full name, email, and role are required.");
      return;
    }
    setSaving(true);
    try {
      if (editId !== null) {
        await fetchFromApi(`/auth/whitelist/${editId}/`, {
          method: "PUT",
          body: JSON.stringify({
            ...form,
            filieres: form.filiere ? [form.filiere] : [],
          }),
        });
        setEntries((prev) => prev.map((e) => (e.id === editId ? { ...e, ...form, is_active: e.is_active } : e)));
        toast.success(`${form.full_name} updated successfully.`);
      } else {
        await fetchFromApi("/auth/whitelist/", {
          method: "POST",
          body: JSON.stringify({
            ...form,
            is_active: true,
            filieres: form.filiere ? [form.filiere] : [],
          }),
        });
        await fetchEntries();
        toast.success(`${form.full_name} added to whitelist.`);
        setActiveTab(form.role as UserTab);
      }
      setShowModal(false);
      notifyAcademicDataUpdated();
    } catch (err: any) {
      toast.error(err.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetchFromApi(`/auth/whitelist/${deleteTarget.id}/`, { method: "DELETE" });
      setEntries((prev) => prev.filter((e) => e.id !== deleteTarget.id));
      toast.success(`${deleteTarget.full_name} removed from the whitelist.`);
      notifyAcademicDataUpdated();
      setDeleteTarget(null);
    } catch (err: any) {
      toast.error(err.message || "Delete failed.");
    } finally {
      setDeleting(false);
    }
  }

  async function toggleActive(entry: WhitelistEntry) {
    try {
      await fetchFromApi(`/auth/whitelist/${entry.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...entry, is_active: !entry.is_active }),
      });
      setEntries((prev) =>
        prev.map((e) => (e.id === entry.id ? { ...e, is_active: !e.is_active } : e))
      );
      toast.success(`${entry.full_name} is now ${!entry.is_active ? "active" : "deactivated"}.`);
      notifyAcademicDataUpdated();
    } catch (err: any) {
      toast.error(err.message || "Update failed.");
    }
  }

  function toggleResponsibility(resp: string) {
    setForm((prev) => ({
      ...prev,
      responsibilities: prev.responsibilities.includes(resp)
        ? prev.responsibilities.filter((r) => r !== resp)
        : [...prev.responsibilities, resp],
    }));
  }

  function renderRow(entry: WhitelistEntry) {
    return (
      <tr key={entry.id} className="transition-colors hover:bg-secondary/20">
        <td className="px-4 py-3 font-medium">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold uppercase">
              {entry.full_name.charAt(0)}
            </div>
            <span className="truncate">{entry.full_name}</span>
          </div>
        </td>
        {activeTab === "Student" && (
          <td className="px-4 py-3 text-muted-foreground text-xs font-mono whitespace-nowrap">
            {entry.code_apogee || <span className="opacity-30">—</span>}
          </td>
        )}
        <td className="px-4 py-3 text-muted-foreground text-xs max-w-[200px] truncate">{entry.email}</td>
        {activeTab === "Teacher" && (
          <td className="px-4 py-3">
            <div className="flex flex-wrap gap-1 max-w-[220px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-400">
                <BookOpen className="h-3 w-3" /> Encadrant
              </span>
              {displayResponsibilities(entry.responsibilities).map((r) => (
                <span
                  key={r}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${RESP_COLORS[r] || "bg-secondary"}`}
                >
                  {RESP_ICONS[r]} {r.replace("_", " ")}
                </span>
              ))}
            </div>
          </td>
        )}
        {activeTab !== "Admin" && (
          <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
            {entry.filiere || <span className="opacity-30">—</span>}
          </td>
        )}
        <td className="px-4 py-3">
          {entry.is_active ? (
            <span className="flex w-fit items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-medium text-success">
              <UserCheck className="h-3 w-3" /> Active
            </span>
          ) : (
            <span className="flex w-fit items-center gap-1 rounded-full bg-destructive/15 px-2 py-0.5 text-[10px] font-medium text-destructive">
              <UserX className="h-3 w-3" /> Revoked
            </span>
          )}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => openEdit(entry)}
              title="Edit"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleActive(entry)}
              title={entry.is_active ? "Revoke access" : "Restore access"}
              className={`rounded-md p-1.5 transition-colors ${entry.is_active ? "text-warning hover:bg-warning/10" : "text-success hover:bg-success/10"}`}
            >
              {entry.is_active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(entry)}
              title="Remove user"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </td>
      </tr>
    );
  }

  const colSpan =
    activeTab === "Student" ? 6 : activeTab === "Teacher" ? 6 : 4;

  if (!isAdmin) {
    return (
      <DashboardLayout activePage="users">
        <div className="flex h-[50vh] flex-col items-center justify-center text-center">
          <Shield className="h-12 w-12 text-destructive mb-4" />
          <h2 className="text-xl font-bold">Access Denied</h2>
          <p className="text-muted-foreground mt-2">Only administrators can manage the user whitelist.</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout activePage="users">
      <PageTitle
        title="Users"
        subtitle="Manage who can register — students and teachers are listed separately with pagination"
      />

      {/* Summary */}
      <div className="mb-5 flex flex-wrap gap-2">
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
          Total: <strong className="text-foreground">{entries.length}</strong>
        </span>
        <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-medium text-success">
          Students: <strong>{counts.Student}</strong>
        </span>
        <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-400">
          Teachers: <strong>{counts.Teacher}</strong>
        </span>
        <span className="rounded-full bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive">
          Admins: <strong>{counts.Admin}</strong>
        </span>
        <Link
          to="/admin"
          className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-chart-3/40 bg-chart-3/10 px-3 py-1 text-xs font-semibold text-chart-3 hover:bg-chart-3/20 transition"
        >
          <Upload className="h-3 w-3" /> Bulk import (CSV) in Admin Panel
        </Link>
      </div>

      {/* Role tabs */}
      <div className="mb-4 flex flex-wrap gap-1 rounded-xl border border-border/60 bg-dashboard-card p-1">
        {(Object.keys(TAB_CONFIG) as UserTab[]).map((tab) => {
          const Icon = TAB_CONFIG[tab].icon;
          const active = activeTab === tab;
          const count = counts[tab];
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex flex-1 min-w-[100px] items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-surface hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {TAB_CONFIG[tab].label}
              <span
                className={`rounded-full px-1.5 text-[10px] font-bold ${
                  active ? "bg-white/20" : "bg-muted text-muted-foreground"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder={
                activeTab === "Student"
                  ? "Search name, email, or Apogée…"
                  : "Search name or email…"
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full min-w-[200px] rounded-lg border border-border bg-secondary/50 pl-9 pr-3 text-sm outline-none focus:ring-1 focus:ring-border sm:w-64"
            />
          </div>

          {activeTab !== "Admin" && filieresInTab.length > 0 && (
            <div className="relative">
              <select
                value={filterFiliere}
                onChange={(e) => setFilterFiliere(e.target.value)}
                className="h-9 rounded-lg border border-border bg-secondary/50 px-3 pr-8 text-sm outline-none appearance-none focus:ring-1 focus:ring-border"
              >
                <option value="All">All filières</option>
                {filieresInTab.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>
          )}
        </div>

      </div>

      {/* Table */}
      <div className="rounded-xl border border-border/60 bg-dashboard-card overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-10 text-center text-muted-foreground">Loading users…</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-secondary/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    {activeTab === "Student" && (
                      <th className="px-4 py-3 font-medium">Apogée</th>
                    )}
                    <th className="px-4 py-3 font-medium">Email</th>
                    {activeTab === "Teacher" && (
                      <th className="px-4 py-3 font-medium">Responsibilities</th>
                    )}
                    {activeTab !== "Admin" && (
                      <th className="px-4 py-3 font-medium">Filière</th>
                    )}
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {pageItems.length === 0 && (
                    <tr>
                      <td colSpan={colSpan} className="px-4 py-12 text-center text-muted-foreground">
                        No {TAB_CONFIG[activeTab].label.toLowerCase()} match your filters.
                      </td>
                    </tr>
                  )}
                  {pageItems.map(renderRow)}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={safePage}
              totalPages={totalPages}
              total={filtered.length}
              pageSize={PAGE_SIZE}
              onPage={setPage}
            />
          </>
        )}
      </div>

      {/* Encadrant assignments — teachers tab only */}
      {activeTab === "Teacher" && (() => {
        const assignedNames = [...new Set(
          teams.map((t: any) => t.encadrant || t.supervisor).filter(Boolean)
        )] as string[];

        const allTeachers = entries.filter((e) => isTeacherRole(e.role));
        const allEncadrantNames = [
          ...new Set([...assignedNames, ...allTeachers.map((e) => e.full_name)]),
        ];

        if (allEncadrantNames.length === 0) return null;

        return (
          <div className="mt-8">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-foreground">
              <BookOpen className="h-4 w-4 text-purple-400" /> Teachers — team assignments
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {allEncadrantNames.map((name) => {
                const wlEntry = allTeachers.find((e) => e.full_name === name);
                const myTeams = teams.filter(
                  (t: any) => t.encadrant === name || t.supervisor === name
                );
                return (
                  <div
                    key={name}
                    className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm"
                  >
                    <div className="mb-3 flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-500/15 text-xs font-bold uppercase text-purple-400">
                        {name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {wlEntry?.filiere || "All filières"}
                        </p>
                      </div>
                      <span className="ml-auto shrink-0 rounded-full bg-chart-3/15 px-2 py-0.5 text-xs font-semibold text-chart-3">
                        {myTeams.length} team{myTeams.length !== 1 ? "s" : ""}
                      </span>
                    </div>
                    {myTeams.length === 0 ? (
                      <p className="py-2 text-center text-xs italic text-muted-foreground">
                        No teams assigned yet
                      </p>
                    ) : (
                      <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                        {myTeams.map((t: any) => (
                          <li
                            key={t.id}
                            className="flex items-center justify-between rounded-lg bg-surface/60 px-3 py-2 text-xs"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <GraduationCap className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                              <span className="font-medium truncate">{t.name}</span>
                            </span>
                            <span className="text-muted-foreground shrink-0 ml-2">{t.filiere}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="font-semibold text-base">
                {editId !== null ? "Edit user" : `Add ${TAB_CONFIG[activeTab].label.slice(0, -1)}`}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-wider text-muted-foreground">Full Name *</label>
                <input
                  type="text"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="Mohammed Benali"
                  className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-border"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-wider text-muted-foreground">Email *</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  disabled={editId !== null}
                  placeholder="user@university.ma"
                  className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-border disabled:opacity-50"
                />
                {editId !== null && (
                  <p className="text-xs text-muted-foreground">Email cannot be changed after creation.</p>
                )}
              </div>

              {form.role === "Student" && (
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider text-muted-foreground">Code Apogée *</label>
                  <input
                    type="text"
                    value={form.code_apogee || ""}
                    onChange={(e) => setForm({ ...form, code_apogee: e.target.value })}
                    placeholder="APO-2024-001"
                    className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm font-mono outline-none focus:ring-1 focus:ring-border"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-wider text-muted-foreground">Role *</label>
                <div className="flex gap-2">
                  {ROLE_OPTIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setForm({ ...form, role: r, responsibilities: [] })}
                      className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-colors ${
                        form.role === r
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-secondary/50 text-muted-foreground hover:bg-secondary"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {form.role === "Teacher" && (
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider text-muted-foreground">Extra responsibilities</label>
                  <p className="text-[11px] text-muted-foreground">
                    Every teacher is an encadrant by default. Add chef filière or chef département if needed.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {RESPONSIBILITY_OPTIONS.map((resp) => (
                      <button
                        key={resp}
                        type="button"
                        onClick={() => toggleResponsibility(resp)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          form.responsibilities.includes(resp)
                            ? `${RESP_COLORS[resp]} border-transparent`
                            : "border-border text-muted-foreground hover:bg-secondary"
                        }`}
                      >
                        {form.responsibilities.includes(resp) && <Check className="h-3 w-3" />}
                        {resp.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider text-muted-foreground">Filière</label>
                  <input
                    type="text"
                    value={form.filiere || ""}
                    onChange={(e) => setForm({ ...form, filiere: e.target.value })}
                    placeholder="Génie Informatique"
                    className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-border"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider text-muted-foreground">Département</label>
                  <input
                    type="text"
                    value={form.department || ""}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="Informatique"
                    className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-border"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:bg-foreground/90 transition-colors disabled:opacity-60"
              >
                {saving ? "Saving..." : (
                  <>
                    <Check className="h-4 w-4" /> {editId !== null ? "Save Changes" : "Add User"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Remove User"
        message={
          deleteTarget
            ? `Are you sure you want to remove ${deleteTarget.full_name} (${deleteTarget.role}) from the whitelist? They will lose access to the platform.`
            : ""
        }
        confirmLabel={deleting ? "Removing…" : "Remove"}
        confirmStyle="danger"
        onConfirm={confirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
