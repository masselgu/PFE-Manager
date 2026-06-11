import { useState, useEffect, useMemo } from "react";
import { fetchFromApi, asApiList } from "@/api";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  LineChart, Line,
  RadialBarChart, RadialBar,
} from "recharts";
import {
  BarChart3, CheckCircle2, FileText, RefreshCw,
  Shield, TrendingUp, Upload, Users, ArrowRight,
} from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { hasChefDepartement, isAdminRole } from "@/lib/roles";

// ─────────────────────────── helpers ───────────────────────────
const normStr = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

function isApprovedTopic(status: string) {
  const s = (status || "").trim();
  return s === "Approved" || s === "Accepted" || s === "Selected" || s === "Locked";
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
}

// ─────────────────────── color palette ────────────────────────
const COLORS = {
  blue:   "#3b82f6",
  green:  "#22c55e",
  amber:  "#f59e0b",
  purple: "#a855f7",
  rose:   "#f43f5e",
  teal:   "#14b8a6",
  indigo: "#6366f1",
  orange: "#fb923c",
};
const PALETTE = Object.values(COLORS);

// ────────────────── circular progress ring ────────────────────
function RingCard({
  value, max, label, sublabel, color, icon: Icon,
}: {
  value: number; max: number; label: string; sublabel: string;
  color: string; icon: React.ElementType;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  const r = 36;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;

  return (
    <article className="flex flex-col items-center gap-3 rounded-2xl border border-border/60 bg-dashboard-card p-5 shadow-sm">
      <div className="relative flex h-24 w-24 items-center justify-center">
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 88 88">
          <circle cx="44" cy="44" r={r} fill="none" stroke="currentColor"
            strokeWidth="7" className="text-secondary" />
          <circle cx="44" cy="44" r={r} fill="none" stroke={color}
            strokeWidth="7" strokeLinecap="round"
            strokeDasharray={`${dash} ${circ}`}
            style={{ transition: "stroke-dasharray 0.8s ease" }} />
        </svg>
        <div className="flex flex-col items-center">
          <Icon className="h-5 w-5" style={{ color }} />
          <span className="text-lg font-bold leading-none text-dashboard-foreground">{pct}%</span>
        </div>
      </div>
      <div className="text-center">
        <p className="text-2xl font-extrabold text-dashboard-foreground">{value}</p>
        <p className="text-sm font-semibold text-dashboard-foreground">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{sublabel}</p>
      </div>
    </article>
  );
}

// ────────────────── custom donut tooltip ──────────────────────
const DonutTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-dashboard-card px-3 py-2 shadow-lg text-xs">
      <p className="font-semibold text-dashboard-foreground">{payload[0].name}</p>
      <p className="text-muted-foreground">Count: <span className="font-bold text-dashboard-foreground">{payload[0].value}</span></p>
    </div>
  );
};

// ──────────────── custom bar/line tooltip ─────────────────────
const ChartTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-dashboard-card px-3 py-2 shadow-lg text-xs min-w-[120px]">
      <p className="mb-1 font-semibold text-dashboard-foreground">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} className="text-muted-foreground">
          {p.name}: <span className="font-bold" style={{ color: p.color }}>{p.value}</span>
        </p>
      ))}
    </div>
  );
};

// ══════════════════════════ MAIN PAGE ═════════════════════════
export default function AnalyticsPage() {
  const { profile } = useUser();
  const canAccess = isAdminRole(profile?.role) || hasChefDepartement(profile?.responsibilities);

  const [exportOpen, setExportOpen] = useState(false);
  const [format, setFormat]         = useState("CSV");
  const [scope, setScope]           = useState("All Departments");
  const [loading, setLoading]       = useState(true);

  const [departments, setDepartments] = useState<any[]>([]);
  const [filieres,    setFilieres]    = useState<any[]>([]);
  const [teams,       setTeams]       = useState<any[]>([]);
  const [topics,      setTopics]      = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [defenses,    setDefenses]    = useState<any[]>([]);
  const [activeYearLabel, setActiveYearLabel] = useState<string | null>(null);
  const [activeStep,      setActiveStep]      = useState<number | null>(null);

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

  // ── scoped data ──
  const scopedFilieres = useMemo(() => {
    if (scope === "All Departments") return filieres;
    const dept = departments.find((d) => d.name === scope);
    if (!dept) return filieres;
    return filieres.filter((f) => normStr(f.department) === normStr(dept.name));
  }, [scope, filieres, departments]);

  const filNames = useMemo(() => new Set(scopedFilieres.map((f) => normStr(f.name))), [scopedFilieres]);

  const scopedTeams       = useMemo(() => scope === "All Departments" ? teams       : teams.filter((t) => filNames.has(normStr(t.filiere))),       [scope, teams, filNames]);
  const scopedTopics      = useMemo(() => scope === "All Departments" ? topics      : topics.filter((t) => filNames.has(normStr(t.filiere))),      [scope, topics, filNames]);
  const scopedSubmissions = useMemo(() => scope === "All Departments" ? submissions : submissions.filter((s) => filNames.has(normStr(s.filiere))), [scope, submissions, filNames]);
  const scopedDefenses    = useMemo(() => scope === "All Departments" ? defenses    : defenses.filter((d) => filNames.has(normStr(d.filiere))),    [scope, defenses, filNames]);

  // ── CHART 1: Ring KPIs ──
  const ringStats = useMemo(() => {
    const approvedTopics  = scopedTopics.filter((t) => isApprovedTopic(t.status)).length;
    const acceptedSubs    = scopedSubmissions.filter((s) => s.status === "Accepted").length;
    const doneDefs        = scopedDefenses.filter((d) => d.status === "Done").length;
    const teamsWithEnc    = scopedTeams.filter((t) => t.encadrant).length;
    return [
      { value: teamsWithEnc,   max: scopedTeams.length,       label: "Teams Supervised", sublabel: `${scopedTeams.length} total teams`,       color: COLORS.blue,   icon: Users       },
      { value: approvedTopics, max: scopedTopics.length,      label: "Topics Approved",  sublabel: `${scopedTopics.length} total topics`,      color: COLORS.green,  icon: CheckCircle2},
      { value: acceptedSubs,   max: scopedSubmissions.length, label: "Reports Accepted", sublabel: `${scopedSubmissions.length} submissions`,  color: COLORS.purple, icon: Upload      },
      { value: doneDefs,       max: Math.max(scopedTeams.length, 1), label: "Defenses Done", sublabel: `${scopedDefenses.filter(d=>d.status==="Scheduled").length} scheduled`, color: COLORS.amber, icon: Shield },
    ];
  }, [scopedTeams, scopedTopics, scopedSubmissions, scopedDefenses]);

  // ── CHART 2: Donut — Topic status ──
  const topicDonutData = useMemo(() => {
    const groups: Record<string, number> = {};
    scopedTopics.forEach((t) => {
      const s = t.status || "Unknown";
      groups[s] = (groups[s] || 0) + 1;
    });
    return Object.entries(groups).map(([name, value]) => ({ name, value }));
  }, [scopedTopics]);

  // ── CHART 3: Donut — Submission status ──
  const subDonutData = useMemo(() => {
    const groups: Record<string, number> = {};
    scopedSubmissions.forEach((s) => {
      const st = s.status || "Unknown";
      groups[st] = (groups[st] || 0) + 1;
    });
    return Object.entries(groups).map(([name, value]) => ({ name, value }));
  }, [scopedSubmissions]);

  // ── CHART 4: Bar — Filière comparison ──
  const filiereBarData = useMemo(() =>
    scopedFilieres.map((f: any) => {
      const name = f.name || f;
      const short = name.length > 12 ? name.slice(0, 10) + "…" : name;
      const fTeams = scopedTeams.filter((t) => normStr(t.filiere) === normStr(name)).length;
      const fSubs  = scopedSubmissions.filter((s) => normStr(s.filiere) === normStr(name)).length;
      const fDefs  = scopedDefenses.filter((d) => normStr(d.filiere) === normStr(name) && d.status === "Done").length;
      return { name: short, Teams: fTeams, Submissions: fSubs, Defenses: fDefs };
    }),
  [scopedFilieres, scopedTeams, scopedSubmissions, scopedDefenses]);

  // ── CHART 5: Workflow funnel ──
  const funnelSteps = useMemo(() => {
    const total   = scopedTeams.length || 1;
    const withTopic = scopedTeams.filter((t) => t.topic).length;
    const submitted = scopedSubmissions.filter((s) => s.status === "Accepted" || s.status === "Submitted").length;
    const defended  = scopedDefenses.filter((d) => d.status === "Done").length;
    return [
      { label: "Teams",       count: scopedTeams.length, pct: 100,                                     color: COLORS.blue   },
      { label: "With Topic",  count: withTopic,           pct: Math.round((withTopic  / total) * 100), color: COLORS.indigo },
      { label: "Submitted",   count: submitted,           pct: Math.round((submitted  / total) * 100), color: COLORS.purple },
      { label: "Defended",    count: defended,            pct: Math.round((defended   / total) * 100), color: COLORS.green  },
    ];
  }, [scopedTeams, scopedSubmissions, scopedDefenses]);

  // ── export ──
  function handleExport(e: React.FormEvent) {
    e.preventDefault();

    const dateStr = new Date().toLocaleString();
    const slug    = scope.replace(/[^\w]/g, "_");
    const isoDate = new Date().toISOString().slice(0, 10);

    if (format === "CSV") {
      const rows: string[][] = [
        ["Manager PFE — Analytics Report"],
        ["Scope", scope],
        ["Active Year", activeYearLabel || "None"],
        ["Generated", dateStr],
        [],
        ["Metric", "Value", "Max"],
        ...ringStats.map((s) => [s.label, s.value.toString(), s.max.toString()]),
        [],
        ["Topic Status Breakdown"],
        ["Status", "Count"],
        ...topicDonutData.map((d) => [d.name, d.value.toString()]),
        [],
        ["Submission Status Breakdown"],
        ["Status", "Count"],
        ...subDonutData.map((d) => [d.name, d.value.toString()]),
        [],
        ["Filière Comparison"],
        ["Filière", "Teams", "Submissions", "Defenses Done"],
        ...filiereBarData.map((f) => [f.name, f.Teams.toString(), f.Submissions.toString(), f.Defenses.toString()]),
        [],
        ["Workflow Funnel"],
        ["Stage", "Count", "Percentage"],
        ...funnelSteps.map((s) => [s.label, s.count.toString(), `${s.pct}%`]),
      ];
      downloadCsv(`analytics-${slug}-${isoDate}.csv`, rows);
      toast.success("Exported as CSV");
      setExportOpen(false);
      return;
    }

    // PDF / Excel — open a print-ready HTML page in a new tab
    const kpiRows = ringStats.map((s) => `
      <tr>
        <td>${s.label}</td>
        <td style="text-align:center;font-weight:700">${s.value}</td>
        <td style="text-align:center">${s.max}</td>
        <td style="text-align:center">${s.max > 0 ? Math.round((s.value / s.max) * 100) : 0}%</td>
      </tr>`).join("");

    const topicRows = topicDonutData.map((d, i) => `
      <tr>
        <td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${PALETTE[i % PALETTE.length]};margin-right:6px"></span>${d.name}</td>
        <td style="text-align:center;font-weight:700">${d.value}</td>
      </tr>`).join("");

    const subRows = subDonutData.map((d, i) => `
      <tr>
        <td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${[COLORS.amber,COLORS.green,COLORS.rose,COLORS.blue][i%4]};margin-right:6px"></span>${d.name}</td>
        <td style="text-align:center;font-weight:700">${d.value}</td>
      </tr>`).join("");

    const barRows = filiereBarData.map((f) => `
      <tr>
        <td>${f.name}</td>
        <td style="text-align:center">${f.Teams}</td>
        <td style="text-align:center">${f.Submissions}</td>
        <td style="text-align:center">${f.Defenses}</td>
      </tr>`).join("");

    const funnelHtml = funnelSteps.map((s, i) => `
      <div style="display:inline-flex;flex-direction:column;align-items:center;gap:4px">
        <div style="background:${s.color}20;border:2px solid ${s.color}60;border-radius:12px;padding:12px 20px;min-width:100px;text-align:center">
          <div style="font-size:28px;font-weight:900;color:${s.color}">${s.count}</div>
          <div style="font-size:11px;font-weight:600">${s.label}</div>
        </div>
        <div style="background:${s.color}20;color:${s.color};border-radius:20px;padding:2px 10px;font-size:11px;font-weight:700">${s.pct}%</div>
      </div>
      ${i < funnelSteps.length - 1 ? '<div style="font-size:20px;color:#aaa;padding:0 4px;align-self:center">→</div>' : ''}`).join("");

    const html = `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<title>Analytics Report — ${scope} — ${isoDate}</title>
<style>
  body{font-family:system-ui,Arial,sans-serif;color:#1a1a1a;margin:0;padding:24px;font-size:13px}
  h1{font-size:22px;font-weight:900;margin:0 0 4px}
  .meta{color:#666;font-size:12px;margin-bottom:24px}
  h2{font-size:14px;font-weight:700;margin:24px 0 8px;border-bottom:2px solid #e5e7eb;padding-bottom:4px}
  table{width:100%;border-collapse:collapse;margin-bottom:8px}
  th{background:#f3f4f6;text-align:left;padding:6px 10px;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280}
  td{padding:6px 10px;border-bottom:1px solid #f3f4f6}
  tr:last-child td{border-bottom:none}
  .funnel{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0}
  @media print{body{padding:0}}
</style>
</head><body>
<h1>Manager PFE — Analytics Report</h1>
<div class="meta">Scope: <strong>${scope}</strong> &nbsp;|&nbsp; Academic Year: <strong>${activeYearLabel || "None"}</strong> &nbsp;|&nbsp; Generated: ${dateStr}</div>

<h2>Key Metrics</h2>
<table><thead><tr><th>Metric</th><th style="text-align:center">Value</th><th style="text-align:center">Total</th><th style="text-align:center">Rate</th></tr></thead>
<tbody>${kpiRows}</tbody></table>

<h2>Workflow Funnel</h2>
<div class="funnel">${funnelHtml}</div>

<h2>Topics by Status</h2>
<table><thead><tr><th>Status</th><th style="text-align:center">Count</th></tr></thead>
<tbody>${topicRows}</tbody></table>

<h2>Submissions by Status</h2>
<table><thead><tr><th>Status</th><th style="text-align:center">Count</th></tr></thead>
<tbody>${subRows}</tbody></table>

<h2>Filière Comparison</h2>
<table><thead><tr><th>Filière</th><th style="text-align:center">Teams</th><th style="text-align:center">Submissions</th><th style="text-align:center">Defenses Done</th></tr></thead>
<tbody>${barRows}</tbody></table>
</body></html>`;

    const win = window.open("", "_blank");
    if (!win) { toast.error("Please allow pop-ups to generate the PDF"); return; }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); }, 400);
    toast.success("Print dialog opened — choose 'Save as PDF'");
    setExportOpen(false);
  }

  // ══════════════════════════ RENDER ════════════════════════════
  return (
    <DashboardLayout activePage="analytics">
      {!canAccess ? (
        <div className="rounded-2xl border border-border/60 bg-dashboard-card p-10 text-center">
          <p className="text-lg font-bold text-dashboard-foreground">Access denied</p>
          <p className="mt-2 text-sm text-muted-foreground">Available to administrators and chefs de département only.</p>
        </div>
      ) : (
        <>
          {/* ── Header ── */}
          <PageTitle
            title="Analytics"
            subtitle="Visual overview of PFE progress across all filières"
            actionLabel="Export Report"
            onAction={() => setExportOpen(true)}
          />

          {/* ── Academic year banner ── */}
          {activeYearLabel && (
            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-blue-500/20 bg-blue-500/10 px-5 py-3">
              <TrendingUp className="h-4 w-4 text-blue-400" />
              <span className="text-sm text-dashboard-foreground">
                Academic Year: <strong>{activeYearLabel}</strong>
              </span>
              {activeStep != null && (
                <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                  {[1,2,3,4,5].map((n) => (
                    <span key={n} className={`h-2 w-6 rounded-full transition-all ${n <= activeStep ? "bg-blue-500" : "bg-secondary"}`} />
                  ))}
                  <span className="ml-1">Step {activeStep}/5</span>
                </span>
              )}
            </div>
          )}

          {/* ── Scope filter ── */}
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-muted-foreground">Filter by department:</span>
            <div className="flex flex-wrap gap-2">
              {["All Departments", ...departments.map((d) => d.name)].map((opt) => (
                <button
                  key={opt}
                  onClick={() => setScope(opt)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                    scope === opt
                      ? "bg-blue-500 text-white shadow-sm"
                      : "bg-secondary text-muted-foreground hover:bg-secondary/80"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-24 text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin" /> Loading analytics…
            </div>
          ) : (
            <div className="space-y-6">

              {/* ══ SECTION 1: Ring KPI cards ══ */}
              <section>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-muted-foreground">
                  <BarChart3 className="h-4 w-4" /> Key Metrics
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {ringStats.map((s) => (
                    <RingCard key={s.label} {...s} />
                  ))}
                </div>
              </section>

              {/* ══ SECTION 2: Workflow Funnel ══ */}
              <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
                <h2 className="mb-1 text-base font-bold text-dashboard-foreground">Workflow Funnel</h2>
                <p className="mb-6 text-xs text-muted-foreground">How many teams completed each stage of the PFE process</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {funnelSteps.map((step, i) => (
                    <div key={step.label} className="flex items-center gap-2">
                      {/* Step block */}
                      <div className="flex flex-col items-center gap-1">
                        <div
                          className="flex h-16 w-28 flex-col items-center justify-center rounded-2xl shadow-sm"
                          style={{ backgroundColor: `${step.color}20`, border: `2px solid ${step.color}40` }}
                        >
                          <span className="text-2xl font-black" style={{ color: step.color }}>{step.count}</span>
                          <span className="text-xs font-semibold text-dashboard-foreground">{step.label}</span>
                        </div>
                        <div className="flex h-6 w-28 items-center justify-center rounded-full text-xs font-semibold"
                          style={{ backgroundColor: `${step.color}15`, color: step.color }}>
                          {step.pct}%
                        </div>
                      </div>
                      {/* Arrow */}
                      {i < funnelSteps.length - 1 && (
                        <ArrowRight className="h-5 w-5 text-muted-foreground/50 shrink-0" />
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* ══ SECTION 3: Two Donut charts ══ */}
              <div className="grid gap-4 md:grid-cols-2">

                {/* Donut 1 — Topics */}
                <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
                  <h2 className="mb-1 text-base font-bold text-dashboard-foreground">
                    <FileText className="mb-0.5 mr-1.5 inline h-4 w-4 text-green-500" />
                    Topics by Status
                  </h2>
                  <p className="mb-4 text-xs text-muted-foreground">Distribution of all topic proposals</p>
                  {topicDonutData.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">No topics yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie
                          data={topicDonutData}
                          cx="50%" cy="50%"
                          innerRadius={55} outerRadius={85}
                          paddingAngle={3}
                          dataKey="value"
                          strokeWidth={0}
                        >
                          {topicDonutData.map((_, i) => (
                            <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip content={<DonutTooltip />} />
                        <Legend
                          iconType="circle" iconSize={8}
                          formatter={(v) => <span className="text-xs text-muted-foreground">{v}</span>}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </section>

                {/* Donut 2 — Submissions */}
                <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
                  <h2 className="mb-1 text-base font-bold text-dashboard-foreground">
                    <Upload className="mb-0.5 mr-1.5 inline h-4 w-4 text-purple-500" />
                    Submissions by Status
                  </h2>
                  <p className="mb-4 text-xs text-muted-foreground">Review status of all submitted reports</p>
                  {subDonutData.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">No submissions yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie
                          data={subDonutData}
                          cx="50%" cy="50%"
                          innerRadius={55} outerRadius={85}
                          paddingAngle={3}
                          dataKey="value"
                          strokeWidth={0}
                        >
                          {subDonutData.map((_, i) => (
                            <Cell key={i} fill={[COLORS.amber, COLORS.green, COLORS.rose, COLORS.blue][i % 4]} />
                          ))}
                        </Pie>
                        <Tooltip content={<DonutTooltip />} />
                        <Legend
                          iconType="circle" iconSize={8}
                          formatter={(v) => <span className="text-xs text-muted-foreground">{v}</span>}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </section>
              </div>

              {/* ══ SECTION 4: Bar chart — Filière comparison ══ */}
              <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
                <h2 className="mb-1 text-base font-bold text-dashboard-foreground">
                  <Users className="mb-0.5 mr-1.5 inline h-4 w-4 text-blue-500" />
                  Filière Comparison
                </h2>
                <p className="mb-6 text-xs text-muted-foreground">Teams, submissions, and completed defenses per program</p>
                {filiereBarData.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No filières in this scope.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={filiereBarData} barGap={4} barCategoryGap="30%">
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.4} vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--secondary)", opacity: 0.4 }} />
                      <Legend
                        iconType="circle" iconSize={8}
                        formatter={(v) => <span className="text-xs text-muted-foreground">{v}</span>}
                      />
                      <Bar dataKey="Teams"       fill={COLORS.blue}   radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Submissions" fill={COLORS.purple} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Defenses"    fill={COLORS.green}  radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </section>

              {/* ══ SECTION 5: Radial progress per filière ══ */}
              {scopedFilieres.length > 0 && (
                <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
                  <h2 className="mb-1 text-base font-bold text-dashboard-foreground">
                    <Shield className="mb-0.5 mr-1.5 inline h-4 w-4 text-amber-500" />
                    Defense Completion per Filière
                  </h2>
                  <p className="mb-6 text-xs text-muted-foreground">Percentage of teams that have completed their defense</p>
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                    {scopedFilieres.map((f: any, i: number) => {
                      const name   = f.name || f;
                      const total  = scopedTeams.filter((t) => normStr(t.filiere) === normStr(name)).length;
                      const done   = scopedDefenses.filter((d) => normStr(d.filiere) === normStr(name) && d.status === "Done").length;
                      const pct    = total > 0 ? Math.round((done / total) * 100) : 0;
                      const color  = PALETTE[i % PALETTE.length];
                      const r = 32;
                      const circ = 2 * Math.PI * r;
                      const dash = (pct / 100) * circ;
                      return (
                        <div key={name} className="flex flex-col items-center gap-2 rounded-xl bg-secondary/30 p-4">
                          <div className="relative flex h-20 w-20 items-center justify-center">
                            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 80 80">
                              <circle cx="40" cy="40" r={r} fill="none" stroke="var(--secondary)" strokeWidth="6" />
                              <circle cx="40" cy="40" r={r} fill="none" stroke={color}
                                strokeWidth="6" strokeLinecap="round"
                                strokeDasharray={`${dash} ${circ}`}
                                style={{ transition: "stroke-dasharray 1s ease" }} />
                            </svg>
                            <span className="text-lg font-black" style={{ color }}>{pct}%</span>
                          </div>
                          <p className="text-center text-xs font-semibold text-dashboard-foreground leading-tight">{name}</p>
                          <p className="text-xs text-muted-foreground">{done}/{total} defended</p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

            </div>
          )}

          {/* ── Export modal ── */}
          <Modal open={exportOpen} onClose={() => setExportOpen(false)} title="Export Analytics Report" size="sm">
            <form onSubmit={handleExport}>
              <Field label="Format" id="exp-format">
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
                    <option key={d.id ?? d.name} value={d.name}>{d.name}</option>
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
