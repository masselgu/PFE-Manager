import { useState, useRef, useEffect } from "react";
import { MessageSquare, Send, Plus } from "lucide-react";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { toast } from "sonner";

type Message = { from: "me" | "other"; text: string; time: string };
type Conv = { id: number; name: string; role: string; initials: string; lastMessage: string; time: string; unread: number; messages: Message[]; };

const initial: Conv[] = [
  { id: 1, name: "Achraf Benali", role: "Student · wlad lkhayriya", initials: "AB", lastMessage: "Can we push the report deadline?", time: "2m ago", unread: 2,
    messages: [
      { from: "other", text: "Hello Prof, can we discuss our topic progress?", time: "Yesterday" },
      { from: "me",    text: "Sure! What's your update on the AI module?", time: "Yesterday" },
      { from: "other", text: "We've completed the data pipeline. Working on the UI now.", time: "Yesterday" },
      { from: "me",    text: "Great progress! Make sure to push the code to the repo.", time: "10:00" },
      { from: "other", text: "Can we push the report deadline?", time: "10:30" },
    ],
  },
  { id: 2, name: "Sara Karim", role: "Student · wlad lkhayriya", initials: "SK", lastMessage: "Report v2 has been uploaded.", time: "1h ago", unread: 0,
    messages: [
      { from: "other", text: "Good morning! I've completed the introduction chapter.", time: "09:00" },
      { from: "me",    text: "Well done! Please review the references section.", time: "09:15" },
      { from: "other", text: "Report v2 has been uploaded.", time: "09:45" },
    ],
  },
  { id: 3, name: "Prof. Mohammed Alami", role: "Teacher · Informatique", initials: "MA", lastMessage: "The jury list is confirmed.", time: "3h ago", unread: 1,
    messages: [
      { from: "other", text: "Hi, I've reviewed the topic proposals for GI.", time: "Yesterday" },
      { from: "me",    text: "Thank you! Any revisions needed?", time: "Yesterday" },
      { from: "other", text: "The jury list is confirmed.", time: "08:00" },
    ],
  },
  { id: 4, name: "Nadia Ouali", role: "Student · DataMinds", initials: "NO", lastMessage: "Our defense is scheduled for Apr 28.", time: "1d ago", unread: 0,
    messages: [
      { from: "other", text: "Hello, our defense is scheduled for Apr 28.", time: "Yesterday" },
      { from: "me",    text: "Perfect! Prepare your presentation slides.", time: "Yesterday" },
    ],
  },
];

function Avatar({ initials, size = "md" }: { initials: string; size?: "sm" | "md" }) {
  return (
    <div className={`flex shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground ${size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm"}`}>
      {initials}
    </div>
  );
}

export default function MessagesPage() {
  const [convs, setConvs]         = useState<Conv[]>(initial);
  const [activeId, setActiveId]   = useState(initial[0].id);
  const [input, setInput]         = useState("");
  const [newOpen, setNewOpen]     = useState(false);
  const [newName, setNewName]     = useState("");
  const [newRole, setNewRole]     = useState("");
  const [search, setSearch]       = useState("");
  const endRef                    = useRef<HTMLDivElement>(null);

  const active = convs.find((c) => c.id === activeId)!;
  const filtered = convs.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.role.toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeId, convs]);

  function handleSelect(id: number) {
    setActiveId(id);
    // Mark as read
    setConvs((prev) => prev.map((c) => c.id === id ? { ...c, unread: 0 } : c));
  }

  function handleSend() {
    const text = input.trim();
    if (!text) return;
    const time = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    setConvs((prev) => prev.map((c) =>
      c.id === activeId
        ? { ...c, messages: [...c.messages, { from: "me", text, time }], lastMessage: text, time: "Just now" }
        : c
    ));
    setInput("");
  }

  function handleNewConv(e: React.FormEvent) {
    e.preventDefault();
    const initials = newName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
    const newConv: Conv = { id: Date.now(), name: newName, role: newRole, initials, lastMessage: "No messages yet", time: "Now", unread: 0, messages: [] };
    setConvs((prev) => [newConv, ...prev]);
    setActiveId(newConv.id);
    toast.success(`Conversation with ${newName} started`);
    setNewOpen(false); setNewName(""); setNewRole("");
  }

  return (
    <DashboardLayout activePage="messages">
      <PageTitle title="Messages" subtitle="Direct communication between students and supervisors" actionLabel="New Message" onAction={() => setNewOpen(true)} />

      <div className="flex h-[calc(100vh-13rem)] min-h-[520px] overflow-hidden rounded-xl border border-border/60 bg-dashboard-card shadow-sm">
        {/* Sidebar */}
        <aside className="hidden w-72 shrink-0 flex-col border-r border-border/60 sm:flex">
          <div className="border-b border-border/60 p-3">
            <div className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-sm text-muted-foreground">
              <MessageSquare className="h-4 w-4 shrink-0" />
              <input
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                placeholder="Search conversations…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search conversations"
              />
            </div>
          </div>
          <nav className="flex-1 overflow-y-auto py-1">
            {filtered.map((c) => (
              <button key={c.id} type="button" onClick={() => handleSelect(c.id)}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition ${c.id === activeId ? "bg-surface" : "hover:bg-surface/50"}`}>
                <Avatar initials={c.initials} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="truncate text-sm font-semibold text-dashboard-foreground">{c.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{c.time}</span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{c.role}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.lastMessage}</p>
                </div>
                {c.unread > 0 && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-chart-3 text-[10px] font-bold text-white">{c.unread}</span>
                )}
              </button>
            ))}
            {filtered.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">No conversations found</p>}
          </nav>
          <div className="border-t border-border/60 p-3">
            <button type="button" onClick={() => setNewOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-border/60 bg-surface py-2 text-sm text-muted-foreground transition hover:text-foreground">
              <Plus className="h-4 w-4" /> New Conversation
            </button>
          </div>
        </aside>

        {/* Thread */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border/60 p-4">
            <Avatar initials={active.initials} />
            <div>
              <p className="text-sm font-bold text-dashboard-foreground">{active.name}</p>
              <p className="text-xs text-muted-foreground">{active.role}</p>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {active.messages.length === 0 && (
              <p className="py-16 text-center text-sm text-muted-foreground">No messages yet. Say hello!</p>
            )}
            {active.messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.from === "me" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-xs rounded-2xl px-4 py-2.5 text-sm ${msg.from === "me" ? "bg-primary text-primary-foreground rounded-tr-sm" : "bg-surface text-foreground rounded-tl-sm"}`}>
                  <p>{msg.text}</p>
                  <p className={`mt-1 text-right text-xs ${msg.from === "me" ? "text-primary-foreground/60" : "text-muted-foreground"}`}>{msg.time}</p>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          <div className="border-t border-border/60 p-4">
            <div className="flex items-center gap-3">
              <input
                className="flex-1 rounded-xl border border-border/60 bg-surface px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
                placeholder="Type a message…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                aria-label="Message input"
              />
              <button type="button" onClick={handleSend}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/80 disabled:opacity-50"
                disabled={!input.trim()}
                aria-label="Send message">
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* New Conversation Modal */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New Conversation">
        <form onSubmit={handleNewConv}>
          <Field label="Contact Name" id="msg-name">
            <input id="msg-name" className={inputCls} placeholder="e.g. Karim Mansouri" value={newName} onChange={(e) => setNewName(e.target.value)} required />
          </Field>
          <Field label="Role / Context" id="msg-role">
            <input id="msg-role" className={inputCls} placeholder="e.g. Student · Team Alpha" value={newRole} onChange={(e) => setNewRole(e.target.value)} required />
          </Field>
          <SubmitBtn label="Start Conversation" />
        </form>
      </Modal>
    </DashboardLayout>
  );
}
