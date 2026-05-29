import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, User, Hash, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { fetchFromApi } from "@/api";
import { AuthShell, AuthRoleTabs } from "@/components/auth/AuthShell";
import { PasswordPolicyHints } from "@/components/auth/PasswordPolicyHints";
import { validatePasswordPolicy } from "@/lib/passwordPolicy";

const SignUp = () => {
  const navigate = useNavigate();
  const [roleTab, setRoleTab] = useState<"student" | "staff">("student");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [codeApogee, setCodeApogee] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (roleTab === "student") {
      if (!codeApogee.trim() || !password) {
        toast.error("NumApogée and password are required");
        return;
      }
    } else if (!fullName.trim() || !email.trim() || !password) {
      toast.error("Please fill in all required fields");
      return;
    }

    const hints = {
      name: roleTab === "student" ? fullName : fullName,
      email: roleTab === "staff" ? email : undefined,
    };
    const validation = validatePasswordPolicy(password, hints);
    if (!validation.valid) {
      toast.error(validation.errors[0] || "Password does not meet requirements");
      return;
    }

    if (!agreed) {
      toast.error("Please accept the terms to continue");
      return;
    }

    setLoading(true);
    try {
      const body =
        roleTab === "student"
          ? {
              code_apogee: codeApogee.trim(),
              name: fullName.trim() || undefined,
              password,
            }
          : {
              email: email.trim().toLowerCase(),
              name: fullName.trim(),
              password,
            };

      const res = await fetchFromApi("/auth/register/", {
        method: "POST",
        body: JSON.stringify(body),
      });
      toast.success(res.message || "Account created! You can sign in now.");
      navigate("/");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <header className="mb-6">
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Get started</p>
        <h1 className="font-display text-4xl font-semibold">Create account</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Only whitelisted students and staff can register. Your role is assigned automatically.
        </p>
      </header>

      <AuthRoleTabs value={roleTab} onChange={setRoleTab} />

      <form onSubmit={handleSubmit} className="space-y-5">
        {roleTab === "staff" && (
          <div className="space-y-2">
            <Label htmlFor="name" className="text-xs uppercase tracking-wider text-muted-foreground">
              Full name
            </Label>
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
        )}

        {roleTab === "staff" ? (
          <div className="space-y-2">
            <Label htmlFor="email" className="text-xs uppercase tracking-wider text-muted-foreground">
              Institutional email
            </Label>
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
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="code_apogee" className="text-xs uppercase tracking-wider text-muted-foreground">
                NumApogée
              </Label>
              <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                <Hash className="h-4 w-4 text-muted-foreground" />
                <Input
                  id="code_apogee"
                  type="text"
                  placeholder="e.g. 22001234"
                  value={codeApogee}
                  onChange={(e) => setCodeApogee(e.target.value)}
                  className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="name" className="text-xs uppercase tracking-wider text-muted-foreground">
                Full name <span className="normal-case text-muted-foreground/60">(optional)</span>
              </Label>
              <div className="glow-input flex items-center gap-3 rounded-lg px-4">
                <User className="h-4 w-4 text-muted-foreground" />
                <Input
                  id="name"
                  type="text"
                  placeholder="Filled from whitelist if empty"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-12 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                />
              </div>
            </div>
          </>
        )}

        <div className="space-y-2">
          <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">
            Password
          </Label>
          <div className="glow-input flex items-center gap-3 rounded-lg px-4">
            <Lock className="h-4 w-4 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Create a strong password"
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

        <PasswordPolicyHints
          password={password}
          name={fullName}
          email={roleTab === "staff" ? email : undefined}
        />

        <div className="flex items-start gap-2 pt-1">
          <Checkbox id="terms" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
          <Label htmlFor="terms" className="cursor-pointer text-sm font-normal leading-relaxed text-muted-foreground">
            I agree to the{" "}
            <Link to="/terms" className="text-foreground underline-offset-4 hover:underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link to="/privacy" className="text-foreground underline-offset-4 hover:underline">
              Privacy Policy
            </Link>
            .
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
    </AuthShell>
  );
};

export default SignUp;
