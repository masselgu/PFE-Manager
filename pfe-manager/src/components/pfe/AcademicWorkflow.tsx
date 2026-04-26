import { Check, ExternalLink, FileText, Shield, Upload } from "lucide-react";

const stepsData = [
  { title: "Step 1: Team Formation", subtitle: "Form teams of max 2 students", icon: Check },
  { title: "Step 2: Topic Proposal", subtitle: "Propose and review topics", icon: FileText },
  { title: "Step 3: Topic Selection", subtitle: "Select available topics", icon: ExternalLink },
  { title: "Step 4: Final Submission", subtitle: "Submit project documents", icon: Upload },
  { title: "Step 5: Defense", subtitle: "Defense scheduling & grading", icon: Shield },
];

export function AcademicWorkflow({ light = false, activeStep = 2 }: { light?: boolean; activeStep?: number }) {
  const steps = stepsData.map((step, index) => {
    const stepNumber = index + 1;
    let state = "locked";
    if (stepNumber < activeStep) state = "done";
    else if (stepNumber === activeStep) state = "active";
    return { ...step, state };
  });
  return (
    <div className="space-y-0">
      {steps.map((step, index) => (
        <div key={step.title} className="relative flex gap-4 pb-5 last:pb-0">
          {index < steps.length - 1 && (
            <div className={`absolute left-4 top-8 bottom-[-4px] w-px ${step.state === "done" ? "bg-success" : light ? "bg-border" : "bg-border"}`} />
          )}
          <div
            className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${step.state === "done"
              ? "border-success bg-success text-primary-foreground"
              : step.state === "active"
                ? light
                  ? "border-dashboard-sidebar bg-dashboard-sidebar text-foreground shadow-elegant"
                  : "border-chart-3 bg-chart-3 text-primary-foreground"
                : light
                  ? "border-border bg-muted text-muted-foreground"
                  : "border-border bg-surface text-muted-foreground"
              }`}
          >
            <step.icon className="h-4 w-4" />
          </div>
          <div>
            <h3 className={`font-semibold ${step.state === "active" && !light ? "text-chart-3" : step.state === "locked" ? "text-muted-foreground" : ""}`}>
              {step.title}
            </h3>
            <p className="text-sm text-muted-foreground">{step.subtitle}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
