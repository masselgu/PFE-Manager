import { Link } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import type { ReactNode } from "react";

type AuthShellProps = {
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthShell({ children, footer }: AuthShellProps) {
  return (
    <main className="relative min-h-screen w-full overflow-hidden">
      <div className="pointer-events-none absolute -left-40 top-1/4 h-[500px] w-[500px] rounded-full bg-white/[0.04] blur-[140px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[500px] w-[500px] rounded-full bg-white/[0.03] blur-[140px]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage:
            "linear-gradient(hsl(0 0% 100%) 1px, transparent 1px), linear-gradient(90deg, hsl(0 0% 100%) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      <div className="relative z-10 flex min-h-screen items-center justify-center p-6 sm:p-12">
        <section className="w-full max-w-md animate-fade-in">
          <Link to="/" className="mb-8 flex items-center justify-center gap-3 transition-opacity hover:opacity-90">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-secondary">
              <GraduationCap className="h-5 w-5 text-foreground" />
            </div>
            <span className="font-display text-xl font-semibold tracking-tight">
              PFE<span className="text-muted-foreground">.Manager</span>
            </span>
          </Link>

          <div className="glass-card rounded-2xl p-8 sm:p-10">{children}</div>

          {footer ?? (
            <p className="mt-6 text-center text-xs text-muted-foreground">
              By using PFE Manager you agree to our{" "}
              <Link to="/terms" className="text-foreground underline-offset-4 hover:underline">
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link to="/privacy" className="text-foreground underline-offset-4 hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

export function AuthRoleTabs({
  value,
  onChange,
}: {
  value: "student" | "staff";
  onChange: (v: "student" | "staff") => void;
}) {
  return (
    <div className="mb-6 flex rounded-lg border border-border bg-secondary/40 p-1">
      {(
        [
          { id: "student" as const, label: "Student" },
          { id: "staff" as const, label: "Teacher / Staff" },
        ] as const
      ).map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`flex-1 rounded-md py-2 text-sm font-medium transition ${
            value === tab.id
              ? "bg-foreground text-background shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
