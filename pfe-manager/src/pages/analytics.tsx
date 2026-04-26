import { useState, useEffect } from "react";
import { fetchFromApi } from "@/api";
import { BarChart3, BookOpen, CheckCircle2, GraduationCap, Shield, TrendingUp, Upload, Users } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";

const initialOverviewStats = [
  { label: "Total Teams",     value: "0", change: "...",    icon: Users,         color: "text-chart-3", bg: "bg-chart-3/15" },
  { label: "Topics Approved", value: "0", change: "...",icon: CheckCircle2,  color: "text-success", bg: "bg-success/15" },
  { label: "Submissions",     value: "0", change: "...",icon: Upload,        color: "text-chart-4", bg: "bg-chart-4/15" },
  { label: "Defenses Done",   value: "0", change: "...",     icon: Shield,        color: "text-warning", bg: "bg-warning/15" },
];



export default function AnalyticsPage() {
  const [exportOpen, setExportOpen] = useState(false);
  const [format, setFormat]         = useState("PDF");
  const [scope, setScope]           = useState("All Departments");

  const [overviewStats, setOverviewStats] = useState(initialOverviewStats);
  const [filiereProgress, setFiliereProgress] = useState<any[]>([]);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);

  useEffect(() => {
    Promise.all([
      fetchFromApi("/teams/").catch(() => []),
      fetchFromApi("/topics/").catch(() => []),
      fetchFromApi("/submissions/").catch(() => []),
      fetchFromApi("/defenses/").catch(() => []),
      fetchFromApi("/filieres/").catch(() => []),
    ]).then(([tms, tops, subs, defs, fils]) => {
      
      const approvedTops = tops.filter((t: any) => t.status === "Approved" || t.status === "Accepted").length;
      const approvalRate = tops.length > 0 ? Math.round((approvedTops / tops.length) * 100) : 0;
      
      const awaitingSubs = subs.filter((s: any) => s.status === "Waiting" || s.status === "Pending").length;
      const doneDefs = defs.filter((d: any) => d.status === "Done").length;
      const remDefs = tms.length - doneDefs;

      setOverviewStats([
        { label: "Total Teams",     value: tms.length.toString(), change: "Total registered",    icon: Users,         color: "text-chart-3", bg: "bg-chart-3/15" },
        { label: "Topics Approved", value: approvedTops.toString(), change: `${approvalRate}% approval rate`,icon: CheckCircle2,  color: "text-success", bg: "bg-success/15" },
        { label: "Submissions",     value: subs.length.toString(), change: `${awaitingSubs} awaiting review`,icon: Upload,        color: "text-chart-4", bg: "bg-chart-4/15" },
        { label: "Defenses Done",   value: doneDefs.toString(),  change: `${remDefs} remaining`,     icon: Shield,        color: "text-warning", bg: "bg-warning/15" },
      ]);

      const colors = ["bg-chart-3", "bg-chart-4", "bg-warning", "bg-success", "bg-chart-5", "bg-chart-1"];
      const fProg = fils.map((f: any, idx: number) => {
        const fTeams = tms.filter((t: any) => t.filiere === f.name).length;
        const fSubs = subs.filter((s: any) => s.filiere === f.name).length;
        const fDefs = defs.filter((d: any) => d.filiere === f.name && d.status === "Done").length;
        return {
          name: f.name,
          teams: fTeams || 1, // prevent div zero
          submitted: fSubs,
          defended: fDefs,
          color: colors[idx % colors.length]
        };
      });
      setFiliereProgress(fProg);

      // We don't have an activity stream API, so we just mock based on DB totals
      setRecentActivity([
        { event: "Total Submissions",    detail: `${subs.length} submissions in DB`,  time: "Live",  icon: Upload,       color: "text-chart-4" },
        { event: "Topics Approved",    detail: `${approvedTops} topics are ready`,    time: "Live",  icon: CheckCircle2, color: "text-success" },
        { event: "Defenses Scheduled", detail: `${defs.length} defenses in DB`,    time: "Live",  icon: Shield,       color: "text-chart-3" },
        { event: "Active Teams",   detail: `${tms.length} teams working`,     time: "Live",  icon: Users,        color: "text-warning" },
      ]);
    });
  }, []);

  function handleExport(e: React.FormEvent) {
    e.preventDefault();
    toast.success(`Report exported as ${format} — Scope: ${scope}`);
    setExportOpen(false);
  }

  return (
    <DashboardLayout activePage="analytics">
      <PageTitle title="Analytics" subtitle="Monitor PFE progress, workload, and academic performance" actionLabel="Export Report" onAction={() => setExportOpen(true)} />

      {/* Overview stats */}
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

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        {/* Progress by filière */}
        <section className="rounded-xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-dashboard-foreground">
            <BarChart3 className="h-5 w-5 text-chart-3" /> Progress by Filière
          </h2>
          <p className="mb-6 text-sm text-muted-foreground">Submission and defense completion per program</p>
          <div className="space-y-5">
            {filiereProgress.map((f) => {
              const subPct = Math.round((f.submitted / f.teams) * 100);
              const defPct = Math.round((f.defended  / f.teams) * 100);
              return (
                <div key={f.name}>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="font-medium text-dashboard-foreground">{f.name}</span>
                    <span className="text-xs text-muted-foreground">{f.submitted}/{f.teams} submitted · {f.defended} defended</span>
                  </div>
                  <div className="mb-1 h-2 overflow-hidden rounded-full bg-secondary">
                    <div className={`h-full rounded-full ${f.color} opacity-40 transition-all`} style={{ width: `${subPct}%` }} />
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className={`h-full rounded-full ${f.color} transition-all`} style={{ width: `${defPct}%` }} />
                  </div>
                  <div className="mt-1 flex gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><span className={`inline-block h-1.5 w-3 rounded-full ${f.color} opacity-40`} /> Submitted {subPct}%</span>
                    <span className="flex items-center gap-1"><span className={`inline-block h-1.5 w-3 rounded-full ${f.color}`} /> Defended {defPct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Activity */}
        <section className="rounded-xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
          <h2 className="mb-1 text-lg font-bold text-dashboard-foreground">Recent Activity</h2>
          <p className="mb-6 text-sm text-muted-foreground">Latest events across the platform</p>
          <div className="space-y-0">
            {recentActivity.map((a, i) => (
              <div key={i} className="relative flex gap-4 pb-6 last:pb-0">
                {i < recentActivity.length - 1 && <div className="absolute left-4 top-9 h-full w-px bg-border/60" />}
                <div className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface ${a.color}`}>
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
        </section>
      </div>

      {/* Export Report Modal */}
      <Modal open={exportOpen} onClose={() => setExportOpen(false)} title="Export Report" size="sm">
        <form onSubmit={handleExport}>
          <Field label="Export Format" id="exp-format">
            <select id="exp-format" className={inputCls} value={format} onChange={(e) => setFormat(e.target.value)}>
              <option>PDF</option>
              <option>Excel (.xlsx)</option>
              <option>CSV</option>
            </select>
          </Field>
          <Field label="Scope" id="exp-scope">
            <select id="exp-scope" className={inputCls} value={scope} onChange={(e) => setScope(e.target.value)}>
              <option>All Departments</option>
              <option>Informatique</option>
              <option>Mathématiques Appliquées</option>
              <option>Électronique & Systèmes</option>
            </select>
          </Field>
          <SubmitBtn label="Export Now" />
        </form>
      </Modal>
    </DashboardLayout>
  );
}
