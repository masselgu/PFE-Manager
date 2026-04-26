import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, GraduationCap, Lock, Mail, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { useUser } from "@/context/UserContext";

const Index = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();
  const { login } = useUser();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please fill in all fields");
      return;
    }
    setLoading(true);
    
    try {
      // Use the email prefix as username (matches backend registration logic)
      const username = email.includes("@") ? email.split("@")[0] : email;

      const res = await fetchFromApi("/auth/login/", {
        method: "POST",
        body: JSON.stringify({ username, password })
      });

      setLoading(false);

      const nameParts = (res.user.name || username).split(" ");
      const initials = nameParts.map((p: string) => p[0]).join("").slice(0, 2).toUpperCase();

      login(res.token, {
        name: res.user.name,
        email: res.user.email,
        role: res.user.role,
        responsibilities: res.user.responsibilities || [],
        code_apogee: res.user.code_apogee || "",
        phone: res.user.phone || "",
        dept: res.user.department || "",
        bio: res.user.bio || "",
        avatarColor: res.user.avatarColor || "bg-chart-3",
        avatarImg: res.user.avatarImg || null,
        initials,
      });

      toast.success("Welcome back to PFE Manager");
      navigate("/dashboard");
    } catch (err: any) {
      setLoading(false);
      toast.error(err.message || "Invalid credentials or account not verified.");
    }
  };

  return (
    <main className="relative min-h-screen w-full overflow-hidden">
      {/* Subtle ambient light */}
      <div className="pointer-events-none absolute -left-40 top-1/4 h-[500px] w-[500px] rounded-full bg-white/[0.04] blur-[140px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-[500px] w-[500px] rounded-full bg-white/[0.03] blur-[140px]" />

      {/* Grid pattern */}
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
          {/* Logo */}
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
                  Enter your credentials to continue managing your projects.
                </p>
              </header>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-xs uppercase tracking-wider text-muted-foreground">Email</Label>
                  <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@university.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">Password</Label>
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

                <div className="flex items-center gap-2 pt-1">
                  <Checkbox id="remember" />
                  <Label htmlFor="remember" className="text-sm text-muted-foreground font-normal cursor-pointer">
                    Keep me signed in for 30 days
                  </Label>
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

                <div className="relative flex items-center py-2">
                  <div className="flex-grow border-t border-border" />
                  <span className="mx-4 text-[10px] uppercase tracking-[0.25em] text-muted-foreground">or</span>
                  <div className="flex-grow border-t border-border" />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="h-12 w-full rounded-lg border-border bg-secondary/50 hover:bg-secondary"
                >
                  <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                    <path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" opacity=".95"/>
                    <path fill="#fff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" opacity=".75"/>
                    <path fill="#fff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" opacity=".55"/>
                    <path fill="#fff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" opacity=".85"/>
                  </svg>
                  Continue with Google
                </Button>
              </form>

              <p className="mt-8 text-center text-sm text-muted-foreground">
                New to PFE Manager?{" "}
                <Link to="/sign-up" className="font-medium text-foreground underline-offset-4 hover:underline">
                  Create an account
                </Link>
              </p>
            </div>
        </section>
      </div>
    </main>
  );
};

export default Index;
