import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, Hash, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { useUser } from "@/context/UserContext";
import { AuthShell, AuthRoleTabs } from "@/components/auth/AuthShell";

const Index = () => {
  const [roleTab, setRoleTab] = useState<"student" | "staff">("student");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();
  const { login } = useUser();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    const username =
      roleTab === "student" ? trimmed : trimmed.toLowerCase();

    setLoading(true);
    try {
      const res = await fetchFromApi("/auth/login/", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });

      const nameParts = (res.user.name || username).split(" ");
      const initials = nameParts.map((p: string) => p[0]).join("").slice(0, 2).toUpperCase();

      login(res.token, {
        name: res.user.name,
        email: res.user.email,
        role: res.user.role,
        responsibilities: res.user.responsibilities || [],
        code_apogee: res.user.code_apogee || "",
        phone: res.user.phone || "",
        dept: res.user.dept || res.user.department || "",
        filiere: res.user.filiere || "",
        filieres: Array.isArray(res.user.filieres) ? res.user.filieres : [],
        bio: res.user.bio || "",
        avatarColor: res.user.avatarColor || "bg-chart-3",
        avatarImg: res.user.avatarImg || null,
        initials,
      });

      toast.success("Welcome back to PFE Manager");
      navigate("/dashboard");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Invalid credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <header className="mb-6">
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Sign in</p>
        <h2 className="font-display text-4xl font-semibold">Welcome back</h2>
        <p className="mt-3 text-sm text-muted-foreground">
          Students sign in with NumApogée. Teachers and staff use their institutional email.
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
              autoComplete={roleTab === "staff" ? "email" : "username"}
              className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">
              Password
            </Label>
            <Link to="/forgot-password" className="text-xs text-foreground/80 underline-offset-4 hover:underline">
              Forgot?
            </Link>
          </div>
          <div className="glow-input flex items-center gap-3 rounded-lg px-4">
            <Lock className="h-4 w-4 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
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

        <Button
          type="submit"
          disabled={loading}
          className="group h-12 w-full rounded-lg bg-foreground text-background text-sm font-medium tracking-wide transition-all duration-300 hover:bg-foreground/90 hover:shadow-glow-accent"
        >
          {loading ? "Signing in..." : (
            <span className="inline-flex items-center gap-2">
              Sign in
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          )}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        New to PFE Manager?{" "}
        <Link to="/sign-up" className="font-medium text-foreground underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
};

export default Index;
