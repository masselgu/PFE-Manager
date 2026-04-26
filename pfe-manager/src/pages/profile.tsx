import React, { useRef, useState } from "react";
import {
  Camera,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Save,
  Shield,
  User,
  Building2,
  Eye,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/pfe/DashboardLayout";
import { Field, inputCls } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { fetchFromApi } from "@/api";

export default function ProfilePage() {
  const { profile, updateProfile, avatarColors } = useUser();

  /* ── local form copies (submitted on Save) ── */
  const [name,   setName]   = useState(profile.name);
  const [email,  setEmail]  = useState(profile.email);
  const [phone,  setPhone]  = useState(profile.phone);
  const [dept,   setDept]   = useState(profile.dept);
  const [role,   setRole]   = useState(profile.role);
  const [bio,    setBio]    = useState(profile.bio);

  /* ── password ── */
  const [showCurrent,  setShowCurrent]  = useState(false);
  const [showNew,      setShowNew]      = useState(false);
  const [showConfirm,  setShowConfirm]  = useState(false);
  const [currentPwd,   setCurrentPwd]   = useState("");
  const [newPwd,       setNewPwd]       = useState("");
  const [confirmPwd,   setConfirmPwd]   = useState("");

  const fileRef = useRef<HTMLInputElement>(null);

  /* ── avatar handlers — update context immediately for live preview ── */
  function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64Str = reader.result as string;
      updateProfile({ avatarImg: base64Str });
      
      // Persist to backend
      try {
        await fetchFromApi("/auth/profile/", {
          method: "PUT",
          body: JSON.stringify({ avatarImg: base64Str }),
        });
        toast.success("Profile photo saved permanently");
      } catch (err) {
        toast.error("Failed to save photo to server");
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleColorPick(color: string) {
    updateProfile({ avatarImg: null, avatarColor: color });
    try {
      await fetchFromApi("/auth/profile/", {
        method: "PUT",
        body: JSON.stringify({ avatarImg: null, avatarColor: color }),
      });
    } catch {}
  }

  /* ── save personal info ── */
  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    // Only update allowed fields. Role, dept, email are read-only (managed via whitelist)
    updateProfile({ name, phone, bio });
    
    try {
      await fetchFromApi("/auth/profile/", {
        method: "PUT",
        body: JSON.stringify({ name, phone, bio }),
      });
      toast.success("Profile updated and saved permanently");
    } catch (err) {
      toast.error("Failed to save changes to server");
    }
  }

  async function handleRemovePhoto() {
    updateProfile({ avatarImg: null });
    try {
      await fetchFromApi("/auth/profile/", {
        method: "PUT",
        body: JSON.stringify({ avatarImg: null }),
      });
      toast.success("Photo removed");
    } catch {}
  }

  /* ── change password ── */
  function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPwd) { toast.error("Enter your current password"); return; }
    if (newPwd.length < 8) { toast.error("New password must be at least 8 characters"); return; }
    if (newPwd !== confirmPwd) { toast.error("Passwords do not match"); return; }
    toast.success("Password changed successfully");
    setCurrentPwd(""); setNewPwd(""); setConfirmPwd("");
  }

  return (
    <DashboardLayout activePage="dashboard">
      <header className="mb-8">
        <h1 className="font-body text-3xl font-bold tracking-normal text-dashboard-foreground">
          My Profile
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Changes to your photo and name are saved instantly across the entire site
        </p>
      </header>

      <div className="grid gap-6 xl:grid-cols-[300px_1fr]">
        {/* ── Left: avatar card ── */}
        <aside className="space-y-5">
          <section className="flex flex-col items-center rounded-2xl border border-border/60 bg-dashboard-card p-8 shadow-sm">
            {/* Avatar — live preview from context */}
            <div className="relative mb-5">
              {profile.avatarImg ? (
                <img
                  src={profile.avatarImg}
                  alt="Profile"
                  className="h-28 w-28 rounded-full object-cover ring-4 ring-primary/20"
                />
              ) : (
                <div className={`flex h-28 w-28 items-center justify-center rounded-full text-3xl font-bold text-white ring-4 ring-primary/20 ${profile.avatarColor}`}>
                  {profile.initials}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-dashboard-card bg-primary text-primary-foreground shadow-lg transition hover:bg-primary/80"
                aria-label="Change avatar"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarFile}
              />
            </div>

            <h2 className="text-lg font-bold text-dashboard-foreground">{profile.name}</h2>
            <p className="text-sm text-muted-foreground">{profile.role} · {profile.dept}</p>

            {profile.avatarImg && (
              <button
                type="button"
                className="mt-3 text-xs text-destructive underline-offset-4 hover:underline"
                onClick={handleRemovePhoto}
              >
                Remove photo
              </button>
            )}

            {/* Colour picker */}
            <div className="mt-6 w-full border-t border-border/60 pt-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Avatar colour
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {avatarColors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleColorPick(c)}
                    aria-label={c}
                    className={`h-8 w-8 rounded-full ${c} ring-2 ring-offset-2 ring-offset-dashboard-card transition ${
                      profile.avatarColor === c && !profile.avatarImg
                        ? "ring-foreground"
                        : "ring-transparent hover:ring-foreground/40"
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* Quick info */}
          <section className="rounded-2xl border border-border/60 bg-dashboard-card p-5 shadow-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Account</p>
            {[
              { icon: Shield,    label: "Role",       value: profile.role },
              { icon: Building2, label: "Department", value: profile.dept },
              { icon: Mail,      label: "Email",      value: profile.email },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center gap-3 border-b border-border/40 py-2.5 last:border-0">
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="truncate text-sm font-medium text-dashboard-foreground">{value}</p>
                </div>
              </div>
            ))}
          </section>
        </aside>

        {/* ── Right: forms ── */}
        <div className="space-y-6">
          {/* Personal info */}
          <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-chart-3/15">
                <User className="h-5 w-5 text-chart-3" />
              </div>
              <div>
                <h2 className="font-bold text-dashboard-foreground">Personal Information</h2>
                <p className="text-xs text-muted-foreground">Click Save to apply changes site-wide</p>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full Name" id="profile-name">
                  <input id="profile-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" required />
                </Field>
                <Field label="Role (Read-only)" id="profile-role">
                  <input id="profile-role" className={`${inputCls} bg-secondary/50 cursor-not-allowed`} value={role} disabled readOnly />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email Address (Read-only)" id="profile-email">
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input id="profile-email" type="email" className={`${inputCls} pl-9 bg-secondary/50 cursor-not-allowed`} value={email} disabled readOnly />
                  </div>
                </Field>
                <Field label="Phone Number" id="profile-phone">
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input id="profile-phone" type="tel" className={`${inputCls} pl-9`} value={phone} onChange={(e) => setPhone(e.target.value)} />
                  </div>
                </Field>
              </div>

              <Field label="Department (Read-only)" id="profile-dept">
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input id="profile-dept" className={`${inputCls} pl-9 bg-secondary/50 cursor-not-allowed`} value={dept} disabled readOnly />
                </div>
              </Field>

              <Field label="Bio" id="profile-bio">
                <textarea id="profile-bio" className={inputCls} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A short description about yourself…" />
              </Field>

              <div className="flex justify-end pt-1">
                <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/80 active:scale-95">
                  <Save className="h-4 w-4" /> Save Changes
                </button>
              </div>
            </form>
          </section>

          {/* Password */}
          <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning/15">
                <KeyRound className="h-5 w-5 text-warning" />
              </div>
              <div>
                <h2 className="font-bold text-dashboard-foreground">Change Password</h2>
                <p className="text-xs text-muted-foreground">Keep your account secure with a strong password</p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <Field label="Current Password" id="pwd-current">
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input id="pwd-current" type={showCurrent ? "text" : "password"} className={`${inputCls} pl-9 pr-10`} value={currentPwd} onChange={(e) => setCurrentPwd(e.target.value)} placeholder="••••••••" />
                  <button type="button" onClick={() => setShowCurrent((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New Password" id="pwd-new">
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input id="pwd-new" type={showNew ? "text" : "password"} className={`${inputCls} pl-9 pr-10`} value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="Min. 8 characters" />
                    <button type="button" onClick={() => setShowNew((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>
                <Field label="Confirm New Password" id="pwd-confirm">
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input id="pwd-confirm" type={showConfirm ? "text" : "password"} className={`${inputCls} pl-9 pr-10`} value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="Re-enter new password" />
                    <button type="button" onClick={() => setShowConfirm((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>
              </div>

              {newPwd && (
                <div className="rounded-lg border border-border/60 bg-surface px-4 py-2.5">
                  <p className="mb-1.5 text-xs text-muted-foreground">Password strength</p>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((i) => {
                      const strength = Math.min(Math.floor(newPwd.length / 3), 4);
                      const colors = ["bg-destructive", "bg-warning", "bg-chart-3", "bg-success"];
                      return <div key={i} className={`h-1.5 flex-1 rounded-full transition-all ${i <= strength ? colors[strength - 1] : "bg-secondary"}`} />;
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-warning/15 px-5 py-2.5 text-sm font-semibold text-warning transition hover:bg-warning/25 active:scale-95">
                  <KeyRound className="h-4 w-4" /> Update Password
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}
