import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Mail, Hash, ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { AuthShell, AuthRoleTabs } from "@/components/auth/AuthShell";

const ForgotPassword = () => {
  const [roleTab, setRoleTab] = useState<"student" | "staff">("staff");
  const [loading, setLoading] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [sent, setSent] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = identifier.trim();
    if (!trimmed) {
      toast.error(roleTab === "student" ? "Enter your NumApogée" : "Enter your email");
      return;
    }

    setLoading(true);
    try {
      const body =
        roleTab === "student"
          ? { code_apogee: trimmed }
          : { email: trimmed.toLowerCase() };

      const res = await fetchFromApi("/auth/forgot-password/", {
        method: "POST",
        body: JSON.stringify(body),
      });

      setMaskedEmail(res.email || trimmed);
      setSent(true);
      toast.success(res.message || "Reset link sent. Check your inbox.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not send reset link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {!sent ? (
        <>
          <header className="mb-6">
            <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Recovery</p>
            <h1 className="font-display text-4xl font-semibold">Forgot password?</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              We will email you a link to reset your password. The link expires in 30 minutes.
            </p>
          </header>

          <AuthRoleTabs value={roleTab} onChange={setRoleTab} />

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="identifier" className="text-xs uppercase tracking-wider text-muted-foreground">
                {roleTab === "student" ? "NumApogée" : "Email"}
              </Label>
              <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                {roleTab === "student" ? (
                  <Hash className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Mail className="h-4 w-4 text-muted-foreground" />
                )}
                <Input
                  id="identifier"
                  type={roleTab === "staff" ? "email" : "text"}
                  placeholder={roleTab === "student" ? "e.g. 22001234" : "you@university.edu"}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                />
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              {roleTab === "student"
                ? "Your account must have an email on file (whitelist or profile). Otherwise contact your administrator."
                : "Use the same email you registered with."}
            </p>

            <Button
              type="submit"
              disabled={loading}
              className="group h-12 w-full rounded-lg bg-foreground text-background text-sm font-medium tracking-wide transition-all duration-300 hover:bg-foreground/90 hover:shadow-glow-accent"
            >
              {loading ? "Sending link..." : (
                <span className="inline-flex items-center gap-2">
                  Send reset link
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              )}
            </Button>
          </form>
        </>
      ) : (
        <div className="text-center">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full border border-border bg-secondary">
            <CheckCircle2 className="h-6 w-6 text-foreground" />
          </div>
          <h1 className="font-display text-3xl font-semibold">Check your inbox</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            If an account exists with a registered email, we sent a password reset link
            {maskedEmail ? (
              <>
                {" "}
                to <span className="text-foreground">{maskedEmail}</span>
              </>
            ) : null}
            . The link expires in 30 minutes.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            In development, check the Django server console for the email content.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSent(false);
              setIdentifier("");
              setMaskedEmail("");
            }}
            className="mt-6 h-11 rounded-lg border-border bg-secondary/50 hover:bg-secondary"
          >
            Use a different {roleTab === "student" ? "NumApogée" : "email"}
          </Button>
        </div>
      )}

      <p className="mt-8 text-center text-sm text-muted-foreground">
        <Link to="/" className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
};

export default ForgotPassword;
