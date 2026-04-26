import { Link, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText,
  GraduationCap,
  Grid2X2,
  LogOut,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Upload,
  Users,
  X,
  Trash2,
  Search as SearchIcon,
  type LucideIcon,
} from "lucide-react";
import React from "react";
import { toast } from "sonner";
import { useRef, useState, useEffect, type ReactNode } from "react";
import { useUser } from "@/context/UserContext";
import { fetchFromApi } from "@/api";

export type DashboardPageKey =
  | "dashboard"
  | "departments"
  | "filieres"
  | "teams"
  | "topics"
  | "submissions"
  | "defenses"
  | "announcements"
  | "messages"
  | "analytics"
  | "academic-year"
  | "users"
  | "admin";

type NavItem = {
  key: DashboardPageKey;
  label: string;
  to:
  | "/dashboard"
  | "/departments"
  | "/filieres"
  | "/teams"
  | "/topics"
  | "/submissions"
  | "/defenses"
  | "/announcements"
  | "/messages"
  | "/analytics"
  | "/academic-year"
  | "/users"
  | "/admin";
  icon: LucideIcon;
};

const navItems: NavItem[] = [
  { key: "dashboard",    label: "Dashboard",     to: "/dashboard",    icon: Grid2X2 },
  { key: "departments",  label: "Departments",   to: "/departments",  icon: Building2 },
  { key: "filieres",     label: "Filières",      to: "/filieres",     icon: BookOpen },
  { key: "teams",        label: "Teams",          to: "/teams",        icon: Users },
  { key: "topics",       label: "Topics",         to: "/topics",       icon: FileText },
  { key: "submissions",  label: "Submissions",    to: "/submissions",  icon: Upload },
  { key: "defenses",     label: "Defenses",       to: "/defenses",     icon: Shield },
  { key: "announcements",label: "Announcements",  to: "/announcements",icon: Megaphone },
  { key: "messages",     label: "Messages",       to: "/messages",     icon: MessageSquare },
  { key: "users",        label: "User Whitelist", to: "/users",        icon: Users },
  { key: "admin",        label: "Admin Panel",    to: "/admin",        icon: Shield },
  { key: "analytics",    label: "Analytics",      to: "/analytics",    icon: BarChart3 },
  { key: "academic-year",label: "Academic Year",  to: "/academic-year",icon: Calendar },
];

/**
 * Returns the set of page keys visible to a user based on their role and responsibilities.
 */
function getAllowedKeys(role: string, responsibilities: string[]): string[] {
  const isAdmin = role === "Admin";
  const isTeacher = role === "Teacher";
  const isStudent = role === "Student";
  const isEncadrant = responsibilities.includes("Encadrant");
  const isChefFiliere = responsibilities.includes("Chef_Filiere");
  const isChefDept = responsibilities.includes("Chef_Departement");

  if (isAdmin) return navItems.map((i) => i.key);

  const keys: string[] = ["dashboard", "announcements", "messages"];

  if (isStudent) {
    keys.push("teams", "topics", "submissions", "defenses");
  }

  if (isTeacher) {
    keys.push("topics");
  }

  if (isEncadrant) {
    keys.push("teams", "submissions", "defenses");
  }

  if (isChefFiliere) {
    keys.push("filieres", "teams", "topics", "submissions", "defenses");
  }

  if (isChefDept) {
    keys.push("departments", "filieres", "analytics", "academic-year");
  }

  return [...new Set(keys)];
}


export function DashboardLayout({
  activePage,
  children,
}: {
  activePage: DashboardPageKey;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { profile, isAuthenticated, logout } = useUser();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/");
    }
  }, [isAuthenticated, navigate]);

  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [showCompose, setShowCompose] = useState(false);
  const [newText, setNewText] = useState("");
  const [newAudience, setNewAudience] = useState("All Users");
  const notifRef = useRef<HTMLDivElement>(null);

  const fetchNotifs = () => {
    fetchFromApi("/notifications/").then((data) => {
      if (Array.isArray(data)) setNotifs(data);
    }).catch(() => {});
  };

  useEffect(() => {
    if (isAuthenticated) fetchNotifs();
  }, [isAuthenticated]);

  const unreadCount = notifs.filter((n) => n.unread).length;

  function handleSendNotif(e: React.FormEvent) {
    e.preventDefault();
    if (!newText.trim()) return;
    toast.info("Sending notifications is disabled in this mockup view.");
    setNewText(""); setShowCompose(false);
  }

  async function handleRespondNotif(id: number, action: 'accept' | 'cancel') {
    try {
      await fetchFromApi(`/notifications/${id}/respond/`, {
        method: "POST",
        body: JSON.stringify({ action })
      });
      toast.success(`Invitation ${action}ed`);
      fetchNotifs();
    } catch {
      toast.error("Failed to respond to invitation");
    }
  }

  // Search — pre-load all users ONCE at mount, filter locally on every keystroke
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [allUsersCache, setAllUsersCache] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  // Load the full user list once when the layout mounts
  useEffect(() => {
    Promise.all([
      fetchFromApi("/auth/whitelist/").catch(() => []),
      fetchFromApi("/auth/users/").catch(() => []),
    ]).then(([wl, us]) => {
      const whitelist: any[] = Array.isArray(wl) ? wl : [];
      const users: any[] = Array.isArray(us) ? us : [];

      const map = new Map<string, any>();

      // Whitelist first (has full_name + code_apogee)
      whitelist.forEach((u: any) => {
        const key = (u.email || "").toLowerCase();
        if (key) map.set(key, {
          id: u.id,
          full_name: (u.full_name || "").trim(),
          email: (u.email || "").trim(),
          role: u.role || "",
          code_apogee: u.code_apogee || "",
          responsibilities: u.responsibilities || [],
          filiere: u.filiere || "",
          department: u.department || "",
          is_active: u.is_active !== false,
        });
      });

      // Registered users (override whitelist entry with real profile data)
      users.forEach((u: any) => {
        const key = (u.email || "").toLowerCase();
        if (!key) return;
        const existing = map.get(key);
        map.set(key, {
          id: u.id,
          full_name: (u.name || existing?.full_name || u.username || "").trim(),
          email: (u.email || "").trim(),
          role: u.role || existing?.role || "",
          code_apogee: u.code_apogee || existing?.code_apogee || "",
          responsibilities: u.responsibilities || existing?.responsibilities || [],
          filiere: u.filiere || existing?.filiere || "",
          department: u.department || existing?.department || "",
          is_active: u.is_active !== false,
          avatarImg: u.avatarImg || existing?.avatarImg || null,
          avatarColor: u.avatarColor || existing?.avatarColor || "bg-chart-3",
          bio: u.bio || existing?.bio || "",
          phone: u.phone || existing?.phone || "",
        });
      });

      setAllUsersCache(Array.from(map.values()));
    });
  }, []);

  // Filter locally — instant, no network call
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) { setSearchResults([]); return; }

    const filtered = allUsersCache
      .filter((u) => {
        const name = u.full_name.toLowerCase();
        const apogee = u.code_apogee.toLowerCase();
        const email = u.email.toLowerCase();
        return name.includes(q) || apogee.includes(q) || email.includes(q);
      })
      .sort((a, b) => {
        // Names starting with the query come first
        const aS = a.full_name.toLowerCase().startsWith(q) ? 1 : 0;
        const bS = b.full_name.toLowerCase().startsWith(q) ? 1 : 0;
        return bS - aS;
      })
      .slice(0, 10);

    setSearchResults(filtered);
  }, [searchQuery, allUsersCache]);

  // Close search dropdown when clicking outside
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchQuery("");
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const sidebarW = collapsed ? "w-16" : "w-64";
  const contentPadL = collapsed ? "lg:pl-16" : "lg:pl-64";

  if (!isAuthenticated || !profile) return null;

  return (
    <main className="relative min-h-screen overflow-hidden bg-dashboard-page text-dashboard-foreground">
      {/* Ambient glow orbs */}
      <div className="pointer-events-none absolute -left-40 top-1/4 h-[500px] w-[500px] rounded-full bg-white/[0.04] blur-[140px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[500px] w-[500px] rounded-full bg-white/[0.03] blur-[140px]" />

      {/* Grid pattern overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage:
            "linear-gradient(hsl(0 0% 100%) 1px, transparent 1px), linear-gradient(90deg, hsl(0 0% 100%) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      {/* ── Sidebar ── */}
      <aside
        className={`fixed inset-y-0 left-0 z-20 hidden flex-col border-r border-white/[0.06] bg-dashboard-sidebar/70 text-foreground backdrop-blur-2xl transition-all duration-300 lg:flex ${sidebarW}`}
        aria-label="Sidebar navigation"
      >
        {/* Logo header */}
        <div className={`flex h-20 shrink-0 items-center border-b border-border px-4 ${collapsed ? "justify-center" : "gap-3"}`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface">
            <GraduationCap className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <p className="truncate font-semibold leading-tight">PFE Manager</p>
              <p className="truncate text-sm text-muted-foreground">Academic System</p>
            </div>
          )}
        </div>

        {/* Collapse / expand toggle button */}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3.5 top-[5.5rem] flex h-7 w-7 items-center justify-center rounded-full border border-border bg-dashboard-sidebar shadow-elegant transition hover:bg-secondary"
        >
          <ChevronLeft
            className={`h-3.5 w-3.5 transition-transform duration-300 ${collapsed ? "rotate-180" : ""}`}
          />
        </button>

        {/* Nav links */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-4" aria-label="Dashboard navigation">
          {navItems.filter((item) => {
            const role = profile?.role || "Student";
            const responsibilities = (profile as any)?.responsibilities || [];
            return getAllowedKeys(role, responsibilities).includes(item.key);
          }).map((item) => {
            const isActive = activePage === item.key;
            return (
              <div key={item.key} className="group relative">
                <Link
                  to={item.to}
                  className={`flex h-11 w-full items-center rounded-md px-3 text-sm font-medium transition-colors ${collapsed ? "justify-center" : "gap-3"
                    } ${isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-surface hover:text-foreground"
                    }`}
                >
                  <item.icon className="h-5 w-5 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>

                {/* Tooltip when collapsed */}
                {collapsed && (
                  <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-dashboard-card px-2.5 py-1 text-xs font-medium text-foreground opacity-0 shadow-elegant transition-opacity group-hover:opacity-100">
                    {item.label}
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        {/* User footer — click to go to profile */}
        <Link
          to="/profile"
          className={`flex shrink-0 items-center border-t border-border p-3 transition hover:bg-surface/60 ${collapsed ? "justify-center" : "gap-3"}`}
          aria-label="Go to profile"
        >
          {profile.avatarImg ? (
            <img src={profile.avatarImg} alt="Avatar" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-primary/30" />
          ) : (
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-transparent transition ${profile.avatarColor}`}>
              {profile.initials}
            </div>
          )}
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{profile.name}</p>
              <p className="text-xs text-muted-foreground">{profile.role} · View profile →</p>
            </div>
          )}
        </Link>
      </aside>

      {/* ── Main content ── */}
      <section className={`relative z-10 min-h-screen transition-all duration-300 ${contentPadL}`}>
        {/* Header */}
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-white/[0.06] bg-dashboard-page/60 px-5 backdrop-blur-2xl sm:px-7">
          <div className="flex items-center gap-6 flex-1">
            {/* Global Search Bar */}
            <div className="relative w-full max-w-md" ref={searchRef}>
              <div className="relative">
                <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search users by name or Apogée..."
                  className="h-10 w-full rounded-full border border-border/40 bg-surface/50 pl-10 pr-4 text-sm outline-none focus:border-chart-3 focus:ring-1 focus:ring-chart-3/50 transition-all"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {allUsersCache.length === 0 && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <RefreshCw className="h-3 w-3 animate-spin text-muted-foreground" />
                  </div>
                )}
              </div>

              {/* Search Results Dropdown — instant local filtering */}
              {searchQuery.length >= 1 && (
                <div className="absolute left-0 top-12 w-full rounded-xl border border-border bg-dashboard-card shadow-2xl overflow-hidden z-50">
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-border/60 bg-secondary/40 px-3 py-2">
                    <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground">
                      {searchResults.length} user{searchResults.length !== 1 ? "s" : ""} found
                    </p>
                    <button onClick={() => setSearchQuery("")} className="text-muted-foreground hover:text-foreground">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-border/40">
                    {searchResults.length === 0 && (
                      <div className="p-6 text-center">
                        <Users className="mx-auto h-8 w-8 text-muted-foreground/40 mb-2" />
                        <p className="text-sm text-muted-foreground">No user found for "<strong>{searchQuery}</strong>"</p>
                      </div>
                    )}
                    {searchResults.map((user) => (
                      <button
                        key={user.id ?? user.email}
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedUser(user);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-secondary/50 transition-colors"
                      >
                        {user.avatarImg ? (
                          <img src={user.avatarImg} alt="avatar" className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-border" />
                        ) : (
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold uppercase ${
                            user.role === "Admin" ? "bg-purple-500/20 text-purple-400" :
                            user.role === "Teacher" ? "bg-chart-3/15 text-chart-3" :
                            "bg-blue-500/15 text-blue-400"
                          }`}>
                            {(user.full_name || user.email || "?").charAt(0)}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold truncate">{user.full_name || user.email}</p>
                          <p className="text-[11px] text-muted-foreground truncate flex items-center gap-1.5">
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              user.role === "Admin" ? "bg-purple-500/20 text-purple-400" :
                              user.role === "Teacher" ? "bg-chart-3/15 text-chart-3" :
                              "bg-blue-500/15 text-blue-400"
                            }`}>{user.role || "User"}</span>
                            {user.code_apogee ? `· Apogée: ${user.code_apogee}` : `· ${user.email}`}
                          </p>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <p className="hidden md:block text-sm text-muted-foreground">
              Welcome back, <span className="font-semibold text-dashboard-foreground">{profile.name}</span>
            </p>
          </div>
          <div className="flex items-center gap-4">
            {/* Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-lg p-1.5 text-muted-foreground transition hover:bg-surface hover:text-foreground"
                aria-label="Notifications"
                id="notifications-btn"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-chart-3 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-10 w-80 rounded-xl border border-border/60 bg-dashboard-card shadow-elegant">
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                    <p className="text-sm font-bold text-dashboard-foreground">Notifications</p>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-chart-3/15 px-2 py-0.5 text-xs font-semibold text-chart-3">
                        {unreadCount} new
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCompose((v) => !v)}
                        className={`flex h-6 w-6 items-center justify-center rounded-full border transition ${showCompose
                            ? "border-destructive/50 bg-destructive/10 text-destructive"
                            : "border-border bg-surface text-muted-foreground hover:border-chart-3/50 hover:text-chart-3"
                          }`}
                        aria-label={showCompose ? "Cancel" : "New notification"}
                      >
                        {showCompose ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Compose form (admin only) */}
                  {showCompose && (
                    <form onSubmit={handleSendNotif} className="border-b border-border/60 bg-surface/60 p-4 space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Send New Notification</p>
                      <textarea
                        className="w-full resize-none rounded-lg border border-border/60 bg-dashboard-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
                        rows={2}
                        placeholder="Notification message…"
                        value={newText}
                        onChange={(e) => setNewText(e.target.value)}
                        required
                        autoFocus
                      />
                      <div className="flex items-center gap-2">
                        <select
                          className="flex-1 rounded-lg border border-border/60 bg-dashboard-card px-2 py-1.5 text-xs text-foreground focus:outline-none"
                          value={newAudience}
                          onChange={(e) => setNewAudience(e.target.value)}
                        >
                          <option>All Users</option>
                          <option>Students</option>
                          <option>Teachers</option>
                          <option>Admins</option>
                        </select>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/80"
                        >
                          <Send className="h-3.5 w-3.5" /> Send
                        </button>
                      </div>
                    </form>
                  )}

                  {/* List */}
                  <ul className="max-h-64 divide-y divide-border/40 overflow-y-auto">
                    {notifs.map((n) => (
                      <li key={n.id} className="group relative flex flex-col gap-2 px-4 py-3 hover:bg-surface/50 transition">
                        <div className="flex items-start gap-3">
                          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.unread ? "bg-chart-3" : "bg-muted"}`} />
                          <div className="flex-1 pr-6">
                            <p className={`text-sm ${n.unread ? "font-semibold text-dashboard-foreground" : "text-muted-foreground"}`}>
                              {n.text}
                            </p>
                            <p className="text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString()}</p>
                          </div>
                          {profile?.role === "Admin" && (
                            <button
                              type="button"
                              onClick={async (e) => {
                                 e.stopPropagation();
                                 try {
                                   await fetchFromApi(`/notifications/${n.id}/`, { method: "DELETE" });
                                   setNotifs(notifs.filter(notif => notif.id !== n.id));
                                 } catch {}
                              }}
                              className="absolute right-3 top-4 hidden h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive group-hover:flex transition"
                              aria-label="Delete notification"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {n.type === 'team_invite' && n.unread && (
                          <div className="flex gap-2 pl-5 mt-1">
                            <button
                              onClick={() => handleRespondNotif(n.id, 'accept')}
                              className="rounded bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary/20"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => handleRespondNotif(n.id, 'cancel')}
                              className="rounded bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive transition hover:bg-destructive/20"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>

                  {/* Footer */}
                  <div className="flex items-center justify-between border-t border-border/60 px-4 py-2.5">
                    <button
                      type="button"
                      className="text-xs text-chart-3 transition hover:text-chart-3/80"
                      onClick={async () => {
                        // Optimistic UI update
                        setNotifs(notifs.map(n => ({ ...n, unread: false })));
                        for (const n of notifs) {
                           if (n.unread) {
                              try {
                                await fetchFromApi(`/notifications/${n.id}/`, {
                                  method: "PUT",
                                  body: JSON.stringify({ ...n, unread: false })
                                });
                              } catch {}
                           }
                        }
                      }}
                    >
                      Mark all as read
                    </button>
                    <button
                      type="button"
                      className="text-xs text-muted-foreground transition hover:text-foreground"
                      onClick={() => setNotifOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* LogOut */}
            <div className={`mt-2 flex w-full justify-center px-4 ${collapsed ? "justify-center" : ""}`}>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate("/");
                }}
                className={`flex h-11 items-center justify-center rounded-lg bg-surface/50 text-muted-foreground transition hover:bg-destructive/15 hover:text-destructive ${collapsed ? "w-11" : "w-full gap-2 px-3"
                  }`}
              >
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-7xl px-5 py-7 sm:px-7">{children}</div>
      </section>
      {/* ── User Profile Modal ── */}
      {selectedUser && (
        <UserProfileModal user={selectedUser} onClose={() => setSelectedUser(null)} />
      )}

    </main>
  );
}

/* ─── User Profile Modal ─────────────────────────────── */
function UserProfileModal({ user, onClose }: { user: any; onClose: () => void }) {
  const roleColors: Record<string, string> = {
    Admin:   "bg-purple-500/20 text-purple-400 border-purple-500/30",
    Teacher: "bg-chart-3/20 text-chart-3 border-chart-3/30",
    Student: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  };
  const avatarColors: Record<string, string> = {
    Admin:   "bg-purple-500/20 text-purple-400",
    Teacher: "bg-chart-3/20 text-chart-3",
    Student: "bg-blue-500/20 text-blue-400",
  };
  const roleColor = roleColors[user.role] || "bg-secondary text-muted-foreground border-border";
  const avatarColor = avatarColors[user.role] || "bg-secondary text-muted-foreground";

  const responsibilities: string[] = Array.isArray(user.responsibilities)
    ? user.responsibilities
    : [];

  const respLabels: Record<string, string> = {
    Encadrant:         "Encadrant",
    Chef_Filiere:      "Chef de Filière",
    Chef_Departement:  "Chef de Département",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Modal card */}
      <div
        className="relative z-10 w-full max-w-md rounded-2xl border border-border/60 bg-dashboard-card shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header banner */}
        <div className="relative h-24 bg-gradient-to-br from-chart-3/30 via-chart-4/20 to-transparent">
          <div className="absolute inset-0 academic-grid opacity-20" />
          <button
            onClick={onClose}
            className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Avatar */}
        <div className="relative px-6 pb-6">
          {user.avatarImg ? (
            <img src={user.avatarImg} alt="avatar" className="-mt-10 mb-4 h-20 w-20 rounded-2xl border-4 border-dashboard-card object-cover shadow-xl bg-dashboard-card" />
          ) : (
            <div className={`-mt-10 mb-4 flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-dashboard-card text-3xl font-bold shadow-xl ${avatarColor}`}>
              {(user.full_name || "?").charAt(0).toUpperCase()}
            </div>
          )}

          {/* Name & role */}
          <div className="mb-4">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <h2 className="text-xl font-bold">{user.full_name || user.email}</h2>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleColor}`}>
                {user.role}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                user.is_active !== false ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"
              }`}>
                {user.is_active !== false ? "● Active" : "○ Inactive"}
              </span>
            </div>
            {user.bio && (
              <p className="text-sm text-muted-foreground italic">"{user.bio}"</p>
            )}
          </div>

          {/* Info grid */}
          <div className="space-y-3">
            {/* Email */}
            <div className="flex items-center gap-3 rounded-xl bg-secondary/40 px-4 py-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-chart-3/15">
                <MessageSquare className="h-4 w-4 text-chart-3" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</p>
                <p className="text-sm font-medium truncate">{user.email || "—"}</p>
              </div>
            </div>

            {/* Phone */}
            {user.phone && (
              <div className="flex items-center gap-3 rounded-xl bg-secondary/40 px-4 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning/15">
                  <Phone className="h-4 w-4 text-warning" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Phone</p>
                  <p className="text-sm font-medium">{user.phone}</p>
                </div>
              </div>
            )}

            {/* Code Apogée */}
            {user.code_apogee && (
              <div className="flex items-center gap-3 rounded-xl bg-secondary/40 px-4 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15">
                  <GraduationCap className="h-4 w-4 text-blue-400" />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Code Apogée</p>
                  <p className="text-sm font-mono font-bold">{user.code_apogee}</p>
                </div>
              </div>
            )}

            {/* Filière & Département */}
            {(user.filiere || user.department) && (
              <div className="grid grid-cols-2 gap-3">
                {user.filiere && (
                  <div className="rounded-xl bg-secondary/40 px-4 py-3">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Filière</p>
                    <p className="text-sm font-medium">{user.filiere}</p>
                  </div>
                )}
                {user.department && (
                  <div className="rounded-xl bg-secondary/40 px-4 py-3">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Département</p>
                    <p className="text-sm font-medium">{user.department}</p>
                  </div>
                )}
              </div>
            )}

            {/* Responsibilities */}
            {responsibilities.length > 0 && (
              <div className="rounded-xl bg-secondary/40 px-4 py-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Responsabilités</p>
                <div className="flex flex-wrap gap-2">
                  {responsibilities.map((r) => (
                    <span key={r} className="inline-flex items-center gap-1 rounded-full bg-chart-3/15 px-3 py-1 text-xs font-semibold text-chart-3">
                      <Shield className="h-3 w-3" />
                      {respLabels[r] || r}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer action */}
          <button
            onClick={onClose}
            className="mt-5 w-full rounded-xl border border-border bg-secondary/40 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function PageTitle({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="font-body text-3xl font-bold tracking-normal text-dashboard-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {actionLabel ? (
        <button
          className="inline-flex h-10 w-fit items-center gap-2 rounded-lg bg-dashboard-sidebar px-4 text-sm font-semibold text-foreground shadow-sm transition hover:bg-secondary"
          type="button"
          onClick={onAction}
        >
          <span className="text-lg leading-none">+</span> {actionLabel}
        </button>
      ) : null}
    </header>
  );
}
