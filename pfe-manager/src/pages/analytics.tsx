import { useState, useEffect, useMemo } from "react";
import { fetchFromApi, asApiList } from "@/api";
import {
  BarChart3,
  CheckCircle2,
  FileText,
  RefreshCw,
  Shield,
  TrendingUp,
  Upload,
  Users,
} from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { hasChefDepartement, isAdminRole } from "@/lib/roles";

const normStr = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const FILIERE_COLORS = ["bg-chart-3", "bg-chart-4", "bg-warning", "bg-success", "bg-chart-1", "bg-chart-2"];

type OverviewStat = {
  label: string;
  value: string;
  change: string;
  icon: React.ElementType;
  color: string;
  bg: string;
};

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function isApprovedTopic(status: string) {
  const s = (status || "").trim();
  return s === "Approved" || s === "Accepted" || s === "Selected" || s === "Locked";
}

export default function AnalyticsPage() {
  const { profile } = useUser();
  const canAccess =
    isAdminRole(profile?.role) || hasChefDepartement(profile?.responsibilities);

  const [exportOpen, setExportOpen] = useState(false);
  const [format, setFormat] = useState("CSV");
  const [scope, setScope] = useState("All Departments");
  const [loading, setLoading] = useState(true);

  const [departments, setDepartments] = useState<any[]>([]);
  const [filieres, setFilieres] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [topics, setTopics] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [defenses, setDefenses] = useState<any[]>([]);
  const [activeYearLabel, setActiveYearLabel] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetchFromApi("/teams/").catch(() => []),
      fetchFromApi("/topics/").catch(() => []),
      fetchFromApi("/submissions/").catch(() => []),
      fetchFromApi("/defenses/").catch(() => []),
      fetchFromApi("/filieres/").catch(() => []),
      fetchFromApi("/departments/").catch(() => []),
      fetchFromApi("/academic-years/").catch(() => []),
    ])
      .then(([tms, tops, subs, defs, fils, deps, years]) => {
        setTeams(asApiList(tms));
        setTopics(asApiList(tops));
        setSubmissions(asApiList(subs));
        setDefenses(asApiList(defs));
        setFilieres(asApiList(fils));
        setDepartments(asApiList(deps));
        const yearList = asApiList<any>(years);
        const active = yearList.find((y) => y.active);
        setActiveYearLabel(active?.label ?? null);
        setActiveStep(active?.step ?? null);
      })
      .catch(() => toast.error("Failed to load analytics data"))
      .finally(() => setLoading(false));
  }, []);

  const scopedFilieres = useMemo(() => {
    if (scope === "All Departments") return filieres;
    const dept = departments.find((d) => d.name === scope);
    if (!dept) return filieres;
    return filieres.filter((f) => normStr(f.department) === normStr(dept.name));
  }, [scope, filieres, departments]);

  const scopedTeams = useMemo(() => {
    if (scope === "All Departments") return teams;
    const names = new Set(scopedFilieres.map((f) => normStr(f.name)));
    return teams.filter((t) => names.has(normStr(t.filiere)));
  }, [scope, teams, scopedFilieres]);

  const scopedTopics = useMemo(() => {
    if (scope === "All Departments") return topics;
    const names = new Set(scopedFilieres.map((f) => normStr(f.name)));
    return topics.filter((t) => names.has(normStr(t.filiere)));
  }, [scope, topics, scopedFilieres]);

  const scopedSubmissions = useMemo(() => {
    if (scope === "All Departments") return submissions;
    const names = new Set(scopedFilieres.map((f) => normStr(f.name)));
    return submissions.filter((s) => names.has(normStr(s.filiere)));
  }, [scope, submissions, scopedFilieres]);

  const scopedDefenses = useMemo(() => {
    if (scope === "All Departments") return defenses;
    const names = new Set(scopedFilieres.map((f) => normStr(f.name)));
    return defenses.filter((d) => names.has(normStr(d.filiere)));
  }, [scope, defenses, scopedFilieres]);

  const overviewStats: OverviewStat[] = useMemo(() => {
    const approvedTops = scopedTopics.filter((t) => isApprovedTopic(t.status)).length;
    const approvalRate = scopedTopics.length > 0 ? Math.round((approvedTops / scopedTopics.length) * 100) : 0;
    const awaitingSubs = scopedSubmissions.filter(
      (s) => s.status === "Waiting" || s.status === "Pending"
    ).length;
    const acceptedSubs = scopedSubmissions.filter((s) => s.status === "Accepted").length;
    const doneDefs = scopedDefenses.filter((d) => d.status === "Done").length;
    const scheduledDefs = scopedDefenses.filter((d) => d.status === "Scheduled").length;
    const remainingDefs = Math.max(scopedTeams.length - doneDefs, 0);

    return [
      {
        label: "Total Teams",
        value: scopedTeams.length.toString(),
        change: `${scopedTeams.filter((t) => t.status === "Active").length} active · ${scopedTeams.filter((t) => t.status === "Forming").length} forming`,
        icon: Users,
        color: "text-chart-3",
        bg: "bg-chart-3/15",
      },
      {
        label: "Topics Approved",
        value: approvedTops.toString(),
        change: `${approvalRate}% of ${scopedTopics.length} topics`,
        icon: CheckCircle2,
        color: "text-success",
        bg: "bg-success/15",
      },
      {
        label: "Submissions",
        value: scopedSubmissions.length.toString(),
        change: `${acceptedSubs} accepted · ${awaitingSubs} awaiting review`,
        icon: Upload,
        color: "text-chart-4",
        bg: "bg-chart-4/15",
      },
      {
        label: "Defenses Done",
        value: doneDefs.toString(),
        change: `${scheduledDefs} scheduled · ${remainingDefs} teams remaining`,
        icon: Shield,
        color: "text-warning",
        bg: "bg-warning/15",
      },
    ];
  }, [scopedTeams, scopedTopics, scopedSubmissions, scopedDefenses]);

  const filiereProgress = useMemo(() => {
    return scopedFilieres.map((f: any, idx: number) => {
      const fName = f.name || f;
      const fTeams = scopedTeams.filter((t) => normStr(t.filiere) === normStr(fName));
      const teamCount = fTeams.length;
      const fSubs = scopedSubmissions.filter((s) => normStr(s.filiere) === normStr(fName));
      const acceptedSubs = fSubs.filter((s) => s.status === "Accepted").length;
      const fDefsDone = scopedDefenses.filter(
        (d) => normStr(d.filiere) === normStr(fName) && d.status === "Done"
      ).length;
      return {
        name: fName,
        teams: teamCount,
        submitted: acceptedSubs,
        submissions: fSubs.length,
        defended: fDefsDone,
        color: FILIERE_COLORS[idx % FILIERE_COLORS.length],
      };
    });
  }, [scopedFilieres, scopedTeams, scopedSubmissions, scopedDefenses]);

  const breakdowns = useMemo(() => {
    const teamStatuses = ["Forming", "Active", "Submitted", "Defended"] as const;
    const topicStatuses = ["Proposed", "Approved", "Selected"] as const;
    const subStatuses = ["Waiting", "Accepted", "Needs Revision"] as const;
    const defStatuses = ["Not Scheduled", "Scheduled", "Done"] as const;

    const countBy = (items: any[], field: string, values: readonly string[]) =>
      values.map((v) => ({
        label: v,
        count: items.filter((i) => (i[field] || "") === v).length,
      }));

    return {
      teams: countBy(scopedTeams, "status", teamStatuses),
      topics: countBy(scopedTopics, "status", topicStatuses),
      submissions: countBy(scopedSubmissions, "status", subStatuses),
      defenses: countBy(scopedDefenses, "status", defStatuses),
    };
  }, [scopedTeams, scopedTopics, scopedSubmissions, scopedDefenses]);

  const recentActivity = useMemo(() => {
    const events: { event: string; detail: string; time: string; sortKey: number; icon: React.ElementType; color: string }[] = [];

    scopedSubmissions.forEach((s) => {
      const ts = s.date ? new Date(s.date).getTime() : 0;
      events.push({
        event: "Submission",
        detail: `${s.team} — ${s.status}`,
        time: s.date || "Unknown date",
        sortKey: ts || 0,
        icon: Upload,
        color: "text-chart-4",
      });
    });
    scopedDefenses.forEach((d) => {
      const ts = d.date ? new Date(d.date).getTime() : 0;
      events.push({
        event: "Defense",
        detail: `${d.team} — ${d.status}${d.room ? ` · ${d.room}` : ""}`,
        time: d.date ? `${d.date}${d.time ? ` ${d.time}` : ""}` : "Not scheduled",
        sortKey: ts || 0,
        icon: Shield,
        color: "text-chart-3",
      });
    });
    scopedTopics.slice(0, 20).forEach((t) => {
      events.push({
        event: "Topic",
        detail: `${t.title?.slice(0, 60) || "Untitled"} — ${t.status}`,
        time: t.filiere || "No filière",
        sortKey: t.id || 0,
        icon: FileText,
        color: "text-success",
      });
    });

    return events
      .sort((a, b) => b.sortKey - a.sortKey)
      .slice(0, 8);
  }, [scopedSubmissions, scopedDefenses, scopedTopics]);

  function handleExport(e: React.FormEvent) {
    e.preventDefault();
    if (format !== "CSV") {
      toast.info("PDF and Excel export coming soon — downloading CSV instead.");
    }

    const rows: string[][] = [
      ["PFE Manager Analytics Report"],
      ["Scope", scope],
      ["Active academic year", activeYearLabel || "None"],
      ["Generated", new Date().toLocaleString()],
      [],
      ["Overview"],
      ["Metric", "Value", "Details"],
      ...overviewStats.map((s) => [s.label, s.value, s.change]),
      [],
      ["Progress by Filière"],
      ["Filière", "Teams", "Submissions", "Accepted", "Defenses Done"],
      ...filiereProgress.map((f) => [
        f.name,
        f.teams.toString(),
        f.submissions.toString(),
        f.submitted.toString(),
        f.defended.toString(),
      ]),
    ];

    const safeScope = scope.replace(/[^\w\-]+/g, "_");
    downloadCsv(`pfe-analytics-${safeScope}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    toast.success(`Report exported as CSV — Scope: ${scope}`);
    setExportOpen(false);
  }

  return (
    <DashboardLayout activePage="analytics">
      {!canAccess ? (
        <div className="rounded-xl border border-border/60 bg-dashboard-card p-10 text-center">
          <p className="text-lg font-bold text-dashboard-foreground">Access denied</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Analytics is available to administrators and chefs de département only.
          </p>
        </div>
      ) : (
        <>
      <PageTitle
        title="Analytics"
        subtitle="Monitor PFE progress, workload, and academic performance"
        actionLabel="Export Report"
        onAction={() => setExportOpen(true)}
      />

      {activeYearLabel && (
        <div className="mb-5 rounded-xl border border-chart-3/30 bg-chart-3/10 px-4 py-3 text-sm text-dashboard-foreground">
          Active academic year: <strong>{activeYearLabel}</strong>
          {activeStep != null && (
            <span className="text-muted-foreground"> · Workflow step {activeStep} of 5</span>
          )}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="text-sm font-medium text-muted-foreground" htmlFor="analytics-scope">
          Scope
        </label>
        <select
          id="analytics-scope"
          className={`${inputCls} max-w-xs`}
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          <option>All Departments</option>
          {departments.map((d) => (
            <option key={d.id ?? d.name} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <RefreshCw className="h-5 w-5 animate-spin" />
          Loading analytics…
        </div>
      ) : (
        <>
          <section className="mb-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Overview statistics">
            {overviewStats.map((s) => (
              <article key={s.label} className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${s.bg}`}>
                    <s.icon className={`h-5 w-5 ${s.color}`} />
                  </div>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </div>
                <p className="text-3xl font-bold text-dashboard-foreground">{s.value}</p>
                <p className="mt-0.5 text-sm font-medium text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-xs text-muted-foreground">{s.change}</p>
              </article>
            ))}
          </section>

          <section className="mb-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { title: "Teams by status", items: breakdowns.teams, color: "bg-chart-3" },
              { title: "Topics by status", items: breakdowns.topics, color: "bg-success" },
              { title: "Submissions", items: breakdowns.submissions, color: "bg-chart-4" },
              { title: "Defenses", items: breakdowns.defenses, color: "bg-warning" },
            ].map((block) => (
              <article key={block.title} className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm">
                <h3 className="mb-3 text-sm font-bold text-dashboard-foreground">{block.title}</h3>
                <div className="space-y-2">
                  {block.items.map((item) => (
                    <div key={item.label} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">{item.label}</span>
                      <span className="font-semibold text-dashboard-foreground">{item.count}</span>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </section>

          <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
            <section className="rounded-xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
              <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-dashboard-foreground">
                <BarChart3 className="h-5 w-5 text-chart-3" /> Progress by Filière
              </h2>
              <p className="mb-6 text-sm text-muted-foreground">
                Accepted submissions and completed defenses per program
              </p>
              {filiereProgress.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No filières in this scope.</p>
              ) : (
                <div className="space-y-5">
                  {filiereProgress.map((f) => {
                    const subPct = f.teams > 0 ? Math.round((f.submitted / f.teams) * 100) : 0;
                    const defPct = f.teams > 0 ? Math.round((f.defended / f.teams) * 100) : 0;
                    return (
                      <div key={f.name}>
                        <div className="mb-2 flex items-center justify-between text-sm">
                          <span className="font-medium text-dashboard-foreground">{f.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {f.teams} teams · {f.submitted}/{f.teams} accepted · {f.defended} defended
                          </span>
                        </div>
                        <div className="mb-1 h-2 overflow-hidden rounded-full bg-secondary">
                          <div
                            className={`h-full rounded-full ${f.color} opacity-40 transition-all`}
                            style={{ width: `${subPct}%` }}
                          />
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                          <div
                            className={`h-full rounded-full ${f.color} transition-all`}
                            style={{ width: `${defPct}%` }}
                          />
                        </div>
                        <div className="mt-1 flex gap-4 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-3 rounded-full ${f.color} opacity-40`} /> Accepted {subPct}%
                          </span>
                          <span className="flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-3 rounded-full ${f.color}`} /> Defended {defPct}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
              <h2 className="mb-1 text-lg font-bold text-dashboard-foreground">Recent Activity</h2>
              <p className="mb-6 text-sm text-muted-foreground">Latest submissions, defenses, and topics</p>
              {recentActivity.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No activity recorded yet.</p>
              ) : (
                <div className="space-y-0">
                  {recentActivity.map((a, i) => (
                    <div key={`${a.event}-${i}`} className="relative flex gap-4 pb-6 last:pb-0">
                      {i < recentActivity.length - 1 && (
                        <div className="absolute left-4 top-9 h-full w-px bg-border/60" />
                      )}
                      <div
                        className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface ${a.color}`}
                      >
                        <a.icon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-dashboard-foreground">{a.event}</p>
                        <p className="text-xs text-muted-foreground">{a.detail}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{a.time}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <Modal open={exportOpen} onClose={() => setExportOpen(false)} title="Export Report" size="sm">
        <form onSubmit={handleExport}>
          <Field label="Export Format" id="exp-format">
            <select id="exp-format" className={inputCls} value={format} onChange={(e) => setFormat(e.target.value)}>
              <option>CSV</option>
              <option>PDF</option>
              <option>Excel (.xlsx)</option>
            </select>
          </Field>
          <Field label="Scope" id="exp-scope">
            <select id="exp-scope" className={inputCls} value={scope} onChange={(e) => setScope(e.target.value)}>
              <option>All Departments</option>
              {departments.map((d) => (
                <option key={d.id ?? d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
          <SubmitBtn label="Export Now" />
        </form>
      </Modal>
        </>
      )}
    </DashboardLayout>
  );
}
