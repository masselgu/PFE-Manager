import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Lock, ArrowRight, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordPolicyHints } from "@/components/auth/PasswordPolicyHints";
import { validatePasswordPolicy } from "@/lib/passwordPolicy";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const uid = searchParams.get("uid") || "";
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!uid || !token) {
      toast.error("Invalid reset link. Request a new one.");
      return;
    }
    if (password !== confirm) {
      toast.error("Passwords do not match");
      return;
    }

    const validation = validatePasswordPolicy(password);
    if (!validation.valid) {
      toast.error(validation.errors[0] || "Password does not meet requirements");
      return;
    }

    setLoading(true);
    try {
      const res = await fetchFromApi("/auth/reset-password/", {
        method: "POST",
        body: JSON.stringify({ uid, token, password }),
      });
      toast.success(res.message || "Password reset successfully");
      navigate("/");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setLoading(false);
    }
  };

  if (!uid || !token) {
    return (
      <AuthShell>
        <div className="text-center">
          <h1 className="font-display text-2xl font-semibold">Invalid link</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            This password reset link is missing or incomplete.
          </p>
          <Button asChild className="mt-6 h-11 rounded-lg">
            <Link to="/forgot-password">Request a new link</Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <header className="mb-8">
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Recovery</p>
        <h1 className="font-display text-3xl font-semibold">Set new password</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Choose a strong password for your PFE Manager account.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">
            New password
          </Label>
          <div className="glow-input flex items-center gap-3 rounded-lg px-4">
            <Lock className="h-4 w-4 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-muted-foreground transition-colors hover:text-foreground"
              aria-label="Toggle password"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <PasswordPolicyHints password={password} />

        <div className="space-y-2">
          <Label htmlFor="confirm" className="text-xs uppercase tracking-wider text-muted-foreground">
            Confirm password
          </Label>
          <div className="glow-input flex items-center gap-3 rounded-lg px-4">
            <Lock className="h-4 w-4 text-muted-foreground" />
            <Input
              id="confirm"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </div>
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="group h-12 w-full rounded-lg bg-foreground text-background text-sm font-medium tracking-wide transition-all duration-300 hover:bg-foreground/90 hover:shadow-glow-accent"
        >
          {loading ? "Saving…" : (
            <span className="inline-flex items-center gap-2">
              Update password
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          )}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        <Link to="/" className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
