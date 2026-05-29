import { useState, useEffect, useCallback } from "react";
import { fetchFromApi, asApiList } from "@/api";
import { Calendar, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { AcademicWorkflow } from "@/components/pfe/AcademicWorkflow";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls, Modal, SubmitBtn } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { hasChefDepartement, isAdminRole } from "@/lib/roles";

type AcademicYear = { id?: number; label: string; step: number; active: boolean };

const TOTAL_STEPS = 5;
const stepLabels: Record<number, string> = {
  1: "Team Formation",
  2: "Topic Proposal",
  3: "Topic Selection",
  4: "Final Submission",
  5: "Defense",
};

const stepDescriptions: Record<number, string> = {
  1: "Students form teams of up to 2 members within their filière.",
  2: "Teachers and students propose PFE topics for review.",
  3: "Teams browse and select approved topics.",
  4: "Teams upload final reports and documents for review.",
  5: "Defenses are scheduled, conducted, and graded.",
};

export default function AcademicYearPage() {
  const { profile } = useUser();
  const canAccess =
    isAdminRole(profile?.role) || hasChefDepartement(profile?.responsibilities);

  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [newOpen, setNewOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [activateOnCreate, setActivateOnCreate] = useState(true);
  const [confirmDeact, setConfirmDeact] = useState(false);
  const [jumpStep, setJumpStep] = useState("1");

  const loadYears = useCallback(() => {
    setLoading(true);
    fetchFromApi("/academic-years/")
      .then((res) => setYears(asApiList<AcademicYear>(res)))
      .catch(() => toast.error("Failed to fetch academic years"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadYears();
  }, [loadYears]);

  const active = years.find((y) => y.active);
  const archivedCount = years.filter((y) => !y.active).length;

  useEffect(() => {
    if (active) setJumpStep(String(active.step));
  }, [active?.id, active?.step]);

  async function patchYear(id: number, payload: Partial<AcademicYear>) {
    const updated = await fetchFromApi(`/academic-years/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setYears((prev) => {
      const next = prev.map((y) => (y.id === id ? { ...y, ...updated } : y));
      if (payload.active) {
        return next.map((y) => (y.id === id ? { ...y, active: true } : { ...y, active: false }));
      }
      return next;
    });
    return updated as AcademicYear;
  }

  async function setStep(delta: number) {
    if (!active?.id) return;
    const next = active.step + delta;
    if (next < 1 || next > TOTAL_STEPS) return;
    try {
      await patchYear(active.id, { step: next });
      toast.success(`Moved to Step ${next}: ${stepLabels[next]}`);
    } catch {
      toast.error("Failed to change step");
    }
  }

  async function handleJumpStep(e: React.FormEvent) {
    e.preventDefault();
    if (!active?.id) return;
    const next = Number(jumpStep);
    if (next < 1 || next > TOTAL_STEPS) return;
    try {
      await patchYear(active.id, { step: next });
      toast.success(`Workflow set to Step ${next}: ${stepLabels[next]}`);
    } catch {
      toast.error("Failed to update step");
    }
  }

  async function handleDeactivate() {
    if (!active?.id) return;
    try {
      await patchYear(active.id, { active: false });
      toast.success("Academic year deactivated");
      setConfirmDeact(false);
    } catch {
      toast.error("Failed to deactivate");
    }
  }

  async function handleActivate(id: number) {
    try {
      await patchYear(id, { active: true });
      const target = years.find((y) => y.id === id);
      toast.success(`Academic year ${target?.label ?? ""} activated`);
    } catch {
      toast.error("Failed to activate");
    }
  }

  async function handleNewYear(e: React.FormEvent) {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    if (years.some((y) => y.label === label)) {
      toast.error(`Academic year "${label}" already exists`);
      return;
    }

    try {
      const newYear = await fetchFromApi("/academic-years/", {
        method: "POST",
        body: JSON.stringify({ label, step: 1, active: activateOnCreate }),
      });
      setYears((prev) => {
        const next = [newYear as AcademicYear, ...prev.map((y) => ({ ...y, active: activateOnCreate ? false : y.active }))];
        if (activateOnCreate) {
          return next.map((y) => ({ ...y, active: y.id === (newYear as AcademicYear).id }));
        }
        return next;
      });
      toast.success(
        activateOnCreate
          ? `Academic year "${label}" created and activated at Step 1`
          : `Academic year "${label}" created`
      );
      setNewOpen(false);
      setNewLabel("");
      setActivateOnCreate(true);
    } catch {
      toast.error("Failed to create academic year");
    }
  }

  return (
    <DashboardLayout activePage="academic-year">
      {!canAccess ? (
        <div className="rounded-xl border border-border/60 bg-dashboard-card p-10 text-center">
          <p className="text-lg font-bold text-dashboard-foreground">Access denied</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Academic year management is available to administrators and chefs de département only.
          </p>
        </div>
      ) : (
        <>
      <PageTitle
        title="Academic Year"
        subtitle="Manage academic years and control the PFE workflow"
        actionLabel={isAdminRole(profile?.role) ? "New Academic Year" : undefined}
        onAction={isAdminRole(profile?.role) ? () => setNewOpen(true) : undefined}
      />

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <RefreshCw className="h-5 w-5 animate-spin" />
          Loading academic years…
        </div>
      ) : (
        <>
          <section className="mb-7 grid gap-3 sm:grid-cols-3">
            {[
              { label: "Total Years", value: years.length.toString() },
              { label: "Active Year", value: active?.label ?? "None" },
              { label: "Current Step", value: active ? `${active.step} / ${TOTAL_STEPS}` : "—" },
            ].map((s) => (
              <article
                key={s.label}
                className="rounded-xl border border-border/60 bg-dashboard-card p-5 shadow-sm"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-2xl font-bold text-dashboard-foreground">{s.value}</p>
                {s.label === "Current Step" && active && (
                  <p className="mt-1 text-xs text-muted-foreground">{stepLabels[active.step]}</p>
                )}
              </article>
            ))}
          </section>

          {active ? (
            <section className="rounded-xl border border-border/70 bg-dashboard-card p-6 text-foreground shadow-sm">
              <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="mb-2 inline-flex rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success">
                    Active
                  </div>
                  <h2 className="text-2xl font-bold">{active.label}</h2>
                  <p className="text-sm text-muted-foreground">
                    Step {active.step} of {TOTAL_STEPS} — {stepLabels[active.step]}
                  </p>
                  <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                    {stepDescriptions[active.step]}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(-1)}
                    disabled={active.step <= 1}
                    className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    disabled={active.step >= TOTAL_STEPS}
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-dashboard-sidebar px-4 text-sm font-semibold text-foreground transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-border/70 bg-surface p-6 sm:p-8">
                <h3 className="mb-7 text-xl font-bold">PFE Workflow Progress</h3>
                <AcademicWorkflow light activeStep={active.step} />
              </div>

              <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
                <div>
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
                <form onSubmit={handleJumpStep} className="flex flex-wrap items-end gap-2">
                  <Field label="Jump to step" id="jump-step">
                    <select
                      id="jump-step"
                      className={inputCls}
                      value={jumpStep}
                      onChange={(e) => setJumpStep(e.target.value)}
                    >
                      {Object.entries(stepLabels).map(([n, label]) => (
                        <option key={n} value={n}>
                          Step {n} — {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button
                    type="submit"
                    className="h-10 rounded-lg border border-border px-4 text-sm font-semibold transition hover:bg-surface"
                  >
                    Apply
                  </button>
                </form>
              </div>
            </section>
          ) : (
            <section className="mb-7 rounded-xl border border-dashed border-border/70 bg-dashboard-card p-10 text-center shadow-sm">
              <Calendar className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
              <h2 className="text-lg font-bold text-dashboard-foreground">No active academic year</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Activate an existing year or create a new one to unlock the PFE workflow for students and teachers.
              </p>
              {archivedCount > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {archivedCount} archived year{archivedCount === 1 ? "" : "s"} available below.
                </p>
              )}
            </section>
          )}

          <section className="mt-7">
            <h2 className="mb-4 text-lg font-bold">All Academic Years</h2>
            {years.length === 0 ? (
              <p className="rounded-xl border border-border/60 bg-dashboard-card p-8 text-center text-sm text-muted-foreground">
                No academic years yet. Create the first one to get started.
              </p>
            ) : (
              <div className="space-y-3">
                {years.map((y) => (
                  <article
                    key={y.id ?? y.label}
                    className="flex flex-col gap-4 rounded-xl border border-border/70 bg-dashboard-card p-5 text-foreground shadow-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-4">
                      <Calendar className="h-6 w-6 text-muted-foreground" />
                      <div>
                        <h3 className="font-bold">{y.label}</h3>
                        <p className="text-sm text-muted-foreground">
                          {y.active
                            ? `Step ${y.step} of ${TOTAL_STEPS} — ${stepLabels[y.step]}`
                            : `Archived at step ${y.step} — ${stepLabels[y.step]}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {y.active ? (
                        <>
                          <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success">
                            Active
                          </span>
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
                          <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                            Archived
                          </span>
                          <button
                            type="button"
                            onClick={() => y.id && handleActivate(y.id)}
                            className="rounded-md bg-success/10 px-3 py-1 text-xs font-medium text-success transition-colors hover:bg-success/20"
                          >
                            Activate
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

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
          <label className="mb-4 flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={activateOnCreate}
              onChange={(e) => setActivateOnCreate(e.target.checked)}
              className="rounded border-border"
            />
            Set as active year (deactivates any other active year)
          </label>
          <p className="mb-4 rounded-lg bg-surface px-3 py-2 text-xs text-muted-foreground">
            New years always start at Step 1: Team Formation. Workflow gates across the platform follow the active year.
          </p>
          <SubmitBtn label="Create Academic Year" />
        </form>
      </Modal>

      <Modal open={confirmDeact} onClose={() => setConfirmDeact(false)} title="Deactivate Year?" size="sm">
        <p className="mb-6 text-sm text-muted-foreground">
          Deactivate <strong className="text-foreground">{active?.label}</strong>? Students and teachers will no longer
          have an active workflow until another year is activated.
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
        </>
      )}
    </DashboardLayout>
  );
}
