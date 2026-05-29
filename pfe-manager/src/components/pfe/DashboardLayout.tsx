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
  UserCog,
  X,
  Trash2,
  Search as SearchIcon,
  Menu,
  type LucideIcon,
} from "lucide-react";
import React from "react";
import { toast } from "sonner";
import { useRef, useState, useEffect, type ReactNode } from "react";
import { useUser } from "@/context/UserContext";
import { fetchFromApi, asApiList } from "@/api";
import { UserProfileModal } from "@/components/pfe/UserProfileModal";
import {
  filterDirectoryForStudentSearch,
  isStudentRole,
  loadUserDirectory,
  resolveViewerFilieres,
  type DirectoryUser,
} from "@/lib/userDirectory";
import { canSeeAnnouncement, normalizeAudience, sortAnnouncementsNewestFirst } from "@/lib/announcementVisibility";
import { matchesUserSearchQuery } from "@/lib/searchMatch";
import { isAdminRole, isTeacherRole, isEncadrantRole } from "@/lib/roles";

export type DashboardPageKey =
  | "dashboard"
  | "departments"
  | "filieres"
  | "teams"
  | "my-teams"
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
  | "/my-teams"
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
  { key: "dashboard", label: "Dashboard", to: "/dashboard", icon: Grid2X2 },
  { key: "departments", label: "Departments", to: "/departments", icon: Building2 },
  { key: "filieres", label: "Filières", to: "/filieres", icon: BookOpen },
  { key: "teams", label: "Teams", to: "/teams", icon: Users },
  { key: "my-teams", label: "My Teams", to: "/my-teams", icon: GraduationCap },
  { key: "topics", label: "Topics", to: "/topics", icon: FileText },
  { key: "submissions", label: "Submissions", to: "/submissions", icon: Upload },
  { key: "defenses", label: "Defenses", to: "/defenses", icon: Shield },
  { key: "announcements", label: "Announcements", to: "/announcements", icon: Megaphone },
  { key: "messages", label: "Messages", to: "/messages", icon: MessageSquare },
  { key: "users", label: "Users", to: "/users", icon: UserCog },
  { key: "admin", label: "Admin Panel", to: "/admin", icon: Shield },
  { key: "analytics", label: "Analytics", to: "/analytics", icon: BarChart3 },
  { key: "academic-year", label: "Academic Year", to: "/academic-year", icon: Calendar },
];

/**
 * Navigation by role. Every teacher is an encadrant; Chef_* responsibilities add management pages.
 */
function getAllowedKeys(role: string, responsibilities: string[]): string[] {
  const isChefFiliere = responsibilities.includes("Chef_Filiere");
  const isChefDept = responsibilities.includes("Chef_Departement");

  if (isAdminRole(role)) {
    return navItems.map((i) => i.key).filter((k) => k !== "my-teams");
  }

  if (isTeacherRole(role)) {
    const keys = [
      "dashboard",
      "my-teams",
      "topics",
      "submissions",
      "defenses",
      "announcements",
      "messages",
    ];
    if (isChefFiliere) {
      keys.push("filieres", "teams", "topics", "submissions", "defenses");
    }
    if (isChefDept) {
      keys.push("departments", "filieres", "analytics", "academic-year");
    }
    return [...new Set(keys)];
  }

  if (role === "Student") {
    return [
      "dashboard",
      "teams",
      "topics",
      "submissions",
      "defenses",
      "announcements",
      "messages",
    ];
  }

  const keys: string[] = ["dashboard", "announcements", "messages"];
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

  const [collapsed, setCollapsed] = useState(() => {
    return localStorage.getItem("sidebarCollapsed") === "true";
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem("sidebarCollapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [activePage]);

  const [unreadAnns, setUnreadAnns] = useState(0);
  const [unreadDefs, setUnreadDefs] = useState(0);
  const [unreadSubs, setUnreadSubs] = useState(0);
  const [unreadMsgs, setUnreadMsgs] = useState(0);

  useEffect(() => {
    if (!isAuthenticated || !profile) return;

    const role = profile.role || "Student";
    const isAdmin = isAdminRole(role);
    const isEncadrant = isEncadrantRole(role);
    const isStudent = isStudentRole(role) || (!isAdmin && !isEncadrant);
    const userName = profile.name || "";

    Promise.all([
      fetchFromApi("/announcements/").catch(() => []),
      fetchFromApi("/defenses/").catch(() => []),
      fetchFromApi("/teams/").catch(() => []),
      fetchFromApi("/submissions/").catch(() => []),
    ]).then(async ([annsData, defsData, teamsData, subsData]) => {
      const anns = Array.isArray(annsData) ? annsData : (annsData?.results ?? []);
      const defs = Array.isArray(defsData) ? defsData : (defsData?.results ?? []);
      const teams = Array.isArray(teamsData) ? teamsData : (teamsData?.results ?? []);
      const subs = Array.isArray(subsData) ? subsData : (subsData?.results ?? []);

      let myTeam: any = null;
      let supervisedTeams: any[] = [];

      if (isStudent) {
        myTeam = teams.find((t: any) => t.members?.includes(userName)) || null;
      }
      if (isEncadrant) {
        const encData = await fetchFromApi("/auth/encadrant-students/").catch(() => ({ teams: [] }));
        supervisedTeams = Array.isArray(encData.teams) ? encData.teams : (Array.isArray(encData) ? encData : []);
      }

      const normStrLocal = (s: string) => (s || "").normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

      const annCtx = {
        isAdmin,
        isStudent,
        isEncadrant,
        userName,
        myTeam,
        supervisedTeams,
        allTeams: teams,
      };

      const visibleAnns = sortAnnouncementsNewestFirst(
        anns
          .map((a: any) => ({
            ...a,
            audience: normalizeAudience(a.audience ?? a.audience_display ?? ""),
          }))
          .filter((a: any) => canSeeAnnouncement(a, annCtx))
      );

      const visibleDefs = (() => {
        if (isAdmin) return defs;
        if (isEncadrant) {
          const myTeamNames = supervisedTeams.map((t: any) => normStrLocal(t.name));
          return defs.filter((d: any) => myTeamNames.includes(normStrLocal(d.team)));
        }
        return myTeam ? defs.filter((d: any) => normStrLocal(d.team) === normStrLocal(myTeam.name)) : [];
      })();

      const visibleSubs = (() => {
        if (isAdmin) return subs;
        if (isEncadrant) {
          const myTeamNames = supervisedTeams.map((t: any) => normStrLocal(t.name));
          return subs.filter((s: any) => myTeamNames.includes(normStrLocal(s.team)));
        }
        return myTeam ? subs.filter((s: any) => normStrLocal(s.team) === normStrLocal(myTeam.name)) : [];
      })();

      const userKey = profile.email || profile.name || "default";

      const lastAnnId = parseInt(localStorage.getItem(`${userKey}_lastSeenAnnId`) || "0");
      const lastDefId = parseInt(localStorage.getItem(`${userKey}_lastSeenDefId`) || "0");
      const lastSubId = parseInt(localStorage.getItem(`${userKey}_lastSeenSubId`) || "0");

      const maxAnnId = visibleAnns.reduce((max: number, a: any) => Math.max(max, a.id || 0), 0);
      const maxDefId = visibleDefs.reduce((max: number, d: any) => Math.max(max, d.id || 0), 0);
      const maxSubId = visibleSubs.reduce((max: number, s: any) => Math.max(max, s.id || 0), 0);

      if (activePage === "announcements") {
        localStorage.setItem(`${userKey}_lastSeenAnnId`, String(maxAnnId));
        setUnreadAnns(0);
      } else {
        const count = visibleAnns.filter((a: any) => (a.id || 0) > lastAnnId).length;
        setUnreadAnns(count);
      }

      if (activePage === "defenses") {
        localStorage.setItem(`${userKey}_lastSeenDefId`, String(maxDefId));
        setUnreadDefs(0);
      } else {
        const count = visibleDefs.filter((d: any) => (d.id || 0) > lastDefId).length;
        setUnreadDefs(count);
      }

      if (activePage === "submissions") {
        localStorage.setItem(`${userKey}_lastSeenSubId`, String(maxSubId));
        setUnreadSubs(0);
      } else {
        const count = visibleSubs.filter((s: any) => (s.id || 0) > lastSubId).length;
        setUnreadSubs(count);
      }
    });
  }, [isAuthenticated, profile, activePage]);

  const fetchUnreadMessages = React.useCallback(() => {
    if (!isAuthenticated || !profile) return;
    const userName = profile.name || "";
    fetchFromApi("/messages/")
      .then((data) => {
        const list: any[] = Array.isArray(data) ? data : (data?.results ?? []);
        const count = list.filter((m) => {
          if (m.chat_type === "team") return !m.is_read;
          return m.receiver === userName && !m.is_read;
        }).length;
        setUnreadMsgs(count);
      })
      .catch(() => {});
  }, [isAuthenticated, profile]);

  useEffect(() => {
    if (!isAuthenticated || !profile) return;
    fetchUnreadMessages();
    const interval = setInterval(fetchUnreadMessages, 4000);
    const onMessagesUpdated = () => fetchUnreadMessages();
    window.addEventListener("pfe-messages-updated", onMessagesUpdated);
    return () => {
      clearInterval(interval);
      window.removeEventListener("pfe-messages-updated", onMessagesUpdated);
    };
  }, [isAuthenticated, profile, fetchUnreadMessages, activePage]);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [showCompose, setShowCompose] = useState(false);
  const [newText, setNewText] = useState("");
  const [newAudience, setNewAudience] = useState("All Users");
  const notifRef = useRef<HTMLDivElement>(null);

  const fetchNotifs = () => {
    fetchFromApi("/notifications/").then((data) => {
      if (Array.isArray(data)) setNotifs(data);
    }).catch(() => { });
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
  const [allUsersCache, setAllUsersCache] = useState<DirectoryUser[]>([]);
  const [viewerTeams, setViewerTeams] = useState<{ filiere?: string; members?: string[] }[]>([]);
  const [selectedUser, setSelectedUser] = useState<DirectoryUser | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const isStudentViewer = isStudentRole(profile?.role);

  const viewerFilieres = resolveViewerFilieres(
    {
      filiere: profile?.filiere,
      filieres: profile?.filieres,
      name: profile?.name,
    },
    viewerTeams
  );

  useEffect(() => {
    if (!profile || !isStudentViewer) {
      setViewerTeams([]);
      return;
    }
    fetchFromApi("/teams/")
      .then((data) => setViewerTeams(asApiList(data)))
      .catch(() => setViewerTeams([]));
  }, [profile?.name, isStudentViewer]);

  useEffect(() => {
    if (!profile) return;
    loadUserDirectory(fetchFromApi, {
      role: profile.role,
      filiere: profile.filiere,
      filieres: viewerFilieres.length > 0 ? viewerFilieres : profile.filieres,
      email: profile.email,
      name: profile.name,
    }).then(setAllUsersCache).catch(() => {});
  }, [profile?.role, profile?.filiere, profile?.filieres, profile?.email, profile?.name, viewerFilieres.join("|")]);

  // Filter locally — instant, no network call
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) { setSearchResults([]); return; }

    const pool = isStudentViewer
      ? filterDirectoryForStudentSearch(viewerFilieres, allUsersCache, profile?.email)
      : allUsersCache;

    const filtered = pool
      .filter((u) => matchesUserSearchQuery(q, u))
      .sort((a, b) => a.full_name.localeCompare(b.full_name))
      .slice(0, 10);

    setSearchResults(filtered);
  }, [searchQuery, allUsersCache, isStudentViewer, profile?.email, viewerFilieres.join("|")]);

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

  const sidebarW = collapsed ? "lg:w-16" : "lg:w-64";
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

      {mobileNavOpen && (
        <button
          type="button"
          className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm lg:hidden"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* ── Sidebar ── */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-white/[0.06] bg-dashboard-sidebar/95 text-foreground backdrop-blur-2xl transition-transform duration-300 lg:translate-x-0 ${sidebarW} ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Sidebar navigation"
      >
        {/* Logo header */}
        <div className={`flex h-20 shrink-0 items-center border-b border-border px-4 ${collapsed ? "lg:justify-center" : ""} gap-3`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className={`min-w-0 overflow-hidden ${collapsed ? "lg:hidden" : ""}`}>
            <p className="truncate font-semibold leading-tight">PFE Manager</p>
            <p className="truncate text-sm text-muted-foreground">Academic System</p>
          </div>
        </div>

        {/* Collapse / expand toggle button */}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3.5 top-[5.5rem] hidden h-7 w-7 items-center justify-center rounded-full border border-border bg-dashboard-sidebar shadow-elegant transition hover:bg-secondary lg:flex"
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
            const badgeCount =
              item.key === "announcements" ? unreadAnns :
              item.key === "defenses" ? unreadDefs :
              item.key === "submissions" ? unreadSubs :
              item.key === "messages" ? unreadMsgs : 0;
            return (
              <div key={item.key} className="group relative">
                <Link
                  to={item.to}
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex h-11 w-full items-center rounded-md px-3 text-sm font-medium transition-colors ${collapsed ? "lg:justify-center" : "gap-3"
                    } ${isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-surface hover:text-foreground"
                    }`}
                >
                  <item.icon className="h-5 w-5 shrink-0" />
                  <span className={`flex-1 truncate ${collapsed ? "lg:hidden" : ""}`}>{item.label}</span>
                  {badgeCount > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-chart-3 px-1.5 text-[10px] font-bold text-white shadow-sm animate-pulse">
                      {badgeCount}
                    </span>
                  )}
                  {collapsed && badgeCount > 0 && (
                    <span className="absolute right-2 top-2 hidden h-2 w-2 rounded-full bg-chart-3 lg:block" />
                  )}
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
          className={`flex shrink-0 items-center border-t border-border p-3 transition hover:bg-surface/60 ${collapsed ? "lg:justify-center" : ""} gap-3`}
          onClick={() => setMobileNavOpen(false)}
          aria-label="Go to profile"
        >
          {profile.avatarImg ? (
            <img src={profile.avatarImg} alt="Avatar" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-primary/30" />
          ) : (
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-transparent transition ${profile.avatarColor}`}>
              {profile.initials}
            </div>
          )}
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <p className="truncate text-sm font-semibold">{profile.name}</p>
            <p className="text-xs text-muted-foreground">{profile.role} · View profile →</p>
          </div>
        </Link>
      </aside>

      {/* ── Main content ── */}
      <section className={`relative z-10 min-h-screen w-full min-w-0 transition-all duration-300 ${contentPadL}`}>
        {/* Header */}
        <header className="sticky top-0 z-10 flex min-h-16 flex-wrap items-center gap-3 border-b border-white/[0.06] bg-dashboard-page/60 px-4 py-3 backdrop-blur-2xl sm:px-7">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-surface text-foreground lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {/* Global Search Bar */}
            <div className="relative w-full min-w-0 max-w-full lg:max-w-md" ref={searchRef}>
              <div className="relative">
                <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={
                    isStudentViewer
                      ? "Search students in your filière…"
                      : "Search users by name or Apogée..."
                  }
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
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold uppercase ${user.role === "Admin" ? "bg-purple-500/20 text-purple-400" :
                              user.role === "Teacher" ? "bg-chart-3/15 text-chart-3" :
                                "bg-blue-500/15 text-blue-400"
                            }`}>
                            {(user.full_name || user.email || "?").charAt(0)}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold truncate">{user.full_name || user.email}</p>
                          <p className="text-[11px] text-muted-foreground truncate flex items-center gap-1.5">
                            <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${user.role === "Admin" ? "bg-purple-500/20 text-purple-400" :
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

            <p className="hidden min-w-0 truncate text-sm text-muted-foreground xl:block">
              Welcome back, <span className="font-semibold text-dashboard-foreground">{profile.name}</span>
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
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
                          {isAdminRole(profile?.role) && (
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  await fetchFromApi(`/notifications/${n.id}/`, { method: "DELETE" });
                                  setNotifs(notifs.filter(notif => notif.id !== n.id));
                                } catch { }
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
                            } catch { }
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

            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/");
              }}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface/50 text-muted-foreground transition hover:bg-destructive/15 hover:text-destructive"
              aria-label="Log out"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-5 sm:px-7 sm:py-7">{children}</div>
      </section>
      {/* ── User Profile Modal ── */}
      {selectedUser && (
        <UserProfileModal user={selectedUser} onClose={() => setSelectedUser(null)} />
      )}

    </main>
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
      <div className="min-w-0">
        <h1 className="font-body text-2xl font-bold tracking-normal text-dashboard-foreground sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {actionLabel ? (
        <button
          className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-dashboard-sidebar px-4 text-sm font-semibold text-foreground shadow-sm transition hover:bg-secondary sm:w-fit"
          type="button"
          onClick={onAction}
        >
          <span className="text-lg leading-none">+</span> {actionLabel}
        </button>
      ) : null}
    </header>
  );
}
