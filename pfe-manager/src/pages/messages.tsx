import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Send, Search, MessageSquare, Plus, Check, CheckCheck, X, ChevronLeft, Users, Pencil, Trash2 } from "lucide-react";
import { DashboardLayout } from "@/components/pfe/DashboardLayout";
import { UserProfileModal } from "@/components/pfe/UserProfileModal";
import { fetchFromApi } from "@/api";
import { resolveUserProfile, loadUserDirectory, type DirectoryUser } from "@/lib/userDirectory";
import { matchesUserSearchQuery, startsWithSearch } from "@/lib/searchMatch";
import { isAdminRole, isTeacherRole } from "@/lib/roles";
import { markNavSectionSeen, notifyNavBadgesUpdated } from "@/lib/navBadges";
import { useUser } from "@/context/UserContext";
import { toast } from "sonner";

// ─── Types ────────────────────────────────────────────────────────────────────
type ChatKind = "direct" | "team";

type Msg = {
  id: number;
  chat_type?: ChatKind;
  sender: string;
  receiver: string;
  content: string;
  timestamp: string;
  is_read: boolean;
};

type ChatTarget = {
  kind: ChatKind;
  label: string;
};

type TeamGroup = {
  name: string;
  filiere?: string;
  members?: string[];
  encadrant?: string;
  status?: string;
};

type Contact = {
  key: string;
  kind: ChatKind;
  name: string;
  initials: string;
  color: string;
  lastMsg: string;
  lastTime: string;
  unread: number;
  subtitle?: string;
};

type MessageUser = {
  displayName: string;
  email?: string;
  apogee?: string;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const COLORS = [
  "bg-violet-500","bg-indigo-500","bg-blue-500","bg-cyan-500",
  "bg-teal-500","bg-emerald-500","bg-orange-500","bg-rose-500",
];

function colorFor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffff;
  return COLORS[h % COLORS.length];
}

function initials(name: string) {
  return name.split(" ").map(p => p[0]).join("").slice(0, 2).toUpperCase();
}

function fmtTime(ts: string) {
  if (!ts) return "";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  const now = new Date();
  const diffH = (now.getTime() - d.getTime()) / 3_600_000;
  if (diffH < 24 && now.getDate() === d.getDate())
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (diffH < 48) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

function fmtFull(ts: string) {
  if (!ts) return "";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

const normName = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function samePerson(a: string, b: string) {
  return normName(a) === normName(b);
}

function otherPartyDirect(me: string, m: Msg): string {
  if (samePerson(m.sender, me)) return m.receiver;
  if (samePerson(m.receiver, me)) return m.sender;
  return m.sender === me ? m.receiver : m.sender;
}

function isTeamMsg(m: Msg) {
  return m.chat_type === "team";
}

// ─── Avatar ───────────────────────────────────────────────────────────────────
function Avatar({ name, size = 10, team = false }: { name: string; size?: number; team?: boolean }) {
  const cls = `flex shrink-0 items-center justify-center rounded-full ${team ? "bg-primary/90" : colorFor(name)} text-white font-bold select-none`;
  const sz = `h-${size} w-${size}`;
  const fs = size >= 12 ? "text-base" : "text-xs";
  if (team) {
    const iconSz = size >= 10 ? "h-5 w-5" : "h-4 w-4";
    return (
      <div className={`${cls} ${sz}`}>
        <Users className={iconSz} />
      </div>
    );
  }
  return <div className={`${cls} ${sz} ${fs}`}>{initials(name)}</div>;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function MessagesPage() {
  const { profile } = useUser();
  const me = profile?.name || "";
  const isAdmin = isAdminRole(profile?.role);
  const isTeacher = isTeacherRole(profile?.role);
  const canDirectMessage = isAdmin || isTeacher;

  const [messages, setMessages] = useState<Msg[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [messageUsers, setMessageUsers] = useState<MessageUser[]>([]);
  const [teamGroups, setTeamGroups] = useState<TeamGroup[]>([]);
  const [allowedNames, setAllowedNames] = useState<string[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [activeChat, setActiveChat] = useState<ChatTarget | null>(null);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState<MessageUser[]>([]);
  const [teamResults, setTeamResults] = useState<TeamGroup[]>([]);
  const [showNewChat, setShowNewChat] = useState(false);
  const [sending, setSending] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [msgActionLoading, setMsgActionLoading] = useState(false);
  const [userDirectory, setUserDirectory] = useState<DirectoryUser[]>([]);
  const [profileUser, setProfileUser] = useState<DirectoryUser | null>(null);
  const [showTeamMembers, setShowTeamMembers] = useState(true);
  const [mobileShowList, setMobileShowList] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchMessages = useCallback(async () => {
    try {
      const data = await fetchFromApi("/messages/");
      const list: Msg[] = Array.isArray(data) ? data : (data?.results ?? []);
      setMessages(list);
      window.dispatchEvent(new CustomEvent("pfe-messages-updated"));
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    if (!profile || messages.length === 0) return;
    markNavSectionSeen(profile, "messages", messages);
    notifyNavBadgesUpdated();
  }, [profile, messages]);

  useEffect(() => {
    fetchMessages();
    pollRef.current = setInterval(fetchMessages, 4000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchMessages]);

  useEffect(() => {
    loadUserDirectory(fetchFromApi, {
      role: profile?.role,
      filiere: profile?.filiere,
      filieres: profile?.filieres,
      email: profile?.email,
      name: profile?.name,
    }).then(setUserDirectory).catch(() => {});
  }, [profile?.role, profile?.filiere, profile?.filieres, profile?.email, profile?.name]);

  const loadContacts = useCallback(async (token: { cancelled: boolean }) => {
    const norm = (s: string) =>
      (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

    const map = new Map<string, MessageUser>();
    const addUser = (displayName: string, email = "", apogee = "") => {
      const name = (displayName || "").trim();
      if (!name || norm(name) === norm(me)) return;
      map.set(norm(name), { displayName: name, email: email.trim(), apogee: apogee.trim() });
    };

    setUsersLoading(true);

    try {
      let teams: TeamGroup[] = [];
      try {
        const data = await fetchFromApi("/messages/allowed-contacts/");
        const names: string[] = Array.isArray(data?.contacts) ? data.contacts : [];
        names.forEach((n) => addUser(n));
        teams = Array.isArray(data?.teams) ? data.teams : [];

        const details: any[] = Array.isArray(data?.contact_details) ? data.contact_details : [];
        if (details.length > 0) {
          setUserDirectory((prev) => {
            const dirMap = new Map(prev.map((u) => [norm(u.full_name), u]));
            details.forEach((d: any) => {
              const name = (d.full_name || "").trim();
              if (!name) return;
              dirMap.set(norm(name), {
                full_name: name,
                email: (d.email || "").trim(),
                role: d.role || "",
                code_apogee: d.code_apogee || "",
                responsibilities: d.responsibilities || [],
                filiere: d.filiere || "",
                department: d.department || "",
                is_active: d.is_active !== false,
              });
            });
            return [...dirMap.values()];
          });
        }
      } catch {
        throw new Error("contacts");
      }

      const usersList = [...map.values()].sort((a, b) =>
        a.displayName.localeCompare(b.displayName)
      );
      if (token.cancelled) return;
      setMessageUsers(usersList);
      setAllowedNames(usersList.map((u) => u.displayName));
      setTeamGroups(teams);
    } catch {
      if (token.cancelled) return;
      setAllowedNames([]);
      setMessageUsers([]);
      setTeamGroups([]);
      toast.error("Failed to load contacts for messaging");
    } finally {
      if (!token.cancelled) setUsersLoading(false);
    }
  }, [me]);

  useEffect(() => {
    const token = { cancelled: false };
    loadContacts(token);
    return () => { token.cancelled = true; };
  }, [loadContacts]);

  const allowedDirectSet = useMemo(
    () => new Set(allowedNames.map((n) => normName(n))),
    [allowedNames]
  );

  const isAllowedDirect = useCallback(
    (name: string) => allowedDirectSet.has(normName(name)),
    [allowedDirectSet]
  );

  useEffect(() => {
    const map = new Map<string, Contact>();

    const ensureContact = (name: string, kind: ChatKind, subtitle?: string) => {
      const key = kind === "team" ? `team:${normName(name)}` : `user:${normName(name)}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          kind,
          name,
          initials: kind === "team" ? "TM" : initials(name),
          color: kind === "team" ? "bg-primary" : colorFor(name),
          lastMsg: "",
          lastTime: "",
          unread: 0,
          subtitle,
        });
      }
      return map.get(key)!;
    };

    teamGroups.forEach((t) => {
      const sub = [
        t.filiere,
        t.members?.length ? `${t.members.length} members` : "",
      ].filter(Boolean).join(" · ");
      ensureContact(t.name, "team", sub || undefined);
    });

    allowedNames.forEach((name) => {
      ensureContact(name, "direct");
    });

    const sorted = [...messages].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
    for (const m of sorted) {
      if (isTeamMsg(m)) {
        const teamName = m.receiver;
        const key = `team:${normName(teamName)}`;
        const existing = ensureContact(teamName, "team");
        const unread = !samePerson(m.sender, me) && !m.is_read ? existing.unread + 1 : existing.unread;
        map.set(key, { ...existing, lastMsg: m.content, lastTime: m.timestamp, unread });
      } else {
        const other = otherPartyDirect(me, m);
        if (!isAllowedDirect(other)) continue;
        const key = `user:${normName(other)}`;
        const existing = ensureContact(other, "direct");
        const unread =
          !samePerson(m.sender, me) && !m.is_read ? existing.unread + 1 : existing.unread;
        map.set(key, { ...existing, lastMsg: m.content, lastTime: m.timestamp, unread });
      }
    }

    const sorted2 = [...map.values()].sort((a, b) => {
      if (a.lastTime && b.lastTime) {
        return new Date(b.lastTime).getTime() - new Date(a.lastTime).getTime();
      }
      if (a.lastTime) return -1;
      if (b.lastTime) return 1;
      return a.name.localeCompare(b.name);
    });
    setContacts(sorted2);
    setActiveChat((prev) => prev ?? (sorted2[0] ? { kind: sorted2[0].kind, label: sorted2[0].name } : null));
  }, [messages, me, allowedNames, teamGroups, isAllowedDirect]);

  useEffect(() => {
    if (activeChat) setMobileShowList(false);
    if (activeChat?.kind === "team") setShowTeamMembers(true);
  }, [activeChat]);

  useEffect(() => {
    if (activeChat?.kind === "direct" && !canDirectMessage) {
      setActiveChat(
        teamGroups[0] ? { kind: "team", label: teamGroups[0].name } : null
      );
    }
  }, [activeChat, canDirectMessage, teamGroups]);

  const thread = messages
    .filter((m) => {
      if (!activeChat) return false;
      if (activeChat.kind === "team") {
        return isTeamMsg(m) && samePerson(m.receiver, activeChat.label);
      }
      return (
        !isTeamMsg(m) &&
        ((samePerson(m.sender, me) && samePerson(m.receiver, activeChat.label)) ||
          (samePerson(m.receiver, me) && samePerson(m.sender, activeChat.label)))
      );
    })
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread.length, activeChat?.label, activeChat?.kind]);

  useEffect(() => {
    if (!activeChat) return;
    if (activeChat.kind === "team") {
      const hasUnread = messages.some(
        (m) => isTeamMsg(m) && samePerson(m.receiver, activeChat.label) && !m.is_read
      );
      if (hasUnread) {
        fetchFromApi("/messages/mark-team-read/", {
          method: "POST",
          body: JSON.stringify({ team: activeChat.label }),
        })
          .then(() => {
            setMessages((prev) =>
              prev.map((m) =>
                isTeamMsg(m) && samePerson(m.receiver, activeChat.label)
                  ? { ...m, is_read: true }
                  : m
              )
            );
            window.dispatchEvent(new CustomEvent("pfe-messages-updated"));
          })
          .catch(() => {});
      }
      return;
    }

    messages
      .filter(
        (m) =>
          !isTeamMsg(m) &&
          samePerson(m.sender, activeChat.label) &&
          samePerson(m.receiver, me) &&
          !m.is_read
      )
      .forEach((m) => {
        fetchFromApi(`/messages/${m.id}/`, {
          method: "PATCH",
          body: JSON.stringify({ is_read: true }),
        })
          .then(() => window.dispatchEvent(new CustomEvent("pfe-messages-updated")))
          .catch(() => {});
      });
  }, [activeChat, messages, me]);

  useEffect(() => {
    cancelEditMessage();
  }, [activeChat?.kind, activeChat?.label]);

  async function handleSend() {
    const text = input.trim();
    if (!text || !activeChat || sending) return;
    setSending(true);
    setInput("");

    const tempId = -Date.now();
    const optimistic: Msg = {
      id: tempId,
      chat_type: activeChat.kind,
      sender: me,
      receiver: activeChat.label,
      content: text,
      timestamp: new Date().toISOString(),
      is_read: false,
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      const newMsg = await fetchFromApi("/messages/", {
        method: "POST",
        body: JSON.stringify({
          receiver: activeChat.label,
          content: text,
          chat_type: activeChat.kind,
        }),
      });
      setMessages((prev) => prev.map((m) => (m.id === tempId ? newMsg : m)));
    } catch (err: any) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInput(text);
      toast.error(err?.message || "Failed to send message");
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function startEditMessage(msg: Msg) {
    setEditingMsgId(msg.id);
    setEditText(msg.content);
  }

  function cancelEditMessage() {
    setEditingMsgId(null);
    setEditText("");
  }

  async function handleSaveEdit(msgId: number) {
    const text = editText.trim();
    if (!text || msgActionLoading) return;
    setMsgActionLoading(true);
    try {
      const updated = await fetchFromApi(`/messages/${msgId}/`, {
        method: "PATCH",
        body: JSON.stringify({ content: text }),
      });
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, ...updated } : m)));
      cancelEditMessage();
      toast.success("Message updated");
      window.dispatchEvent(new CustomEvent("pfe-messages-updated"));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to edit message");
    } finally {
      setMsgActionLoading(false);
    }
  }

  async function handleDeleteMessage(msgId: number) {
    if (msgActionLoading) return;
    setMsgActionLoading(true);
    try {
      await fetchFromApi(`/messages/${msgId}/`, { method: "DELETE" });
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      if (editingMsgId === msgId) cancelEditMessage();
      toast.success("Message deleted");
      window.dispatchEvent(new CustomEvent("pfe-messages-updated"));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete message");
    } finally {
      setMsgActionLoading(false);
    }
  }

  function matchesNewChatSearch(q: string, u: MessageUser): boolean {
    return matchesUserSearchQuery(q, { name: u.displayName, email: u.email, code_apogee: u.apogee });
  }

  useEffect(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) {
      setUserResults([]);
      setTeamResults([]);
      return;
    }
    const users = messageUsers
      .filter((u) => matchesNewChatSearch(q, u))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .slice(0, 10);
    setUserResults(users);

    const teams = teamGroups
      .filter((t) => startsWithSearch(q, t.name))
      .slice(0, 8);
    setTeamResults(teams);
  }, [userSearch, messageUsers, teamGroups]);

  function openContactProfile(name: string, fallbackFiliere = "") {
    setProfileUser(resolveUserProfile(userDirectory, name, fallbackFiliere));
  }

  function startChat(target: ChatTarget) {
    if (target.kind === "team") {
      const ok = teamGroups.some((t) => normName(t.name) === normName(target.label));
      if (!ok) {
        toast.error("You cannot message this team");
        return;
      }
    } else {
      if (!canDirectMessage) {
        toast.error("Use your team group to message — no direct chats");
        return;
      }
      if (!isAllowedDirect(target.label)) {
        toast.error("You cannot message this person directly");
        return;
      }
    }
    setActiveChat(target);
    setMobileShowList(false);
    setShowNewChat(false);
    setUserSearch("");
    setUserResults([]);
    setTeamResults([]);
  }

  const searchPlaceholder = isAdmin
    ? "Search teams or encadrants…"
    : isTeacher
      ? "Search teams or admins…"
      : "Search your team…";

  const emptyContactsHint = isAdmin
    ? "Team groups for students — direct chat with encadrants only"
    : isTeacher
      ? "Team groups for students — direct chat with admins only"
      : "Message your team group only";


  const directSectionLabel = isAdmin ? "Encadrants" : "Admins";

  const filtered = contacts.filter((c) => startsWithSearch(search, c.name));
  const teamContacts = filtered.filter((c) => c.kind === "team");
  const directContacts = filtered.filter((c) => c.kind === "direct");

  const activeTeamMeta =
    activeChat?.kind === "team"
      ? teamGroups.find((t) => normName(t.name) === normName(activeChat.label))
      : null;

  function dateSep(ts: string) {
    const d = new Date(ts);
    const now = new Date();
    const diff = (now.getTime() - d.getTime()) / 86_400_000;
    if (diff < 1 && now.getDate() === d.getDate()) return "Today";
    if (diff < 2) return "Yesterday";
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  }

  function renderContactRow(c: Contact) {
    const isActive = activeChat && c.kind === activeChat.kind && normName(c.name) === normName(activeChat.label);
    return (
      <button
        key={c.key}
        type="button"
        onClick={() => {
          setActiveChat({ kind: c.kind, label: c.name });
          setMobileShowList(false);
        }}
        className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${isActive ? "bg-primary/10 border-r-2 border-primary" : "hover:bg-surface/60"}`}
      >
        <div className="relative shrink-0">
          <Avatar name={c.name} size={10} team={c.kind === "team"} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-1">
            <span className={`truncate text-sm font-semibold ${isActive ? "text-primary" : "text-foreground"}`}>
              {c.kind === "team" ? `Team: ${c.name}` : (isAdmin ? `Encadrant: ${c.name}` : c.name)}
            </span>
            <span className="shrink-0 text-[10px] text-muted-foreground">{fmtTime(c.lastTime)}</span>
          </div>
          <p className={`mt-0.5 truncate text-xs ${c.unread > 0 ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
            {c.subtitle && !c.lastMsg ? c.subtitle : c.lastMsg || "No messages yet"}
          </p>
        </div>
        {c.unread > 0 && (
          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
            {c.unread}
          </span>
        )}
      </button>
    );
  }

  return (
    <DashboardLayout activePage="messages">
      <div className="flex h-[min(100dvh,calc(100vh-5rem))] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-border/50 bg-dashboard-card shadow-lg lg:flex-row">

        <aside
          className={`flex w-full shrink-0 flex-col border-border/50 lg:w-[min(300px,40%)] lg:max-w-[300px] lg:border-r ${
            mobileShowList && activeChat ? "hidden lg:flex" : "flex"
          } ${!mobileShowList && activeChat ? "border-b lg:border-b-0" : ""}`}
        >
          <div className="flex items-center justify-between border-b border-border/50 px-4 py-4">
            <h2 className="text-base font-bold text-foreground">Messages</h2>
            <button
              type="button"
              onClick={() => setShowNewChat((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground transition hover:bg-primary/80"
              title="New conversation"
            >
              {showNewChat ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            </button>
          </div>

          {showNewChat && (
            <div className="border-b border-border/50 p-3 space-y-2">
              <div className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <input
                  autoFocus
                  className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                  placeholder={searchPlaceholder}
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
              {!usersLoading && !userSearch.trim() && (teamGroups.length > 0 || (canDirectMessage && messageUsers.length > 0)) && (
                <p className="px-1 text-[11px] text-muted-foreground">
                  {teamGroups.length > 0 && `${teamGroups.length} team${teamGroups.length !== 1 ? "s" : ""}`}
                  {canDirectMessage && teamGroups.length > 0 && messageUsers.length > 0 && " · "}
                  {canDirectMessage && messageUsers.length > 0 && `${messageUsers.length} ${isAdmin ? "encadrant" : "admin"}${messageUsers.length !== 1 ? "s" : ""}`}
                  {" — type to search"}
                </p>
              )}
              {teamResults.length > 0 && (
                <div className="space-y-1">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Teams</p>
                  {teamResults.map((t) => (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => startChat({ kind: "team", label: t.name })}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface transition"
                    >
                      <Avatar name={t.name} size={8} team />
                      <div className="min-w-0">
                        <span className="text-sm font-medium text-foreground">{t.name}</span>
                        {t.members && (
                          <p className="text-[11px] text-muted-foreground">{t.members.length} members</p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {canDirectMessage && userResults.length > 0 && (
                <div className="space-y-1">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {directSectionLabel}
                  </p>
                  {userResults.map((u) => (
                    <button
                      key={u.displayName}
                      type="button"
                      onClick={() => startChat({ kind: "direct", label: u.displayName })}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-surface transition"
                    >
                      <Avatar name={u.displayName} size={8} />
                      <span className="text-sm font-medium text-foreground">{u.displayName}</span>
                    </button>
                  ))}
                </div>
              )}
              {usersLoading && userSearch.trim() && (
                <p className="px-2 text-xs text-muted-foreground">Loading…</p>
              )}
              {!usersLoading && userSearch.trim() && teamResults.length === 0 && (!canDirectMessage || userResults.length === 0) && (
                <p className="px-2 text-xs text-muted-foreground">
                  {teamGroups.length === 0 && (!canDirectMessage || messageUsers.length === 0)
                    ? emptyContactsHint
                    : `No match for "${userSearch.trim()}"`}
                </p>
              )}
            </div>
          )}

          <div className="px-3 py-2 border-b border-border/50">
            <div className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <input
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                placeholder="Search conversations…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto">
            {filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-3 px-4 py-16 text-center text-muted-foreground">
                <MessageSquare className="h-8 w-8 opacity-30" />
                <p className="text-sm">No conversations yet</p>
                <p className="text-xs">{emptyContactsHint}</p>
              </div>
            )}
            {teamContacts.length > 0 && (
              <>
                <p className="sticky top-0 z-10 bg-dashboard-card/95 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">
                  Teams (groups)
                </p>
                {teamContacts.map(renderContactRow)}
              </>
            )}
            {canDirectMessage && directContacts.length > 0 && (
              <>
                {teamContacts.length > 0 && (
                  <p className="sticky top-0 z-10 bg-dashboard-card/95 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">
                    {directSectionLabel}
                  </p>
                )}
                {directContacts.map(renderContactRow)}
              </>
            )}
          </nav>
        </aside>

        {activeChat ? (
          <div
            className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
              mobileShowList ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="flex items-center gap-2 border-b border-border/50 px-3 py-2 sm:px-5 sm:py-3.5">
              <button
                type="button"
                onClick={() => setMobileShowList(true)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface lg:hidden"
                aria-label="Back to conversations"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              {activeChat.kind === "team" ? (
                <button
                  type="button"
                  onClick={() => setShowTeamMembers((v) => !v)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left transition hover:opacity-90"
                >
                  <Avatar name={activeChat.label} size={10} team />
                  <div>
                    <p className="text-sm font-bold text-foreground">Team: {activeChat.label}</p>
                    <p className="text-xs text-chart-3">
                      {activeTeamMeta?.members?.length
                        ? `${activeTeamMeta.members.length} members — tap for profiles`
                        : "Group chat — tap for team info"}
                    </p>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openContactProfile(activeChat.label)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left transition hover:opacity-90"
                >
                  <Avatar name={activeChat.label} size={10} />
                  <div>
                    <p className="text-sm font-bold text-foreground">{activeChat.label}</p>
                    <p className="text-xs text-chart-3">Click to view profile</p>
                  </div>
                </button>
              )}
            </div>

            {activeChat.kind === "team" && showTeamMembers && (
              <div className="border-b border-border/50 bg-surface/40 px-3 py-3 sm:px-5">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Team members
                </p>
                <div className="flex flex-wrap gap-2">
                  {(activeTeamMeta?.members || []).length === 0 && (
                    <span className="text-xs text-muted-foreground">No members listed</span>
                  )}
                  {(activeTeamMeta?.members || []).map((member) => (
                    <button
                      key={member}
                      type="button"
                      onClick={() =>
                        openContactProfile(member, activeTeamMeta?.filiere || "")
                      }
                      className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-dashboard-card px-3 py-1.5 text-xs font-medium transition hover:border-chart-3/50 hover:bg-chart-3/10"
                    >
                      <Avatar name={member} size={6} />
                      {member}
                    </button>
                  ))}
                  {activeTeamMeta?.encadrant && (
                    <button
                      type="button"
                      onClick={() =>
                        openContactProfile(activeTeamMeta.encadrant || "", activeTeamMeta?.filiere || "")
                      }
                      className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-300 transition hover:bg-purple-500/20"
                    >
                      View encadrant: {activeTeamMeta.encadrant}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1 sm:px-5">
              {thread.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-surface">
                    <MessageSquare className="h-7 w-7 opacity-40" />
                  </div>
                  <p className="text-sm">
                    {activeChat.kind === "team"
                      ? "No team messages yet — write to the whole group"
                      : "No messages yet — say hello!"}
                  </p>
                </div>
              )}

              {thread.map((msg, i) => {
                const isMe = samePerson(msg.sender, me);
                const showDate = i === 0 || dateSep(msg.timestamp) !== dateSep(thread[i - 1].timestamp);
                const showAvatar =
                  activeChat.kind === "team"
                    ? !isMe && (i === thread.length - 1 || !samePerson(thread[i + 1].sender, msg.sender))
                    : !isMe && (i === thread.length - 1 || thread[i + 1].sender !== msg.sender);
                const grouped =
                  i > 0 &&
                  (activeChat.kind === "team"
                    ? samePerson(thread[i - 1].sender, msg.sender)
                    : thread[i - 1].sender === msg.sender);

                return (
                  <div key={msg.id}>
                    {showDate && (
                      <div className="flex items-center justify-center py-3">
                        <span className="rounded-full bg-surface px-3 py-1 text-[10px] font-medium text-muted-foreground">
                          {dateSep(msg.timestamp)}
                        </span>
                      </div>
                    )}
                    <div className={`flex items-end gap-2 ${isMe ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-3"}`}>
                      {!isMe && (
                        <div className="w-7 shrink-0">
                          {showAvatar && (
                            activeChat.kind === "team" ? (
                              <Avatar name={msg.sender} size={7} />
                            ) : (
                              <Avatar name={msg.sender} size={7} />
                            )
                          )}
                        </div>
                      )}

                      <div className={`group relative max-w-[65%] ${isMe ? "items-end" : "items-start"} flex flex-col`}>
                        {activeChat.kind === "team" && !isMe && !grouped && (
                          <button
                            type="button"
                            onClick={() =>
                              openContactProfile(msg.sender, activeTeamMeta?.filiere || "")
                            }
                            className="mb-0.5 px-1 text-[10px] font-medium text-chart-3 hover:underline text-left"
                          >
                            {msg.sender}
                          </button>
                        )}
                        {editingMsgId === msg.id ? (
                          <div className="w-full min-w-[200px] space-y-2 rounded-2xl border border-border/60 bg-surface p-2">
                            <textarea
                              className="w-full resize-none rounded-lg border border-border/60 bg-dashboard-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                              rows={3}
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              disabled={msgActionLoading}
                              autoFocus
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={cancelEditMessage}
                                disabled={msgActionLoading}
                                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:bg-secondary"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(msg.id)}
                                disabled={!editText.trim() || msgActionLoading}
                                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/85 disabled:opacity-50"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div
                              className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm break-words
                          ${isMe
                            ? "bg-primary text-primary-foreground rounded-br-sm"
                            : "bg-surface text-foreground rounded-bl-sm border border-border/40"
                          }
                          ${grouped && isMe ? "rounded-tr-2xl" : ""}
                          ${grouped && !isMe ? "rounded-tl-2xl" : ""}
                        `}
                            >
                              {msg.content}
                            </div>
                            {isMe && msg.id > 0 && (
                              <div className="mt-1 flex gap-1 sm:opacity-0 sm:transition sm:group-hover:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => startEditMessage(msg)}
                                  disabled={msgActionLoading}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium text-muted-foreground transition hover:bg-surface hover:text-foreground"
                                  aria-label="Edit message"
                                >
                                  <Pencil className="h-3 w-3" /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMessage(msg.id)}
                                  disabled={msgActionLoading}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium text-destructive transition hover:bg-destructive/10"
                                  aria-label="Delete message"
                                >
                                  <Trash2 className="h-3 w-3" /> Delete
                                </button>
                              </div>
                            )}
                          </>
                        )}
                        <div className={`mt-0.5 flex items-center gap-1 px-1 text-[10px] text-muted-foreground ${isMe ? "flex-row-reverse" : ""}`}>
                          <span>{fmtFull(msg.timestamp)}</span>
                          {isMe && activeChat.kind === "direct" && (
                            msg.is_read
                              ? <CheckCheck className="h-3 w-3 text-primary" />
                              : <Check className="h-3 w-3" />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            <div className="border-t border-border/50 p-4">
              <div className="flex items-center gap-3">
                <input
                  ref={inputRef}
                  className="flex-1 rounded-2xl border border-border/60 bg-surface px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
                  placeholder={
                    activeChat.kind === "team"
                      ? `Message team ${activeChat.label}…`
                      : `Message ${activeChat.label}…`
                  }
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  disabled={sending}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!input.trim() || sending}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground transition hover:bg-primary/85 disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Send"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-muted-foreground">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-surface">
              <MessageSquare className="h-9 w-9 opacity-30" />
            </div>
            <div className="text-center">
              <p className="text-base font-semibold text-foreground">Your Messages</p>
              <p className="mt-1 text-sm">
                Select a team group
                {canDirectMessage ? (isAdmin ? " or an encadrant" : " or an admin") : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewChat(true)}
              className="mt-2 flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/85"
            >
              <Plus className="h-4 w-4" /> New Message
            </button>
          </div>
        )}
      </div>

      {profileUser && (
        <UserProfileModal user={profileUser} onClose={() => setProfileUser(null)} />
      )}
    </DashboardLayout>
  );
}
