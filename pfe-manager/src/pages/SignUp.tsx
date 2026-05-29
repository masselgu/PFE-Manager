import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, GraduationCap, Lock, Mail, User, Hash, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";

const SignUp = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [codeApogee, setCodeApogee] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName || !email || !password) {
      toast.error("Please fill in all required fields");
      return;
    }
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (!agreed) {
      toast.error("Please accept the terms to continue");
      return;
    }
    setLoading(true);
    
    try {
      const res = await fetchFromApi("/auth/register/", {
        method: "POST",
        body: JSON.stringify({
          username: email.split("@")[0],
          name: fullName,
          email: email,
          password: password,
          code_apogee: codeApogee,
        })
      });
      setLoading(false);
      toast.success(res.message || "Account created! Please wait for an admin to verify your account.");
      navigate("/");
    } catch (err: any) {
      setLoading(false);
      toast.error(err.message || "Registration failed. Try again.");
    }
  };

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
              <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Get started</p>
              <h1 className="font-display text-4xl font-semibold">Create account</h1>
              <p className="mt-3 text-sm text-muted-foreground">
                Join PFE Manager to plan, track and defend your final year project.
              </p>
            </header>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-xs uppercase tracking-wider text-muted-foreground">Full name</Label>
                <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <Input
                    id="name"
                    type="text"
                    placeholder="Jane Doe"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                  />
                </div>
              </div>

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
                <Label htmlFor="code_apogee" className="text-xs uppercase tracking-wider text-muted-foreground">
                  Numéro Apogée <span className="text-muted-foreground/60 normal-case">(Étudiants uniquement)</span>
                </Label>
                <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                  <Hash className="h-4 w-4 text-muted-foreground" />
                  <Input
                    id="code_apogee"
                    type="text"
                    placeholder="APO-2024-001"
                    value={codeApogee}
                    onChange={(e) => setCodeApogee(e.target.value)}
                    className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">Password</Label>
                <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                  <Lock className="h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="At least 8 characters"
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

              <div className="flex items-start gap-2 pt-1">
                <Checkbox id="terms" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
                <Label htmlFor="terms" className="text-sm text-muted-foreground font-normal cursor-pointer leading-relaxed">
                  I agree to the <span className="text-foreground underline-offset-4 hover:underline">Terms</span> and <span className="text-foreground underline-offset-4 hover:underline">Privacy Policy</span>.
                </Label>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="group h-12 w-full rounded-lg bg-foreground text-background text-sm font-medium tracking-wide transition-all duration-300 hover:bg-foreground/90 hover:shadow-glow-accent"
              >
                {loading ? "Creating account..." : (
                  <span className="inline-flex items-center gap-2">
                    Create account
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                )}
              </Button>
            </form>

            <p className="mt-8 text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link to="/" className="font-medium text-foreground underline-offset-4 hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
};

export default SignUp;
