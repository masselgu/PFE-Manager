import { useState, useEffect, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, GraduationCap, Lock, Mail, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { useUser } from "@/context/UserContext";
import { AuthPageFrame } from "@/components/auth/AuthPageFrame";

const Index = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const navigate = useNavigate();
  const { login } = useUser();

  useEffect(() => {
    const saved = localStorage.getItem("pfe_remember_email");
    if (saved) {
      setEmail(saved);
      setRemember(true);
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      toast.error("Please enter your email and passcode");
      return;
    }

    setLoading(true);
    try {
      const res = await fetchFromApi("/auth/login/", {
        method: "POST",
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const nameParts = (res.user.name || trimmedEmail).split(" ");
      const initials = nameParts.map((p: string) => p[0]).join("").slice(0, 2).toUpperCase();

      login(res.token, {
        id: res.user.id,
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

      if (remember) {
        localStorage.setItem("pfe_remember_email", trimmedEmail);
      } else {
        localStorage.removeItem("pfe_remember_email");
      }

      toast.success("Welcome back to PFE Manager");
      navigate("/dashboard");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Invalid email or passcode.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageFrame>
      <section className="w-full max-w-md animate-fade-in">
        <div className="mb-8 flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-secondary">
            <GraduationCap className="h-5 w-5 text-foreground" />
          </div>
          <span className="font-display text-xl font-semibold tracking-tight">
            PFE<span className="text-muted-foreground">.Manager</span>
          </span>
        </div>

        <div className="glass-card rounded-2xl p-8 sm:p-10">
          <header className="mb-8">
            <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Sign in</p>
            <h2 className="font-display text-4xl font-semibold">Welcome back</h2>
            <p className="mt-3 text-sm text-muted-foreground">
              Enter your academic email and passcode to continue.
            </p>
          </header>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs uppercase tracking-wider text-muted-foreground">
                Email
              </Label>
              <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@usms.ac.ma"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">
                Passcode
              </Label>
              <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Show passcode"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="remember"
                checked={remember}
                onCheckedChange={(v) => setRemember(v === true)}
              />
              <Label htmlFor="remember" className="cursor-pointer text-sm font-normal text-muted-foreground">
                remember me
              </Label>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="group h-12 w-full rounded-lg bg-primary text-primary-foreground text-sm font-medium tracking-wide transition-all duration-300 hover:bg-primary/90 hover:shadow-glow-accent"
            >
              {loading ? "Signing in…" : (
                <span className="inline-flex items-center gap-2">
                  Login
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              )}
            </Button>
          </form>
        </div>
      </section>
    </AuthPageFrame>
  );
};

export default Index;
