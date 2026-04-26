import { useState, useEffect } from "react";
import { fetchFromApi } from "@/api";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { AcademicWorkflow } from "@/components/pfe/AcademicWorkflow";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";

type AcademicYear = { id?: number; label: string; step: number; active: boolean; };



const TOTAL_STEPS = 5;
const stepLabels: Record<number, string> = {
  1: "Team Formation",
  2: "Topic Proposal",
  3: "Topic Selection",
  4: "Final Submission",
  5: "Defense",
};

export default function AcademicYearPage() {
  const [years, setYears]   = useState<AcademicYear[]>([]);
  const [newOpen, setNewOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [confirmDeact, setConfirmDeact] = useState(false);

  useEffect(() => {
    fetchFromApi("/academic-years/").then(setYears).catch(err => toast.error("Failed to fetch academic years"));
  }, []);

  const active = years.find((y) => y.active);

  async function setStep(delta: number) {
    if (!active || !active.id) return;
    const next = active.step + delta;
    if (next < 1 || next > TOTAL_STEPS) return;
    
    try {
      const updated = await fetchFromApi(`/academic-years/${active.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...active, step: next })
      });
      setYears((prev) => prev.map((y) => y.id === active.id ? updated : y));
      toast.success(`Moved to Step ${next}: ${stepLabels[next]}`);
    } catch(err) { toast.error("Failed to change step"); }
  }

  async function handleDeactivate() {
    if (!active || !active.id) return;
    try {
      const updated = await fetchFromApi(`/academic-years/${active.id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...active, active: false })
      });
      setYears((prev) => prev.map((y) => y.id === active.id ? updated : y));
      toast.success("Academic year deactivated");
      setConfirmDeact(false);
    } catch(err) { toast.error("Failed to deactivate"); }
  }

  async function handleActivate(id: number) {
    try {
      // First, deactivate any currently active year
      if (active && active.id) {
        await fetchFromApi(`/academic-years/${active.id}/`, {
          method: "PUT",
          body: JSON.stringify({ ...active, active: false })
        });
      }
      
      const target = years.find((y) => y.id === id);
      if (!target) return;
      
      const updated = await fetchFromApi(`/academic-years/${id}/`, {
        method: "PUT",
        body: JSON.stringify({ ...target, active: true })
      });
      
      // Update both in local state
      setYears((prev) => prev.map((y) => {
        if (y.id === id) return updated;
        if (y.active) return { ...y, active: false };
        return y;
      }));
      toast.success(`Academic year ${target.label} activated`);
    } catch(err) { toast.error("Failed to activate"); }
  }

  async function handleNewYear(e: React.FormEvent) {
    e.preventDefault();
    if (years.some((y) => y.label === newLabel)) {
      toast.error(`Academic year "${newLabel}" already exists`);
      return;
    }
    
    try {
      const newYear = await fetchFromApi("/academic-years/", {
        method: "POST",
        body: JSON.stringify({ label: newLabel, step: 1, active: false })
      });
      setYears((prev) => [newYear, ...prev]);
      toast.success(`Academic year "${newLabel}" created`);
      setNewOpen(false); setNewLabel("");
    } catch(err) { toast.error("Failed to create academic year"); }
  }

  return (
    <DashboardLayout activePage="academic-year">
      <PageTitle title="Academic Year" subtitle="Manage academic years and PFE workflow" actionLabel="New Academic Year" onAction={() => setNewOpen(true)} />

      {/* Active year panel */}
      {active && (
      <section className="rounded-xl border border-border/70 bg-dashboard-card p-6 text-foreground shadow-sm">
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold">{active.label}</h2>
            <p className="text-sm text-muted-foreground">
              Currently on Step {active.step} — {stepLabels[active.step]}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep(-1)}
              disabled={active.step <= 1}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Previous Step
            </button>
            <button
              type="button"
              onClick={() => setStep(1)}
              disabled={active.step >= TOTAL_STEPS}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-dashboard-sidebar px-4 text-sm font-semibold text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next Step <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Workflow visualization */}
        <div className="rounded-xl border border-border/70 bg-surface p-6 sm:p-8">
          <h3 className="mb-7 text-xl font-bold">PFE Workflow Progress</h3>
          <AcademicWorkflow light activeStep={active.step} />
        </div>

        {/* Step progress bar */}
        <div className="mt-5">
          <div className="mb-2 flex justify-between text-xs text-muted-foreground">
            <span>Step {active.step} of {TOTAL_STEPS}</span>
            <span>{Math.round((active.step / TOTAL_STEPS) * 100)}% complete</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-chart-3 transition-all duration-500"
              style={{ width: `${(active.step / TOTAL_STEPS) * 100}%` }}
            />
          </div>
        </div>
      </section>
      )}

      {/* All academic years */}
      <section className="mt-7">
        <h2 className="mb-4 text-lg font-bold">All Academic Years</h2>
        <div className="space-y-3">
          {years.map((y) => (
            <article
              key={y.label}
              className="flex flex-col gap-4 rounded-xl border border-border/70 bg-dashboard-card p-5 text-foreground shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-4">
                <Calendar className="h-6 w-6 text-muted-foreground" />
                <div>
                  <h3 className="font-bold">{y.label}</h3>
                  <p className="text-sm text-muted-foreground">
                    {y.active ? `Step ${y.step} of ${TOTAL_STEPS} — ${stepLabels[y.step]}` : "Completed"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {y.active ? (
                  <>
                    <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success">Active</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDeact(true)}
                      className="rounded-full border border-border px-4 py-2 text-sm font-semibold transition hover:bg-surface"
                    >
                      Deactivate
                    </button>
                  </>
                ) : (
                  <>
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">Archived</span>
                    <button onClick={() => handleActivate(y.id!)} className="px-3 py-1 text-xs font-medium text-success bg-success/10 hover:bg-success/20 rounded-md transition-colors">
                      Activate
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* New Academic Year Modal */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New Academic Year" size="sm">
        <form onSubmit={handleNewYear}>
          <Field label="Academic Year" id="ay-label">
            <input
              id="ay-label"
              className={inputCls}
              placeholder="e.g. 2026-2027"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              required
              pattern="\d{4}-\d{4}"
              title="Format: YYYY-YYYY"
            />
          </Field>
          <p className="mb-4 rounded-lg bg-surface px-3 py-2 text-xs text-muted-foreground">
            Starting a new year will archive the current active year and begin at Step 1: Team Formation.
          </p>
          <SubmitBtn label="Start Academic Year" />
        </form>
      </Modal>

      {/* Deactivate Confirm Modal */}
      <Modal open={confirmDeact} onClose={() => setConfirmDeact(false)} title="Deactivate Year?" size="sm">
        <p className="mb-6 text-sm text-muted-foreground">
          Are you sure you want to deactivate <strong className="text-foreground">{active?.label}</strong>? It will be archived.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setConfirmDeact(false)}
            className="flex-1 rounded-lg border border-border py-2.5 text-sm font-semibold transition hover:bg-surface"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDeactivate}
            className="flex-1 rounded-lg bg-destructive py-2.5 text-sm font-semibold text-white transition hover:bg-destructive/80"
          >
            Deactivate
          </button>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
