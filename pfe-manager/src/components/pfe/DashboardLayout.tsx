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
  Pencil,
  Check,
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
import { canSeeAnnouncement, filterItemsByScopeTeams, getViewerScopeTeams, normalizeAudience, sortAnnouncementsNewestFirst } from "@/lib/announcementVisibility";
import { matchesUserSearchQuery } from "@/lib/searchMatch";
import { isAdminRole, isTeacherRole, isEncadrantRole, hasChefFiliere, hasChefDepartement } from "@/lib/roles";
import {
  countUnseenItems,
  getLastSeenId,
  markNavSectionSeen,
  NAV_BADGES_UPDATED_EVENT,
  notifyNavBadgesUpdated,
} from "@/lib/navBadges";
import { ThemeToggle } from "@/components/ThemeToggle";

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
      keys.push("filieres", "teams");
    }
    if (isChefDept) {
      keys.push("departments", "filieres", "teams");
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

  // Clear sidebar badge immediately when user opens that section.
  useEffect(() => {
    if (!profile) return;
    if (activePage === "announcements") setUnreadAnns(0);
    if (activePage === "defenses") setUnreadDefs(0);
    if (activePage === "submissions") setUnreadSubs(0);
    if (activePage === "messages") setUnreadMsgs(0);
  }, [activePage, profile]);

  const refreshNavBadges = React.useCallback(() => {
    if (!isAuthenticated || !profile) return;

    const role = profile.role || "Student";
    const responsibilities = profile.responsibilities || [];
    const isAdmin = isAdminRole(role);
    const isEncadrant = isEncadrantRole(role);
    const isStudent = isStudentRole(role) || (!isAdmin && !isEncadrant);
    const isChefFiliere = hasChefFiliere(responsibilities);
    const isChefDept = hasChefDepartement(responsibilities);
    const userName = profile.name || "";

    Promise.all([
      fetchFromApi("/announcements/").catch(() => []),
      fetchFromApi("/defenses/").catch(() => []),
      fetchFromApi("/teams/").catch(() => []),
      fetchFromApi("/submissions/").catch(() => []),
    ]).then(async ([annsData, defsData, teamsData, subsData]) => {
      const anns = asApiList<any>(annsData);
      const defs = asApiList<any>(defsData);
      const teams = asApiList<any>(teamsData);
      const subs = asApiList<any>(subsData);

      let myTeam: any = null;
      let supervisedTeams: any[] = [];

      if (isStudent) {
        myTeam = teams.find((t: any) => t.members?.includes(userName)) || null;
      }
      if (isEncadrant) {
        const encData = await fetchFromApi("/auth/encadrant-students/").catch(() => ({ teams: [] }));
        supervisedTeams = asApiList<any>(encData.teams ?? encData);
      }

      const normStrLocal = (s: string) => (s || "").normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

      const scopeTeams = getViewerScopeTeams(teams, supervisedTeams, {
        isAdmin,
        isChefFiliere,
        isChefDept,
        isTeacher: isEncadrant,
      });

      const annCtx = {
        isAdmin,
        isStudent,
        isEncadrant,
        isChefFiliere,
        isChefDept,
        userName,
        myTeam,
        supervisedTeams,
        scopeTeams,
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
          return filterItemsByScopeTeams(defs, scopeTeams, "All", "All");
        }
        return myTeam ? defs.filter((d: any) => normStrLocal(d.team) === normStrLocal(myTeam.name)) : [];
      })();

      const visibleSubs = (() => {
        if (isAdmin) return subs;
        if (isEncadrant) {
          return filterItemsByScopeTeams(subs, scopeTeams, "All", "All");
        }
        return myTeam ? subs.filter((s: any) => normStrLocal(s.team) === normStrLocal(myTeam.name)) : [];
      })();

      if (activePage === "announcements") {
        markNavSectionSeen(profile, "announcements", visibleAnns);
        setUnreadAnns(0);
      } else {
        setUnreadAnns(countUnseenItems(visibleAnns, getLastSeenId(profile, "announcements")));
      }

      if (activePage === "defenses") {
        markNavSectionSeen(profile, "defenses", visibleDefs);
        setUnreadDefs(0);
      } else {
        setUnreadDefs(countUnseenItems(visibleDefs, getLastSeenId(profile, "defenses")));
      }

      if (activePage === "submissions") {
        markNavSectionSeen(profile, "submissions", visibleSubs);
        setUnreadSubs(0);
      } else {
        setUnreadSubs(countUnseenItems(visibleSubs, getLastSeenId(profile, "submissions")));
      }
    });
  }, [isAuthenticated, profile, activePage]);

  useEffect(() => {
    refreshNavBadges();
  }, [refreshNavBadges]);

  useEffect(() => {
    const onUpdated = () => refreshNavBadges();
    window.addEventListener(NAV_BADGES_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(NAV_BADGES_UPDATED_EVENT, onUpdated);
  }, [refreshNavBadges]);

  const fetchUnreadMessages = React.useCallback(() => {
    if (!isAuthenticated || !profile) return;
    const userName = profile.name || "";
    fetchFromApi("/messages/")
      .then((data) => {
        const list: any[] = asApiList<any>(data);
        if (activePage === "messages") {
          markNavSectionSeen(profile, "messages", list);
          setUnreadMsgs(0);
          return;
        }
        const lastSeenMsgId = getLastSeenId(profile, "messages");
        const count = list.filter((m) => {
          if ((Number(m.id) || 0) <= lastSeenMsgId) return false;
          if (m.chat_type === "team") return !m.is_read;
          return m.receiver === userName && !m.is_read;
        }).length;
        setUnreadMsgs(count);
      })
      .catch(() => {});
  }, [isAuthenticated, profile, activePage]);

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
  const [sendingNotif, setSendingNotif] = useState(false);
  const [markingRead, setMarkingRead] = useState(false);
  const [editingNotifId, setEditingNotifId] = useState<number | null>(null);
  const [editingNotifText, setEditingNotifText] = useState("");
  const [savingNotifEdit, setSavingNotifEdit] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const isAdminViewer = isAdminRole(profile?.role);

  function canDeleteNotif(n: { type?: string; sender?: number | null }) {
    if (!isAdminViewer || !profile?.id || n.type === "team_invite") return false;
    return n.sender === profile.id;
  }

  const fetchNotifs = React.useCallback(() => {
    if (!isAuthenticated) return;
    fetchFromApi("/notifications/")
      .then((data) => {
        if (Array.isArray(data)) setNotifs(data);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 15000);
    return () => clearInterval(interval);
  }, [fetchNotifs]);

  const unreadCount = notifs.filter((n) => n.unread).length;

  async function handleSendNotif(e: React.FormEvent) {
    e.preventDefault();
    const text = newText.trim();
    if (!text) {
      toast.error("Enter a notification message");
      return;
    }
    if (text.length > 255) {
      toast.error("Message must be 255 characters or fewer");
      return;
    }

    setSendingNotif(true);
    try {
      const res = await fetchFromApi("/notifications/broadcast/", {
        method: "POST",
        body: JSON.stringify({ text, audience: newAudience }),
      });
      toast.success(res.message || "Notification sent");
      setNewText("");
      setShowCompose(false);
      if (res.notification) {
        setNotifs((prev) => [res.notification, ...prev.filter((n) => n.id !== res.notification.id)]);
      }
      fetchNotifs();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to send notification");
    } finally {
      setSendingNotif(false);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setMarkingRead(true);
    try {
      await fetchFromApi("/notifications/mark-all-read/", { method: "POST", body: JSON.stringify({}) });
      setNotifs((prev) => prev.map((n) => ({ ...n, unread: false })));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to mark notifications as read");
    } finally {
      setMarkingRead(false);
    }
  }

  async function handleMarkOneRead(id: number) {
    const target = notifs.find((n) => n.id === id);
    if (!target?.unread) return;
    try {
      await fetchFromApi(`/notifications/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ unread: false }),
      });
      setNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false } : n)));
    } catch {
      /* ignore */
    }
  }

  async function handleDeleteNotif(id: number) {
    const target = notifs.find((n) => n.id === id);
    if (!target || !canDeleteNotif(target)) return;
    try {
      await fetchFromApi(`/notifications/${id}/`, { method: "DELETE" });
      setNotifs((prev) => prev.filter((n) => n.id !== id));
      if (editingNotifId === id) {
        setEditingNotifId(null);
        setEditingNotifText("");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete notification");
    }
  }

  function startEditNotif(n: { id: number; text: string; type?: string }) {
    if (!isAdminViewer || n.type === "team_invite") return;
    setEditingNotifId(n.id);
    setEditingNotifText(n.text);
  }

  async function handleSaveNotifEdit(e: React.FormEvent) {
    e.preventDefault();
    if (editingNotifId == null) return;
    const text = editingNotifText.trim();
    if (!text) {
      toast.error("Notification message is required");
      return;
    }
    setSavingNotifEdit(true);
    try {
      const updated = await fetchFromApi(`/notifications/${editingNotifId}/`, {
        method: "PATCH",
        body: JSON.stringify({ text }),
      });
      setNotifs((prev) => prev.map((n) => (n.id === editingNotifId ? { ...n, ...updated } : n)));
      setEditingNotifId(null);
      setEditingNotifText("");
      toast.success("Notification updated");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update notification");
    } finally {
      setSavingNotifEdit(false);
    }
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
      <div className="pointer-events-none absolute -left-40 top-1/4 h-[500px] w-[500px] rounded-full auth-blob blur-[140px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[500px] w-[500px] rounded-full auth-blob blur-[140px]" />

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
        className={`dashboard-sidebar-panel fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r backdrop-blur-xl transition-transform duration-300 lg:translate-x-0 ${sidebarW} ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Sidebar navigation"
      >
        {/* Logo header */}
        <div className={`flex h-20 shrink-0 items-center border-b border-sidebar-border px-4 ${collapsed ? "lg:justify-center" : ""} gap-3`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sidebar-accent">
            <GraduationCap className="h-5 w-5 text-primary" />
          </div>
          <div className={`min-w-0 overflow-hidden ${collapsed ? "lg:hidden" : ""}`}>
            <p className="truncate font-semibold leading-tight text-sidebar-foreground">PFE Manager</p>
            <p className="truncate text-sm text-sidebar-foreground/55">Academic System</p>
          </div>
        </div>

        {/* Collapse / expand toggle button */}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3.5 top-[5.5rem] z-40 hidden h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-dashboard-sidebar text-sidebar-foreground shadow-elegant transition hover:bg-secondary lg:flex"
        >
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
          )}
        </button>

        {/* Nav links */}
        <nav
          className="no-scrollbar flex-1 space-y-0.5 overflow-x-hidden overflow-y-auto px-2 py-4"
          aria-label="Dashboard navigation"
        >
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
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "sidebar-nav-muted"
                    }`}
                >
                  <item.icon className="h-5 w-5 shrink-0" />
                  <span className={`flex-1 truncate ${collapsed ? "lg:hidden" : ""}`}>{item.label}</span>
                  {badgeCount > 0 && !collapsed && (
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
          className={`flex shrink-0 items-center border-t border-sidebar-border p-3 transition hover:bg-sidebar-accent ${collapsed ? "lg:justify-center" : ""} gap-3`}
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
            <p className="truncate text-sm font-semibold text-sidebar-foreground">{profile.name}</p>
            <p className="text-xs text-sidebar-foreground/55">{profile.role} · View profile →</p>
          </div>
        </Link>
      </aside>

      {/* ── Main content ── */}
      <section className={`relative z-10 min-h-screen w-full min-w-0 transition-all duration-300 ${contentPadL}`}>
        {/* Header */}
        <header className="sticky top-0 z-10 flex min-h-16 flex-wrap items-center gap-3 border-b border-border bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-7 dark:bg-dashboard-page/80">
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
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <ThemeToggle />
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
                      {isAdminViewer && (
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
                      )}
                    </div>
                  </div>

                  {/* Compose form (admin only) */}
                  {isAdminViewer && showCompose && (
                    <form onSubmit={handleSendNotif} className="border-b border-border/60 bg-surface/60 p-4 space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Send New Notification</p>
                      <textarea
                        className="w-full resize-none rounded-lg border border-border/60 bg-dashboard-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
                        rows={3}
                        placeholder="Notification message…"
                        value={newText}
                        onChange={(e) => setNewText(e.target.value)}
                        maxLength={255}
                        required
                        autoFocus
                      />
                      <p className="text-right text-[10px] text-muted-foreground">{newText.length}/255</p>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <select
                          className="w-full flex-1 rounded-lg border border-border/60 bg-dashboard-card px-2 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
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
                          disabled={sendingNotif || !newText.trim()}
                          className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:bg-primary/80 disabled:opacity-60 sm:w-auto"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {sendingNotif ? "Sending…" : "Send"}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* List */}
                  <ul className="max-h-64 divide-y divide-border/40 overflow-y-auto no-scrollbar">
                    {notifs.length === 0 && (
                      <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                        No notifications yet
                      </li>
                    )}
                    {notifs.map((n) => (
                      <li
                        key={n.id}
                        className="group relative flex flex-col gap-2 px-4 py-3 hover:bg-surface/50 transition"
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => handleMarkOneRead(n.id)}
                            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.unread ? "bg-chart-3" : "bg-muted"}`}
                            aria-label={n.unread ? "Mark as read" : "Read"}
                          />
                          <div className="min-w-0 flex-1 pr-14">
                            {editingNotifId === n.id ? (
                              <form onSubmit={handleSaveNotifEdit} className="space-y-2" onClick={(e) => e.stopPropagation()}>
                                <textarea
                                  value={editingNotifText}
                                  onChange={(e) => setEditingNotifText(e.target.value)}
                                  maxLength={255}
                                  rows={2}
                                  className="w-full resize-none rounded-lg border border-border/60 bg-dashboard-card px-2 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
                                  autoFocus
                                />
                                <div className="flex gap-2">
                                  <button
                                    type="submit"
                                    disabled={savingNotifEdit}
                                    className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground"
                                  >
                                    <Check className="h-3 w-3" /> Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNotifId(null);
                                      setEditingNotifText("");
                                    }}
                                    className="rounded px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleMarkOneRead(n.id)}
                                  className="w-full text-left"
                                >
                                  <p className={`text-sm ${n.unread ? "font-semibold text-dashboard-foreground" : "text-muted-foreground"}`}>
                                    {n.text}
                                  </p>
                                </button>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {n.created_at ? new Date(n.created_at).toLocaleString() : "Just now"}
                                  {n.type === "sent" && (
                                    <span className="ml-2 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                                      Sent
                                    </span>
                                  )}
                                  {n.sender_name && n.type !== "sent" && (
                                    <span className="ml-2">· {n.sender_name}</span>
                                  )}
                                </p>
                              </>
                            )}
                          </div>
                          <div className="absolute right-2 top-3 flex items-center gap-0.5">
                            {isAdminViewer && editingNotifId !== n.id && n.type !== "team_invite" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEditNotif(n);
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground"
                                aria-label="Edit notification"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDeleteNotif(n) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteNotif(n.id);
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              aria-label="Delete notification"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            )}
                          </div>
                        </div>
                        {n.type === 'team_invite' && n.unread && (
                          <div className="flex gap-2 pl-5 mt-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleRespondNotif(n.id, 'accept')}
                              className="rounded bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary/20"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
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
                      disabled={unreadCount === 0 || markingRead}
                      className="text-xs text-chart-3 transition hover:text-chart-3/80 disabled:opacity-40 disabled:pointer-events-none"
                      onClick={handleMarkAllRead}
                    >
                      {markingRead ? "Updating…" : "Mark all as read"}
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
          className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:w-fit"
          type="button"
          onClick={onAction}
        >
          <span className="text-lg leading-none">+</span> {actionLabel}
        </button>
      ) : null}
    </header>
  );
}
