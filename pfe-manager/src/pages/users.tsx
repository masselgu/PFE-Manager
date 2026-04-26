import { useState, useEffect } from "react";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import {
  Shield, Plus, Trash2, Pencil, X, Check, ChevronDown, Search,
  UserCheck, UserX, BookOpen, Users, GraduationCap, Crown
} from "lucide-react";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { useUser } from "@/context/UserContext";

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

const ROLE_OPTIONS = ["Student", "Teacher", "Admin"];
const RESPONSIBILITY_OPTIONS = ["Encadrant", "Chef_Filiere", "Chef_Departement"];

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

const emptyForm = (): Omit<WhitelistEntry, "id" | "is_active"> => ({
  full_name: "",
  email: "",
  code_apogee: "",
  role: "Student",
  responsibilities: [],
  filiere: "",
  department: "",
});

export default function UsersPage() {
  const { profile } = useUser();
  const isAdmin = profile?.role === "Admin";

  const [entries, setEntries] = useState<WhitelistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterRole, setFilterRole] = useState("All");

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchEntries(); }, []);

  async function fetchEntries() {
    setLoading(true);
    try {
      const data = await fetchFromApi("/auth/whitelist/");
      setEntries(data);
    } catch {
      toast.error("Failed to load whitelist");
    } finally {
      setLoading(false);
    }
  }

  function openAdd() {
    setEditId(null);
    setForm(emptyForm());
    setShowModal(true);
  }

  function openEdit(e: WhitelistEntry) {
    setEditId(e.id);
    setForm({
      full_name: e.full_name,
      email: e.email,
      code_apogee: e.code_apogee || "",
      role: e.role,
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
          body: JSON.stringify(form),
        });
        setEntries((prev) => prev.map((e) => e.id === editId ? { ...e, ...form } : e));
        toast.success(`${form.full_name} updated successfully.`);
      } else {
        const res = await fetchFromApi("/auth/whitelist/", {
          method: "POST",
          body: JSON.stringify({ ...form, is_active: true }),
        });
        await fetchEntries(); // refresh to get the new id
        toast.success(`${form.full_name} added to whitelist.`);
      }
      setShowModal(false);
    } catch (err: any) {
      toast.error(err.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(entry: WhitelistEntry) {
    if (!confirm(`Remove ${entry.full_name} from the whitelist?`)) return;
    try {
      await fetchFromApi(`/auth/whitelist/${entry.id}/`, { method: "DELETE" });
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
      toast.success(`${entry.full_name} removed from whitelist.`);
    } catch (err: any) {
      toast.error(err.message || "Delete failed.");
    }
  }

  async function toggleActive(entry: WhitelistEntry) {
    try {
      await fetchFromApi(`/auth/whitelist/${entry.id}/`, {
        method: "PUT",
        body: JSON.stringify({ is_active: !entry.is_active }),
      });
      setEntries((prev) =>
        prev.map((e) => e.id === entry.id ? { ...e, is_active: !e.is_active } : e)
      );
      toast.success(`${entry.full_name} is now ${!entry.is_active ? "active" : "deactivated"}.`);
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

  const filtered = entries.filter((e) => {
    const matchSearch =
      e.full_name.toLowerCase().includes(search.toLowerCase()) ||
      e.email.toLowerCase().includes(search.toLowerCase());
    const matchRole = filterRole === "All" || e.role === filterRole;
    return matchSearch && matchRole;
  });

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
        title="User Whitelist"
        subtitle="Only users in this list can register and log in to the system"
      />

      {/* Toolbar */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 rounded-lg border border-border bg-secondary/50 pl-9 pr-3 text-sm outline-none focus:ring-1 focus:ring-border w-56"
            />
          </div>

          {/* Role filter */}
          <div className="relative">
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="h-9 rounded-lg border border-border bg-secondary/50 px-3 pr-8 text-sm outline-none appearance-none focus:ring-1 focus:ring-border"
            >
              <option value="All">All Roles</option>
              {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>

        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:bg-foreground/90 transition-colors"
        >
          <Plus className="h-4 w-4" /> Add User
        </button>
      </div>

      {/* Stats pills */}
      <div className="mb-4 flex gap-3 flex-wrap">
        {[
          { label: "Total", count: entries.length, color: "bg-secondary" },
          { label: "Students", count: entries.filter(e => e.role === "Student").length, color: "bg-success/10 text-success" },
          { label: "Teachers", count: entries.filter(e => e.role === "Teacher").length, color: "bg-blue-500/10 text-blue-400" },
          { label: "Admins", count: entries.filter(e => e.role === "Admin").length, color: "bg-destructive/10 text-destructive" },
          { label: "Active", count: entries.filter(e => e.is_active).length, color: "bg-success/10 text-success" },
        ].map(({ label, count, color }) => (
          <span key={label} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${color}`}>
            {label}: <strong>{count}</strong>
          </span>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border/60 bg-dashboard-card overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-10 text-center text-muted-foreground">Loading whitelist...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-secondary/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-5 py-4 font-medium">Name</th>
                  <th className="px-5 py-4 font-medium">Email</th>
                  <th className="px-5 py-4 font-medium">Apogée</th>
                  <th className="px-5 py-4 font-medium">Role</th>
                  <th className="px-5 py-4 font-medium">Responsibilities</th>
                  <th className="px-5 py-4 font-medium">Filière</th>
                  <th className="px-5 py-4 font-medium">Status</th>
                  <th className="px-5 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-muted-foreground">
                      No users found.
                    </td>
                  </tr>
                )}
                {filtered.map((entry) => (
                  <tr key={entry.id} className="transition-colors hover:bg-secondary/20">
                    <td className="px-5 py-3.5 font-medium">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-xs font-bold uppercase">
                          {entry.full_name.charAt(0)}
                        </div>
                        {entry.full_name}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground text-xs">{entry.email}</td>
                    <td className="px-5 py-3.5 text-muted-foreground text-xs font-mono">
                      {entry.code_apogee || <span className="opacity-30">—</span>}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${ROLE_COLORS[entry.role] || "bg-secondary text-foreground"}`}>
                        {entry.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {entry.responsibilities?.length > 0
                          ? entry.responsibilities.map((r) => (
                              <span key={r} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${RESP_COLORS[r] || "bg-secondary"}`}>
                                {RESP_ICONS[r]} {r.replace("_", " ")}
                              </span>
                            ))
                          : <span className="text-muted-foreground/40 text-xs">—</span>
                        }
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground text-xs">
                      {entry.filiere || <span className="opacity-30">—</span>}
                    </td>
                    <td className="px-5 py-3.5">
                      {entry.is_active ? (
                        <span className="flex w-fit items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success">
                          <UserCheck className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <span className="flex w-fit items-center gap-1.5 rounded-full bg-destructive/15 px-2.5 py-1 text-xs font-medium text-destructive">
                          <UserX className="h-3 w-3" /> Revoked
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEdit(entry)}
                          title="Edit"
                          className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => toggleActive(entry)}
                          title={entry.is_active ? "Revoke access" : "Restore access"}
                          className={`rounded-md p-1.5 transition-colors ${entry.is_active ? "text-warning hover:bg-warning/10" : "text-success hover:bg-success/10"}`}
                        >
                          {entry.is_active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          onClick={() => handleDelete(entry)}
                          title="Delete"
                          className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-background shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h2 className="font-semibold text-base">
                {editId !== null ? "Edit Whitelisted User" : "Add User to Whitelist"}
              </h2>
              <button onClick={() => setShowModal(false)} className="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Full Name */}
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

              {/* Email */}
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
                {editId !== null && <p className="text-xs text-muted-foreground">Email cannot be changed after creation.</p>}
              </div>

              {/* Code Apogée */}
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-wider text-muted-foreground">Code Apogée <span className="normal-case text-muted-foreground/60">(Students only)</span></label>
                <input
                  type="text"
                  value={form.code_apogee || ""}
                  onChange={(e) => setForm({ ...form, code_apogee: e.target.value })}
                  placeholder="APO-2024-001"
                  className="w-full rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm font-mono outline-none focus:ring-1 focus:ring-border"
                />
              </div>

              {/* Role */}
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

              {/* Responsibilities (only for Teachers) */}
              {form.role === "Teacher" && (
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider text-muted-foreground">Responsibilities</label>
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

              {/* Filière */}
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
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background hover:bg-foreground/90 transition-colors disabled:opacity-60"
              >
                {saving ? "Saving..." : (
                  <><Check className="h-4 w-4" /> {editId !== null ? "Save Changes" : "Add User"}</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
