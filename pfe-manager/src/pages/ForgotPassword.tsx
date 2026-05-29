import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { GraduationCap, Mail, ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const ForgotPassword = () => {
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast.error("Please enter your email");
      return;
    }
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setSent(true);
      toast.success("Reset link sent. Check your inbox.");
    }, 1200);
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
            {!sent ? (
              <>
                <header className="mb-8">
                  <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Recovery</p>
                  <h1 className="font-display text-4xl font-semibold">Forgot password?</h1>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Enter the email tied to your account and we'll send you a link to reset it.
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
                  We sent a password reset link to <span className="text-foreground">{email}</span>. The link expires in 30 minutes.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSent(false)}
                  className="mt-6 h-11 rounded-lg border-border bg-secondary/50 hover:bg-secondary"
                >
                  Use a different email
                </Button>
              </div>
            )}

            <p className="mt-8 text-center text-sm text-muted-foreground">
              <Link to="/" className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
};

export default ForgotPassword;
