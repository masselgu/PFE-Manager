import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  GraduationCap,
  Plus,
  Shield,
  Users,
  Pencil,
  Pin,
  Trash2,
  User,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog, Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { fetchFromApi, asApiList } from "@/api";
import { isAdminRole, isTeacherRole, isStudentRole, hasChefFiliere, hasChefDepartement } from "@/lib/roles";
import {
  canSeeAnnouncement,
  getViewerScopeTeams,
  normalizeAudience,
  sortAnnouncementsByDateThenId,
} from "@/lib/announcementVisibility";
import { AcademicWorkflow } from "@/components/pfe/AcademicWorkflow";
import { DashboardLayout } from "@/components/pfe/DashboardLayout";
import { useUser } from "@/context/UserContext";

const initialStats = [
  { label: "Departments", value: "0", icon: Building2, tone: "text-chart-3", bg: "bg-chart-3/15" },
  { label: "Filières", value: "0", icon: BookOpen, tone: "text-chart-4", bg: "bg-chart-4/15" },
  { label: "Teams", value: "0", icon: Users, tone: "text-success", bg: "bg-success/15" },
  { label: "Topics", value: "0", icon: FileText, tone: "text-warning", bg: "bg-warning/15" },
  { label: "Defenses", value: "0", icon: Shield, tone: "text-destructive", bg: "bg-destructive/15" },
  { label: "Approved", value: "0", icon: CheckCircle2, tone: "text-success", bg: "bg-success/15" },
];

type Milestone = { id: number; name: string; startDate: string; endDate: string; };

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const TODAY = Date.now();
const initialMilestones: Milestone[] = [
  {
    id: 1,
    name: "Final Report Submission",
    startDate: new Date(TODAY - 43 * MS_PER_DAY).toISOString().split("T")[0],
    endDate: new Date(TODAY + 59 * MS_PER_DAY).toISOString().split("T")[0]
  }
];

function loadMilestones() {
  try {
    const m = localStorage.getItem("pfe_milestones");
    if (m) return JSON.parse(m);
  } catch { }
  return initialMilestones;
}
function saveMilestones(m: Milestone[]) {
  try { localStorage.setItem("pfe_milestones", JSON.stringify(m)); } catch { }
}

type AnnouncementData = { id?: number; title: string; body: string; time: string; author?: string; };
type TeamData = { id?: number; name: string; supervisor?: string; encadrant?: string; status: string; members?: string[]; filiere?: string; };
type TopicData = {
  id?: number;
  title: string;
  description?: string;
  status: string;
  assignedTeam?: string | null;
  filiere?: string;
  proposer?: string;
  proposerType?: string;
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const { profile } = useUser();

  const isAdmin = isAdminRole(profile?.role);
  const isEncadrant = isTeacherRole(profile?.role);
  const isChefFiliere = hasChefFiliere(profile?.responsibilities);
  const isChefDept = hasChefDepartement(profile?.responsibilities);
  const isStudent = profile ? isStudentRole(profile.role) : false;

  const [stats, setStats] = useState(initialStats);
  const [activeStep, setActiveStep] = useState(0);
  const [activeYearLabel, setActiveYearLabel] = useState("2025-2026");
  const [topicOverview, setTopicOverview] = useState([
    ["Approved", "0 / 0", "0%", "bg-success"],
    ["Pending Review", "0 / 0", "0%", "bg-warning"],
    ["Submitted Teams", "0 / 0", "0%", "bg-chart-3"],
    ["Defenses Done", "0 / 0", "0%", "bg-chart-4"],
  ]);

  const [myStudentTopic, setMyStudentTopic] = useState<TopicData | null>(null);
  const [myStudentTeam, setMyStudentTeam] = useState<TeamData | null>(null);
  const [milestones, setMilestones] = useState<Milestone[]>(loadMilestones);
  const [openM, setOpenM] = useState(false);
  const [editM, setEditM] = useState<Milestone | null>(null);
  const [delM, setDelM] = useState<Milestone | null>(null);
  const [mName, setMName] = useState("");
  const [mStart, setMStart] = useState("");
  const [mEnd, setMEnd] = useState("");

  function openAddM() { setMName(""); setMStart(""); setMEnd(""); setOpenM(true); }
  function openEditM(m: Milestone) { setMName(m.name); setMStart(m.startDate); setMEnd(m.endDate); setEditM(m); }

  function handleSaveM(e: React.FormEvent) {
    e.preventDefault();
    if (new Date(mStart) >= new Date(mEnd)) {
      toast.error("End date must be after start date");
      return;
    }

    const payload = { name: mName, startDate: mStart, endDate: mEnd };
    const request = editM
      ? fetchFromApi(`/milestones/${editM.id}/`, { method: "PUT", body: JSON.stringify(payload) })
      : fetchFromApi("/milestones/", { method: "POST", body: JSON.stringify(payload) });

    request
      .then(() => {
        toast.success(editM ? "Milestone updated in DB" : "Milestone added to DB");
        fetchFromApi("/milestones/")
          .then((data: any) => {
            const list = Array.isArray(data) ? data : (data?.results ?? []);
            setMilestones(list);
            saveMilestones(list);
          })
          .catch(() => {});
        setEditM(null);
        setOpenM(false);
      })
      .catch(() => {
        // Fallback to localStorage
        let next: Milestone[];
        if (editM) {
          next = milestones.map((m) => m.id === editM.id ? { ...m, name: mName, startDate: mStart, endDate: mEnd } : m);
          toast.success("Milestone updated locally");
          setEditM(null);
        } else {
          next = [...milestones, { id: Date.now(), name: mName, startDate: mStart, endDate: mEnd }];
          toast.success("Milestone added locally");
          setOpenM(false);
        }
        setMilestones(next);
        saveMilestones(next);
      });
  }

  function handleDeleteM() {
    if (!delM) return;
    fetchFromApi(`/milestones/${delM.id}/`, { method: "DELETE" })
      .then(() => {
        toast.success("Milestone deleted from DB");
        fetchFromApi("/milestones/")
          .then((data: any) => {
            const list = Array.isArray(data) ? data : (data?.results ?? []);
            setMilestones(list);
            saveMilestones(list);
          })
          .catch(() => {});
      })
      .catch(() => {
        // Fallback to localStorage
        const next = milestones.filter((m) => m.id !== delM.id);
        setMilestones(next);
        saveMilestones(next);
        toast.success("Milestone deleted locally");
      })
      .finally(() => {
        setDelM(null);
      });
  }

  const [anns, setAnns] = useState<any[]>([]);
  const [openA, setOpenA] = useState(false);
  const [editA, setEditA] = useState<any | null>(null);
  const [delA, setDelA] = useState<any | null>(null);
  const [aTitle, setATitle] = useState("");
  const [aBody, setABody] = useState("");
  const [aAudience, setAAudience] = useState(isAdmin ? "All Users" : "My Teams");
  const [aPinned, setAPinned] = useState(false);


  function openAddA() { setATitle(""); setABody(""); setAAudience(isAdmin ? "All Users" : "My Teams"); setAPinned(false); setOpenA(true); }
  function openEditA(a: any) { setATitle(a.title); setABody(a.body); setAAudience(normalizeAudience(a.audience || "All Users")); setAPinned(!!a.pinned); setEditA(a); }
  async function handleSaveA(e: React.FormEvent) {
    e.preventDefault();
    try {
      const normalizedAud = normalizeAudience(aAudience);
      if (editA) {
        const updated = await fetchFromApi(`/announcements/${editA.id}/`, {
          method: "PATCH",
          body: JSON.stringify({ title: aTitle, body: aBody, audience: normalizedAud, pinned: aPinned }),
        });
        updated.audience = normalizeAudience(updated.audience ?? updated.audience_display ?? "");
        setAnns(anns.map((a) => a.id === editA.id ? { ...a, ...updated } : a));
        toast.success("Announcement updated");
        setEditA(null);
      } else {
        const now = new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
        const created = await fetchFromApi("/announcements/", {
          method: "POST",
          body: JSON.stringify({ title: aTitle, body: aBody, time: now, author: profile.name, audience: normalizedAud, pinned: aPinned }),
        });
        created.audience = normalizeAudience(created.audience ?? created.audience_display ?? "");
        setAnns(prev => [created, ...prev]);
        toast.success("Announcement posted");
        setOpenA(false);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to save announcement");
    }
  }
  async function handleDeleteA() {
    if (!delA) return;
    try {
      await fetchFromApi(`/announcements/${delA.id}/`, { method: "DELETE" });
      setAnns(anns.filter((a) => a.id !== delA.id));
      toast.success("Announcement deleted");
      setDelA(null);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete announcement");
    }
  }

  const [teams, setTeams] = useState<TeamData[]>([]);
  const [myEncadrantName, setMyEncadrantName] = useState("");

  const qaAdmin = [
    { icon: Building2, label: "Departments", tone: "text-chart-3", bg: "bg-chart-3/15", path: "/departments" },
    { icon: BookOpen, label: "Filières", tone: "text-chart-4", bg: "bg-chart-4/15", path: "/filieres" },
    { icon: Users, label: "Manage Users", tone: "text-success", bg: "bg-success/15", path: "/users" },
    { icon: BarChart3, label: "View Analytics", tone: "text-warning", bg: "bg-warning/15", path: "/analytics" },
  ];
  const qaEncadrant = [
    { icon: Users, label: "My Teams", tone: "text-chart-3", bg: "bg-chart-3/15", path: "/my-teams" },
    { icon: FileText, label: "Submissions", tone: "text-chart-4", bg: "bg-chart-4/15", path: "/submissions" },
    { icon: BookOpen, label: "All Topics", tone: "text-warning", bg: "bg-warning/15", path: "/topics" },
    { icon: BarChart3, label: "Announcements", tone: "text-success", bg: "bg-success/15", path: "/announcements" },
  ];
  const qaStudent = [
    { icon: Users, label: "My Team", tone: "text-chart-3", bg: "bg-chart-3/15", path: "/teams" },
    { icon: FileText, label: "My Submissions", tone: "text-chart-4", bg: "bg-chart-4/15", path: "/submissions" },
    { icon: BookOpen, label: "Available Topics", tone: "text-warning", bg: "bg-warning/15", path: "/topics" },
    { icon: BarChart3, label: "Announcements", tone: "text-success", bg: "bg-success/15", path: "/announcements" },
  ];
  const quickActions = isAdmin ? qaAdmin : (isEncadrant ? qaEncadrant : qaStudent);

  // Fetch active workflow step independently for ALL users — fast, no role gating
  useEffect(() => {
    fetchFromApi("/academic-years/")
      .then((res: any) => {
        const list = Array.isArray(res) ? res : (res?.results ?? []);
        const active = list.find((y: any) => y.active);
        if (active) {
          setActiveStep(active.step);
          setActiveYearLabel(active.label);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!profile) return;
    Promise.all([
      fetchFromApi("/departments/").catch(() => []),
      fetchFromApi("/filieres/").catch(() => []),
      fetchFromApi("/teams/").catch(() => []),
      fetchFromApi("/topics/").catch(() => []),
      fetchFromApi("/defenses/").catch(() => []),
      fetchFromApi("/announcements/").catch(() => []),
      fetchFromApi("/academic-years/").catch(() => []),
      fetchFromApi("/milestones/").catch(() => null),
    ]).then(async ([depsRaw, filsRaw, tmsRaw, topsRaw, defsRaw, fetchedAnns, ays, fetchedMilestones]) => {
      const deps = asApiList<any>(depsRaw);
      const fils = asApiList<any>(filsRaw);
      const tms = asApiList<any>(tmsRaw);
      const tops = asApiList<any>(topsRaw);
      const defs = asApiList<any>(defsRaw);
      const allAnns = asApiList<any>(fetchedAnns);

      let myEncadrant = "";
      let mySupervisedTeams: any[] = [];
      if (isEncadrant) {
        const encData = await fetchFromApi("/auth/encadrant-students/").catch(() => ({ teams: [] }));
        mySupervisedTeams = asApiList<any>(encData.teams ?? encData);
      }

      if (fetchedMilestones) {
        const mList = asApiList<any>(fetchedMilestones);
        if (mList.length > 0) {
          setMilestones(mList);
        } else {
          setMilestones(loadMilestones());
        }
      } else {
        setMilestones(loadMilestones());
      }

      if (isAdmin) {
        setStats([
          { label: "Departments", value: deps.length.toString(), icon: Building2, tone: "text-chart-3", bg: "bg-chart-3/15" },
          { label: "Filières", value: fils.length.toString(), icon: BookOpen, tone: "text-chart-4", bg: "bg-chart-4/15" },
          { label: "Teams", value: tms.length.toString(), icon: Users, tone: "text-success", bg: "bg-success/15" },
          { label: "Topics", value: tops.length.toString(), icon: FileText, tone: "text-warning", bg: "bg-warning/15" },
          { label: "Defenses", value: defs.filter((d: any) => d.status === "Done").length.toString(), icon: Shield, tone: "text-destructive", bg: "bg-destructive/15" },
          { label: "Approved", value: tops.filter((t: any) => t.status === "Approved" || t.status === "Accepted").length.toString(), icon: CheckCircle2, tone: "text-success", bg: "bg-success/15" },
        ]);
        setTeams(tms.slice(0, 2));
      } else if (isEncadrant) {
        const scopeTeams = getViewerScopeTeams(tms, mySupervisedTeams, {
          isAdmin: false,
          isChefFiliere,
          isChefDept,
          isTeacher: true,
        });
        const myDefs = defs.filter((d: any) => scopeTeams.some((team: any) => team.name === d.team));
        setStats([
          { label: "My Teams", value: scopeTeams.length.toString(), icon: Users, tone: "text-chart-3", bg: "bg-chart-3/15" },
          { label: "My Topics", value: tops.filter((t: any) => t.proposer === profile.name).length.toString(), icon: BookOpen, tone: "text-chart-4", bg: "bg-chart-4/15" },
          { label: "Teams' Defenses", value: myDefs.length.toString(), icon: Shield, tone: "text-warning", bg: "bg-warning/15" },
          { label: "Total Topics", value: tops.length.toString(), icon: FileText, tone: "text-success", bg: "bg-success/15" },
        ]);
        setTeams(scopeTeams.slice(0, 2));
      } else {
        const myTeam = tms.find((t: any) => t.members?.includes(profile.name)) || null;
        myEncadrant = myTeam?.supervisor || myTeam?.encadrant || "";
        setMyEncadrantName(myEncadrant);
        const myTopic = tops.find(
          (t: any) =>
            myTeam &&
            (t.assignedTeam === myTeam.name ||
              (myTeam.topic && t.title === myTeam.topic))
        );
        const myDefense = defs.find((d: any) => myTeam && d.team === myTeam.name) || null;

        const normStr = (s: string) => (s || "").normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const availableTopics = tops.filter((t: any) =>
          (t.status === "Approved" || t.status === "Accepted") &&
          !t.is_hidden &&
          !t.assignedTeam &&
          (normStr(t.filiere) === normStr(profile.filiere) || normStr(t.filiere) === normStr(profile.dept) || !profile.filiere)
        );

        setMyStudentTeam(myTeam || null);
        setMyStudentTopic(
          myTopic
            ? {
                id: myTopic.id,
                title: myTopic.title,
                description: myTopic.description,
                status: myTopic.status,
                assignedTeam: myTopic.assignedTeam,
                filiere: myTopic.filiere,
                proposer: myTopic.proposer,
                proposerType: myTopic.proposerType,
              }
            : null
        );

        setStats([
          { label: "My Team", value: myTeam ? myTeam.status : "No Team", icon: Users, tone: "text-chart-3", bg: "bg-chart-3/15" },
          { label: "My Topic", value: myTopic ? "Selected" : "Not Selected", icon: BookOpen, tone: "text-chart-4", bg: "bg-chart-4/15" },
          { label: "My Defense", value: myDefense ? myDefense.status : "Pending", icon: Shield, tone: "text-warning", bg: "bg-warning/15" },
          { label: "Available Topics", value: availableTopics.length.toString(), icon: FileText, tone: "text-success", bg: "bg-success/15" },
        ]);
        setTeams(myTeam ? [myTeam] : []);
      }

      // Topic Overview — scoped to encadrant's teams, or global for admin
      const scopeTeamsForOverview = isEncadrant
        ? getViewerScopeTeams(tms, mySupervisedTeams, {
            isAdmin: false,
            isChefFiliere,
            isChefDept,
            isTeacher: true,
          })
        : tms;
      const overviewTops = isEncadrant
        ? tops.filter((t: any) => scopeTeamsForOverview.some((st: any) => st.name === (t.assignedTeam || t.team)))
        : tops;
      const overviewTms = isEncadrant ? scopeTeamsForOverview : tms;
      const overviewDefs = isEncadrant
        ? defs.filter((d: any) => scopeTeamsForOverview.some((st: any) => st.name === d.team))
        : defs;

      const totalTops = overviewTops.length || 1;
      const totalOverviewTms = overviewTms.length || 1;
      const approvedTops = overviewTops.filter((t: any) => t.status === "Approved" || t.status === "Accepted").length;
      const pendingTops = overviewTops.filter((t: any) => t.status === "Proposed" || t.status === "Pending" || t.status === "Under Review").length;
      const submittedTms = overviewTms.filter((t: any) => t.status === "Submitted" || t.status === "Done").length;
      const defensesDone = overviewDefs.filter((d: any) => d.status === "Done").length;

      setTopicOverview([
        ["Approved", `${approvedTops} / ${overviewTops.length}`, `${Math.round((approvedTops / totalTops) * 100)}%`, "bg-success"],
        ["Pending Review", `${pendingTops} / ${overviewTops.length}`, `${Math.round((pendingTops / totalTops) * 100)}%`, "bg-warning"],
        ["Submitted Teams", `${submittedTms} / ${overviewTms.length}`, `${Math.round((submittedTms / totalOverviewTms) * 100)}%`, "bg-chart-3"],
        ["Defenses Done", `${defensesDone} / ${overviewTms.length}`, `${Math.round((defensesDone / totalOverviewTms) * 100)}%`, "bg-chart-4"],
      ]);

      const myTeamForStudent = tms.find((t: any) => t.members?.includes(profile.name)) || null;

      const mappedAnns = allAnns.map((a: any) => ({
        ...a,
        audience: normalizeAudience(a.audience ?? a.audience_display ?? ""),
      }));

      const annScopeTeams = isEncadrant
        ? getViewerScopeTeams(tms, mySupervisedTeams, {
            isAdmin: false,
            isChefFiliere,
            isChefDept,
            isTeacher: true,
          })
        : [];

      const annCtx = {
        isAdmin,
        isStudent,
        isEncadrant,
        isChefFiliere,
        isChefDept,
        userName: profile?.name || "",
        myTeam: myTeamForStudent,
        supervisedTeams: mySupervisedTeams,
        scopeTeams: annScopeTeams,
        allTeams: tms,
      };

      const visibleAnns = sortAnnouncementsByDateThenId(
        mappedAnns.filter((a: any) => canSeeAnnouncement(a, annCtx))
      );

      setAnns(visibleAnns.slice(0, 1));

      const aysList = Array.isArray(ays) ? ays : (ays?.results ?? []);
      const activeYear = aysList.find((y: any) => y.active);
      if (activeYear) {
        setActiveStep(activeYear.step);
        setActiveYearLabel(activeYear.label);
      }
    });
  }, [isAdmin, isEncadrant, isStudent, isChefFiliere, isChefDept, profile?.name, profile?.dept, profile?.filiere]);

  if (!profile) return null;

  const audienceOptions = isAdmin
    ? ["All Users", "Students", "Teachers", "Admins"]
    : ["My Teams", ...teams.map(t => t.name)];

  const AnnouncementForm = (
    <>
      <Field label="Title" id="a-title"><input id="a-title" className={inputCls} value={aTitle} onChange={e => setATitle(e.target.value)} required /></Field>
      <Field label="Content" id="a-body"><textarea id="a-body" className={inputCls} value={aBody} onChange={e => setABody(e.target.value)} required rows={3} /></Field>
      <Field label="Audience" id="a-aud">
        <select id="a-aud" className={inputCls} value={aAudience} onChange={e => setAAudience(e.target.value)}>
          {audienceOptions.map(a => <option key={a}>{a}</option>)}
        </select>
      </Field>
      <label className="mb-5 flex cursor-pointer items-center gap-3 rounded-lg border border-border/60 bg-surface px-4 py-3 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-primary" checked={aPinned} onChange={e => setAPinned(e.target.checked)} id="a-pin" />
        <span className="text-muted-foreground">Pin this announcement</span>
      </label>
    </>
  );

  const MilestoneForm = (
    <>
      <Field label="Milestone Name" id="m-name"><input id="m-name" className={inputCls} placeholder="e.g. Final Report Due" value={mName} onChange={(e) => setMName(e.target.value)} required /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Start Date" id="m-start"><input id="m-start" type="date" className={inputCls} value={mStart} onChange={(e) => setMStart(e.target.value)} required /></Field>
        <Field label="End Date" id="m-end"><input id="m-end" type="date" className={inputCls} value={mEnd} onChange={(e) => setMEnd(e.target.value)} required /></Field>
      </div>
    </>
  );

  return (
    <DashboardLayout activePage="dashboard">
      <div className="space-y-5">
        {/* Top Split: Hero & Milestones */}
        <div className="grid gap-5 xl:grid-cols-2">
          {/* Left: Hero card */}
          <section className="flex flex-col overflow-hidden rounded-lg bg-dashboard-card text-foreground shadow-elegant">
            <div className="academic-grid h-24 bg-secondary opacity-80" />
            <div className="relative flex-1 p-6 pt-0">
              <div className={`-mt-12 mb-5 flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-dashboard-card text-3xl font-bold text-white shadow-lg ${profile.avatarImg ? '' : profile.avatarColor}`}>
                {profile.avatarImg ? (
                  <img src={profile.avatarImg} alt="Avatar" className="h-full w-full rounded-full object-cover" />
                ) : (
                  profile.initials
                )}
              </div>
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <h1 className="font-body text-xl font-bold">{profile.name}</h1>
                  <p className="text-sm text-muted-foreground">{profile.role}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                  <span className="rounded-full border border-border bg-surface px-3 py-1.5">April 23, 2026</span>
                </div>
              </div>
              <p className="mt-4 rounded-md border border-border bg-surface px-4 py-2 text-sm text-muted-foreground">
                Academic Year {activeYearLabel} — Currently on Step {activeStep}
              </p>
            </div>
          </section>

          {/* Right: Milestones Widget */}
          <section className="flex flex-col overflow-hidden rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm max-h-[330px]">
            <div className="mb-4 flex shrink-0 items-center justify-between border-b border-border/40 pb-3">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Calendar className="h-5 w-5 text-chart-3" /> Milestones
              </h2>
              {isAdmin && (
                <button type="button" onClick={openAddM} className="flex h-7 w-7 items-center justify-center rounded border border-border bg-surface text-muted-foreground hover:bg-secondary hover:text-foreground transition">
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto pr-2 custom-scrollbar">
              {milestones.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No milestones added yet.</p>}
              {milestones.map((m) => {
                const start = new Date(m.startDate).getTime();
                const end = new Date(m.endDate).getTime();
                const totalDays = Math.max(1, Math.round((end - start) / MS_PER_DAY));
                const elapsedDays = Math.max(0, Math.min(totalDays, Math.round((TODAY - start) / MS_PER_DAY)));
                const remainingDays = Math.max(0, Math.round((end - TODAY) / MS_PER_DAY));
                const pct = Math.round((elapsedDays / totalDays) * 100);

                const r = 36;
                const circ = 2 * Math.PI * r;
                const offset = circ - (pct / 100) * circ;

                const formattedEnd = new Date(m.endDate).toLocaleDateString("en-GB", { day: '2-digit', month: '2-digit', year: 'numeric' });

                return (
                  <article key={m.id} className="relative rounded-xl border border-border/60 bg-surface/30 p-4">
                    {/* Top bar */}
                    <div className="mb-4 flex items-center justify-between border-b border-border/40 pb-3">
                      <div>
                        <p className="text-xs text-muted-foreground">{m.name}</p>
                        <p className="text-sm font-bold text-dashboard-foreground">{formattedEnd}</p>
                      </div>
                      {isAdmin && (
                        <div className="flex gap-1">
                          <button type="button" onClick={() => openEditM(m)} className="flex h-7 w-7 items-center justify-center rounded hover:bg-chart-3/15 hover:text-chart-3 text-muted-foreground transition"><Pencil className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => setDelM(m)} className="flex h-7 w-7 items-center justify-center rounded hover:bg-destructive/15 hover:text-destructive text-muted-foreground transition"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      )}
                    </div>

                    {/* Circular Progress */}
                    {(() => {
                      const isEnded = remainingDays === 0;
                      // Color: ended = grey/muted, urgent (>75%) = red, mid (>50%) = amber, early = green
                      const ringColor = isEnded
                        ? { stroke: "#6b7280", text: "#6b7280", bar: "bg-muted-foreground" }
                        : pct >= 75
                          ? { stroke: "#ef4444", text: "#ef4444", bar: "bg-destructive" }
                          : pct >= 50
                            ? { stroke: "#f59e0b", text: "#f59e0b", bar: "bg-warning" }
                            : { stroke: "#22c55e", text: "#22c55e", bar: "bg-success" };
                      // When ended, fill the ring completely but use muted colour
                      const displayPct = isEnded ? 100 : pct;

                      const bigR = 52;
                      const bigCirc = 2 * Math.PI * bigR;
                      const bigOffset = bigCirc - (displayPct / 100) * bigCirc;

                      return (
                        <div className="flex items-center gap-6">
                          {/* Big circle */}
                          <div className="relative flex shrink-0 items-center justify-center">
                            <svg className="h-[120px] w-[120px] -rotate-90 transform" viewBox="0 0 120 120">
                              <circle cx="60" cy="60" r={bigR} fill="none" stroke="currentColor" className="text-secondary/60" strokeWidth="8" />
                              <circle
                                cx="60" cy="60" r={bigR}
                                fill="none"
                                stroke={ringColor.stroke}
                                strokeWidth="8"
                                strokeLinecap="round"
                                style={{
                                  strokeDasharray: bigCirc,
                                  strokeDashoffset: bigOffset,
                                  transition: "stroke-dashoffset 1.2s ease-in-out, stroke 0.6s ease"
                                }}
                              />
                            </svg>
                            <div className="absolute flex flex-col items-center justify-center text-center">
                              <span className="text-xl font-extrabold leading-none" style={{ color: ringColor.text }}>
                                {remainingDays > 0 ? remainingDays : "Ended"}
                              </span>
                              {remainingDays > 0 && (
                                <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-widest mt-1">
                                  {remainingDays === 1 ? "day left" : "days left"}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground">Elapsed time</p>
                            <p className="text-xs text-muted-foreground mt-0.5">On {totalDays} total days</p>
                            <div className="mt-3 flex items-center gap-2">
                              <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                                <div
                                  className={`h-full rounded-full transition-all duration-1000 ${ringColor.bar}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-xs font-semibold" style={{ color: ringColor.text }}>
                                {isEnded ? "Ended" : `${pct}%`}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* Stats */}
        <section className={`grid grid-cols-2 gap-3 sm:grid-cols-2 ${isAdmin ? 'md:grid-cols-3 xl:grid-cols-6' : 'md:grid-cols-2 xl:grid-cols-4'}`} aria-label="Metrics">
          {stats.map((item, index) => (
            <article key={index} className="rounded-lg bg-dashboard-card p-4 text-foreground shadow-sm">
              <div className={`mb-5 flex h-9 w-9 items-center justify-center rounded-lg ${item.bg}`}>
                <item.icon className={`h-5 w-5 ${item.tone}`} />
              </div>
              <p className="text-2xl font-bold leading-none">{item.value}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.label}</p>
            </article>
          ))}
        </section>

        {/* Main Content + Widgets */}
        <div className="grid gap-5 xl:grid-cols-[2fr_0.98fr]">

          {/* Left Column */}
          <div className="space-y-5">
            <Widget title="Latest Announcement" action="View all" onAction={() => navigate("/announcements")}>
              {anns.length === 0 && <p className="text-sm text-muted-foreground text-center py-2">No announcements yet.</p>}
              {anns.map(a => (
                <div key={a.id} className={`group relative ${a.pinned ? 'border-l-2 border-warning pl-2' : ''}`}>
                  {a.pinned && (
                    <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-warning">
                      <Pin className="h-2.5 w-2.5" /> Pinned
                    </span>
                  )}
                  <Announcement title={a.title} body={a.body} time={a.time} audience={a.audience} author={a.author} />
                  {(isAdmin || (isEncadrant && a.author === profile.name)) && (
                    <div className="absolute right-2 top-2 hidden gap-1 group-hover:flex">
                      <button onClick={() => openEditA(a)} className="flex h-7 w-7 items-center justify-center rounded bg-surface border border-border text-muted-foreground hover:text-chart-3 transition"><Pencil className="h-3.5 w-3.5" /></button>
                      <button onClick={() => setDelA(a)} className="flex h-7 w-7 items-center justify-center rounded bg-surface border border-border text-muted-foreground hover:text-destructive transition"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  )}
                </div>
              ))}
              {(isAdmin || isEncadrant) && (
                <button
                  className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                  type="button"
                  onClick={openAddA}
                >
                  <Plus className="h-4 w-4" /> New Announcement
                </button>
              )}
            </Widget>

            {(isAdmin || isEncadrant) && (
              <Widget title="Recent Teams" action="View all" onAction={() => navigate(isAdmin ? "/teams" : "/my-teams")}>
                {teams.length === 0 && <p className="text-sm text-muted-foreground text-center py-2">No teams to display.</p>}
                {teams.map((t) => (
                  <div key={t.id} className="group relative flex w-full items-center gap-3 rounded-lg bg-surface p-3 text-left transition hover:bg-secondary">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-chart-3/15 text-chart-3">
                      <GraduationCap className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.supervisor || t.encadrant}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">{t.status}</p>
                  </div>
                ))}
              </Widget>
            )}

            {(isAdmin || isEncadrant) && (
              <section className="rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
                <h2 className="mb-6 text-lg font-bold">Topic Overview</h2>
                {topicOverview.map(([label, value, width, color]) => (
                  <div key={label} className="mb-4 last:mb-0">
                    <div className="mb-2 flex justify-between text-sm text-muted-foreground">
                      <span>{label}</span>
                      <span className="font-mono text-foreground">{value}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div className={`h-full rounded-full ${color}`} style={{ width: width as string }} />
                    </div>
                  </div>
                ))}
              </section>
            )}

            {isStudent && (
              <section className="rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">My Topic Details</h2>
                  {myStudentTopic && (
                    <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
                      {myStudentTopic.status}
                    </span>
                  )}
                </div>

                {myStudentTopic ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Title</p>
                      <p className="mt-1 text-base font-bold text-dashboard-foreground">{myStudentTopic.title}</p>
                    </div>
                    {myStudentTopic.description && (
                      <div className="rounded-xl border border-border/50 bg-surface/50 px-4 py-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Description</p>
                        <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">{myStudentTopic.description}</p>
                      </div>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl bg-surface/50 px-3 py-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Filière</p>
                        <p className="mt-0.5 text-sm font-medium">{myStudentTopic.filiere || "—"}</p>
                      </div>
                      <div className="rounded-xl bg-surface/50 px-3 py-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Proposed by</p>
                        <p className="mt-0.5 text-sm font-medium flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-chart-3" />
                          {myStudentTopic.proposer || "—"}
                          {myStudentTopic.proposerType && (
                            <span className="text-xs text-muted-foreground">({myStudentTopic.proposerType})</span>
                          )}
                        </p>
                      </div>
                      {myStudentTeam && (
                        <div className="rounded-xl bg-surface/50 px-3 py-2.5 sm:col-span-2">
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Your team</p>
                          <p className="mt-0.5 text-sm font-medium">{myStudentTeam.name}</p>
                          {(myStudentTeam.encadrant || myStudentTeam.supervisor) && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Encadrant: {myStudentTeam.encadrant || myStudentTeam.supervisor}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate("/topics")}
                      className="text-sm font-semibold text-chart-3 hover:underline"
                    >
                      View all topics →
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border/60 bg-surface/30 px-4 py-6 text-center">
                    <BookOpen className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
                    <p className="text-sm text-muted-foreground">
                      {myStudentTeam
                        ? "No topic selected yet. Browse available topics and choose one for your team."
                        : "Join or create a team first, then select a topic during the selection phase."}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate("/topics")}
                      className="mt-3 inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      Browse topics
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>

          <aside className="space-y-5">
            {/* PFE Workflow Progress */}
            <section className="self-start rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
              <h2 className="mb-7 text-lg font-bold">PFE Workflow Progress</h2>
              <AcademicWorkflow activeStep={activeStep} />
            </section>

            {/* Quick Actions */}
            <section className="rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
              <h2 className="mb-5 text-lg font-bold">Quick Actions</h2>
              <div className="grid gap-3 grid-cols-2">
                {quickActions.map(({ icon: Icon, label, tone, bg, path }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => navigate(path)}
                    className="rounded-lg border border-border bg-surface px-4 py-6 text-center text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                  >
                    <span className={`mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg ${bg}`}>
                      <Icon className={`h-5 w-5 ${tone}`} />
                    </span>
                    {label}
                  </button>
                ))}
              </div>
            </section>
          </aside>
        </div>

      </div>

      {isAdmin && <Modal open={openM} onClose={() => setOpenM(false)} title="Add Milestone"><form onSubmit={handleSaveM}>{MilestoneForm}<SubmitBtn label="Add Milestone" /></form></Modal>}
      {isAdmin && <Modal open={!!editM} onClose={() => setEditM(null)} title="Edit Milestone"><form onSubmit={handleSaveM}>{MilestoneForm}<SubmitBtn label="Save Changes" /></form></Modal>}
      {isAdmin && <ConfirmDialog open={!!delM} title="Delete Milestone" message={`Are you sure you want to delete "${delM?.name}"?`} onConfirm={handleDeleteM} onCancel={() => setDelM(null)} />}

      {(isAdmin || isEncadrant) && <Modal open={openA} onClose={() => setOpenA(false)} title="New Announcement"><form onSubmit={handleSaveA}>{AnnouncementForm}<SubmitBtn label="Post Announcement" /></form></Modal>}
      {(isAdmin || isEncadrant) && <Modal open={!!editA} onClose={() => setEditA(null)} title="Edit Announcement"><form onSubmit={handleSaveA}>{AnnouncementForm}<SubmitBtn label="Save Changes" /></form></Modal>}
      {(isAdmin || isEncadrant) && <ConfirmDialog open={!!delA} title="Delete Announcement" message={`Are you sure you want to delete "${delA?.title}"?`} onConfirm={handleDeleteA} onCancel={() => setDelA(null)} />}

    </DashboardLayout>
  );
}

/** Smart time formatter — ISO → relative or full date */
function formatTime(raw: string): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  if (diffSec < 60) return "Just now";
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? "" : "s"} ago`;
  if (diffHour < 24) return `${diffHour} hour${diffHour === 1 ? "" : "s"} ago`;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function Widget({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action: string;
  onAction?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg bg-dashboard-card p-6 text-foreground shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        <button className="text-sm text-chart-3 transition hover:text-chart-3/80" type="button" onClick={onAction}>
          {action} →
        </button>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Announcement({ title, body, time, author }: { title: string; body: string; time: string; audience?: string; author?: string }) {
  return (
    <article className="rounded-lg bg-surface p-3">
      <div className="flex gap-3">
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warning" />
        <div className="flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{title}</h3>
          </div>
          <p className="text-sm text-muted-foreground">{body}</p>
          <p className="mt-1.5 text-xs text-muted-foreground flex flex-wrap items-center gap-2">
            {author && <span>Par: {author}</span>}
            {author && <span>·</span>}
            <span>{formatTime(time)}</span>
          </p>
        </div>
      </div>
    </article>
  );
}
