import { Link } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";

type AuthShellProps = {
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthShell({ children, footer }: AuthShellProps) {
  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 auth-grid opacity-70" />
      <div className="pointer-events-none absolute -left-32 top-1/4 h-80 w-80 rounded-full auth-blob blur-[100px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-80 w-80 rounded-full auth-blob blur-[100px]" />
      <div className="absolute right-4 top-4 z-20 sm:right-8 sm:top-8">
        <ThemeToggle />
      </div>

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
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
