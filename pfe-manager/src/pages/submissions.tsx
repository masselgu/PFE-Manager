import { useRef, useState, useEffect } from "react";
import { fetchFromApi } from "@/api";
import {
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  Upload,
  XCircle,
  FilePlus2,
  ExternalLink,
  Tag,
  AlignLeft,
  BookOpen,
  Trash2,
  Pencil
} from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";

type SubStatus = "Waiting" | "Accepted" | "Needs Revision";
const statusConfig: Record<SubStatus, { bg: string; text: string; icon: React.ElementType }> = {
  "Waiting":        { bg: "bg-warning/15",     text: "text-warning",     icon: Clock },
  "Accepted":       { bg: "bg-success/15",     text: "text-success",     icon: CheckCircle2 },
  "Needs Revision": { bg: "bg-destructive/15", text: "text-destructive", icon: XCircle },
};

type Submission = {
  id: number;
  title: string;
  team: string;
  topic: string;
  size: string;
  date: string;
  status: SubStatus;
  hasRepo: boolean;
  repoUrl: string;
  reportType: string;
  abstract: string;
  keywords: string;
  pageCount: string;
  filiere: string;
};



const teams = ["wlad lkhayriya","DataMinds","EmbedTech","MathFlow","NetCore","Team Alpha","MathFlow"];
const reportTypes = ["Final Report", "Draft", "Appendix", "Technical Document", "Research Paper"];
const filieres=["Génie Informatique","Intelligence Artificielle","Réseaux & Systèmes","Mathématiques & Modélisation","Statistiques & Data","Systèmes Embarqués"];

export default function SubmissionsPage() {
  const { profile } = useUser();
  const isAdmin = profile?.role === "Admin" || profile?.role === "Administrator";
  const [subs, setSubs]           = useState<Submission[]>([]);
  const [filterFiliere, setFilterFiliere] = useState("All");
  const [addOpen, setAddOpen]     = useState(false);
  const [reviewSub, setReviewSub] = useState<Submission | null>(null);
  const [detailSub, setDetailSub] = useState<Submission | null>(null);

  useEffect(() => {
    fetchFromApi("/submissions/").then(setSubs).catch(err => toast.error("Failed to fetch submissions"));
  }, []);

  // Delete
  async function handleDelete(id: number) {
    try {
      await fetchFromApi(`/submissions/${id}/`, { method: "DELETE" });
      setSubs(subs.filter(s => s.id !== id));
      toast.success("Submission deleted");
    } catch(err) { toast.error("Failed to delete submission"); }
  }

  // Add form
  const [aTitle,    setATitle]    = useState("");
  const [aTeam,     setATeam]     = useState(teams[0]);
  const [aType,     setAType]     = useState(reportTypes[0]);
  const [aAbstract, setAAbstract] = useState("");
  const [aKeywords, setAKeywords] = useState("");
  const [aPages,    setAPages]    = useState("");
  const [aRepo,     setARepo]     = useState("");
  const [aFile,     setAFile]     = useState<File | null>(null);
  const [aDragging, setADragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Review form
  const [rStatus,   setRStatus]   = useState<SubStatus>("Accepted");
  const [rFeedback, setRFeedback] = useState("");



  function handleFileDrop(e: React.DragEvent) {
    e.preventDefault(); setADragging(false);
    const file = e.dataTransfer.files[0];
    if (file?.type === "application/pdf") { setAFile(file); setATitle(file.name); }
    else toast.error("Please drop a PDF file");
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) { setAFile(file); setATitle(file.name); }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!aFile) return toast.error("Please upload a PDF file");
    
    try {
      const newSub = await fetchFromApi("/submissions/", {
        method: "POST",
        body: JSON.stringify({
          title: aTitle, team: aTeam, topic: "New Topic", size: (aFile.size / 1024 / 1024).toFixed(1) + " MB",
          date: new Date().toLocaleDateString("en-GB", { month: "short", day: "numeric", year: "numeric" }),
          status: "Waiting", hasRepo: !!aRepo, repoUrl: aRepo, reportType: aType, abstract: aAbstract, keywords: aKeywords, pageCount: aPages,
          filiere: filterFiliere === "All" ? filieres[0] : filterFiliere
        })
      });
      setSubs((p) => [newSub, ...p]);
      toast.success("Submission uploaded successfully");
      setAddOpen(false); setAFile(null); setATitle(""); setAAbstract(""); setAKeywords(""); setAPages("");
    } catch(err) { toast.error("Failed to upload submission"); }
  }

  const subsByFiliere = filterFiliere === "All" ? subs : subs.filter(s => s.filiere === filterFiliere);

  const statItems = [
    { label: "Total",          value: subsByFiliere.length,                                                color: "text-chart-3",     bg: "bg-chart-3/15" },
    { label: "Waiting Review", value: subsByFiliere.filter((s) => s.status === "Waiting").length,          color: "text-warning",     bg: "bg-warning/15" },
    { label: "Accepted",       value: subsByFiliere.filter((s) => s.status === "Accepted").length,         color: "text-success",     bg: "bg-success/15" },
    { label: "Needs Revision", value: subsByFiliere.filter((s) => s.status === "Needs Revision").length,   color: "text-destructive", bg: "bg-destructive/15" },
  ];

  async function handleReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewSub) return;
    try {
      const updated = await fetchFromApi(`/submissions/${reviewSub.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...reviewSub, status: rStatus })
      });
      setSubs((prev) => prev.map((s) => s.id === reviewSub.id ? updated : s));
      toast.success(`Status updated to "${rStatus}"`);
      setReviewSub(null); setRFeedback("");
    } catch(err) { toast.error("Failed to update status"); }
  }

  return (
    <DashboardLayout activePage="submissions">
      <PageTitle title="Submissions" subtitle="Track final reports and project documents" actionLabel="Submit Report" onAction={() => setAddOpen(true)} />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label htmlFor="filiere-filter" className="text-sm font-semibold text-dashboard-foreground">Filière:</label>
        <select 
          id="filiere-filter"
          className="rounded-lg border border-border/60 bg-dashboard-card px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition hover:border-border focus:border-chart-3 focus:ring-1 focus:ring-chart-3/50"
          value={filterFiliere}
          onChange={(e) => setFilterFiliere(e.target.value)}
        >
          <option value="All">All Filières</option>
          {filieres.map(f => <option key={f} value={f}>{f}</option>)}
        </select>
      </div>

      {/* Stats */}
      <section className="mb-7 grid gap-3 grid-cols-2 lg:grid-cols-4" aria-label="Stats">
        {statItems.map((s) => (
          <article key={s.label} className="flex items-center gap-3 rounded-xl border border-border/60 bg-dashboard-card p-4 shadow-sm">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${s.bg}`}>
              <Upload className={`h-4 w-4 ${s.color}`} />
            </div>
            <div>
              <p className="text-xl font-bold leading-none">{s.value}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{s.label}</p>
            </div>
          </article>
        ))}
      </section>

      {/* Submissions list */}
      <section className="space-y-3" aria-label="Submissions">
        {subsByFiliere.map((sub) => {
          const cfg = statusConfig[sub.status];
          const StatusIcon = cfg.icon;
          return (
            <article key={sub.id} className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm transition hover:shadow-elegant">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                {/* Left */}
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-destructive/10">
                    <FileText className="h-6 w-6 text-destructive" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-body text-sm font-bold text-dashboard-foreground">{sub.title}</h2>
                      <span className="rounded-full border border-border/50 bg-surface px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{sub.reportType}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{sub.team} · {sub.topic}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{sub.size}{sub.pageCount ? ` · ${sub.pageCount} pages` : ""} · {sub.date}</p>
                    {sub.keywords && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {sub.keywords.split(",").map((k) => (
                          <span key={k} className="rounded-full bg-surface px-2 py-0.5 text-[10px] text-muted-foreground">{k.trim()}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right */}
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {sub.hasRepo && (
                    <a href={`https://${sub.repoUrl}`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-surface px-2.5 py-1 text-xs text-muted-foreground transition hover:text-foreground">
                      <GitBranch className="h-3 w-3" /> Repo <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${cfg.bg} ${cfg.text}`}>
                    <StatusIcon className="h-3.5 w-3.5" />{sub.status}
                  </span>
                  <button type="button" onClick={() => setDetailSub(sub)}
                    className="rounded-lg border border-border/60 bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground">
                    View
                  </button>
                  <button type="button" onClick={() => { setReviewSub(sub); setRStatus(sub.status); setRFeedback(""); }}
                    className="rounded-lg border border-border/60 bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground">
                    Review
                  </button>
                  {isAdmin && (
                    <div className="flex items-center gap-1 border-l border-border/60 pl-2 ml-1">
                      <button type="button" onClick={() => setDetailSub(sub)} className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-surface hover:text-chart-3 transition" title="Edit">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" onClick={() => handleDelete(sub.id)} className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition" title="Delete">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* ── Submit Report Modal ── */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Submit PFE Report" size="lg">
        <form onSubmit={handleAdd}>
          {/* PDF drop zone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setADragging(true); }}
            onDragLeave={() => setADragging(false)}
            onDrop={handleFileDrop}
            onClick={() => fileRef.current?.click()}
            className={`mb-5 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed py-8 text-center transition ${aDragging ? "border-primary bg-primary/10" : "border-border/60 bg-surface/50 hover:border-primary/50 hover:bg-surface"}`}
          >
            <FilePlus2 className={`h-10 w-10 ${aDragging ? "text-primary" : "text-muted-foreground"}`} />
            {aFile ? (
              <div>
                <p className="font-semibold text-foreground">{aFile.name}</p>
                <p className="text-xs text-muted-foreground">{(aFile.size / 1024 / 1024).toFixed(2)} MB · PDF</p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-foreground">Drop your PDF report here</p>
                <p className="text-xs text-muted-foreground">or click to browse — PDF only</p>
              </div>
            )}
            <input ref={fileRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleFileSelect} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Report Title" id="sub-title">
              <input id="sub-title" className={inputCls} placeholder="e.g. final_report.pdf" value={aTitle} onChange={(e) => setATitle(e.target.value)} required />
            </Field>
            <Field label="Team" id="sub-team">
              <select id="sub-team" className={inputCls} value={aTeam} onChange={(e) => setATeam(e.target.value)}>
                {teams.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Report Type" id="sub-type">
              <select id="sub-type" className={inputCls} value={aType} onChange={(e) => setAType(e.target.value)}>
                {reportTypes.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Number of Pages" id="sub-pages">
              <input id="sub-pages" type="number" min="1" className={inputCls} placeholder="e.g. 80" value={aPages} onChange={(e) => setAPages(e.target.value)} />
            </Field>
          </div>

          <Field label="Abstract / Summary" id="sub-abstract">
            <div className="relative">
              <AlignLeft className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <textarea id="sub-abstract" className={`${inputCls} pl-9`} rows={3} placeholder="Brief description of the project and its contributions…" value={aAbstract} onChange={(e) => setAAbstract(e.target.value)} />
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Keywords" id="sub-keywords">
              <div className="relative">
                <Tag className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="sub-keywords" className={`${inputCls} pl-9`} placeholder="e.g. AI, NLP, Platform" value={aKeywords} onChange={(e) => setAKeywords(e.target.value)} />
              </div>
            </Field>
            <Field label="GitHub Repository URL" id="sub-repo">
              <div className="relative">
                <GitBranch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input id="sub-repo" className={`${inputCls} pl-9`} placeholder="github.com/user/repo" value={aRepo} onChange={(e) => setARepo(e.target.value)} />
              </div>
            </Field>
          </div>

          <SubmitBtn label="Submit Report" />
        </form>
      </Modal>

      {/* ── View Report Detail Modal ── */}
      <Modal open={!!detailSub} onClose={() => setDetailSub(null)} title="Report Details" size="md">
        {detailSub && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-destructive/10 p-4">
              <FileText className="h-8 w-8 shrink-0 text-destructive" />
              <div>
                <p className="font-bold text-dashboard-foreground">{detailSub.title}</p>
                <p className="text-xs text-muted-foreground">{detailSub.reportType} · {detailSub.size}{detailSub.pageCount ? ` · ${detailSub.pageCount} pages` : ""}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[["Team", detailSub.team], ["Topic", detailSub.topic], ["Submitted", detailSub.date], ["Status", detailSub.status]].map(([l, v]) => (
                <div key={l} className="rounded-xl border border-border/60 bg-surface p-3">
                  <p className="text-xs text-muted-foreground">{l}</p>
                  <p className="mt-0.5 text-sm font-semibold text-dashboard-foreground">{v}</p>
                </div>
              ))}
            </div>

            {detailSub.abstract && (
              <div className="rounded-xl border border-border/60 bg-surface p-4">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <BookOpen className="h-3.5 w-3.5" /> Abstract
                </p>
                <p className="text-sm leading-relaxed text-dashboard-foreground">{detailSub.abstract}</p>
              </div>
            )}

            {detailSub.keywords && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Keywords</p>
                <div className="flex flex-wrap gap-1.5">
                  {detailSub.keywords.split(",").map((k) => (
                    <span key={k} className="rounded-full bg-chart-3/15 px-3 py-1 text-xs font-medium text-chart-3">{k.trim()}</span>
                  ))}
                </div>
              </div>
            )}

            {detailSub.hasRepo && (
              <a href={`https://${detailSub.repoUrl}`} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-xl border border-border/60 bg-surface px-4 py-3 text-sm text-muted-foreground transition hover:text-foreground">
                <GitBranch className="h-4 w-4" />{detailSub.repoUrl}<ExternalLink className="ml-auto h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </Modal>

      {/* ── Review Modal ── */}
      <Modal open={!!reviewSub} onClose={() => setReviewSub(null)} title={`Review: ${reviewSub?.title ?? ""}`}>
        <form onSubmit={handleReview}>
          <div className="mb-4 rounded-xl border border-border/60 bg-surface p-3 text-sm text-muted-foreground">
            <p><span className="font-semibold text-foreground">Team:</span> {reviewSub?.team}</p>
            <p><span className="font-semibold text-foreground">Topic:</span> {reviewSub?.topic}</p>
          </div>
          <Field label="New Status" id="review-status">
            <select id="review-status" className={inputCls} value={rStatus} onChange={(e) => setRStatus(e.target.value as SubStatus)}>
              <option value="Waiting">Waiting</option>
              <option value="Accepted">Accepted</option>
              <option value="Needs Revision">Needs Revision</option>
            </select>
          </Field>
          <Field label="Feedback" id="review-feedback">
            <textarea id="review-feedback" className={inputCls} rows={3} placeholder="Leave feedback for the team…" value={rFeedback} onChange={(e) => setRFeedback(e.target.value)} />
          </Field>
          <SubmitBtn label="Save Review" />
        </form>
      </Modal>
    </DashboardLayout>
  );
}
