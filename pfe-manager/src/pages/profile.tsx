import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  Check,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Save,
  Shield,
  User,
  Building2,
  Eye,
  EyeOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardLayout, PageTitle } from "@/components/pfe/DashboardLayout";
import { Field, inputCls } from "@/components/pfe/Modal";
import { useUser } from "@/context/UserContext";
import { fetchFromApi } from "@/api";
import {
  displayResponsibilities,
  isStudentRole,
  isTeacherRole,
  RESPONSIBILITY_LABELS,
} from "@/lib/roles";
import {
  passwordStrengthScore,
  validatePasswordPolicy,
} from "@/lib/passwordPolicy";

const MAX_AVATAR_BYTES = 500_000;
const readOnlyCls = `${inputCls} cursor-not-allowed bg-secondary/50`;

function applyMePayload(
  me: Record<string, unknown>,
  updateProfile: (partial: Record<string, unknown>) => void
) {
  const name = String(me.name || "");
  const nameParts = name.split(" ");
  const initials = nameParts.map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  updateProfile({
    name,
    email: me.email,
    phone: me.phone ?? "",
    dept: me.dept ?? "",
    filiere: me.filiere ?? "",
    filieres: Array.isArray(me.filieres) ? me.filieres : [],
    anneeUniversitaire: me.anneeUniversitaire ?? "",
    role: me.role ?? "",
    bio: me.bio ?? "",
    avatarColor: me.avatarColor ?? "bg-chart-3",
    avatarImg: (me.avatarImg as string | null) ?? null,
    code_apogee: me.code_apogee ?? "",
    responsibilities: Array.isArray(me.responsibilities) ? me.responsibilities : [],
    initials,
  });
}

export default function ProfilePage() {
  const { profile, updateProfile, avatarColors } = useUser();

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");

  const fileRef = useRef<HTMLInputElement>(null);

  const passwordValidation = useMemo(
    () =>
      validatePasswordPolicy(newPwd, {
        name: profile?.name,
        email: profile?.email,
      }),
    [newPwd, profile?.name, profile?.email]
  );

  const passwordStrength = passwordStrengthScore(passwordValidation.checks);

  useEffect(() => {
    if (!profile) return;
    setPhone(profile.phone || "");
    setBio(profile.bio || "");
  }, [profile?.phone, profile?.bio]);

  useEffect(() => {
    setLoading(true);
    fetchFromApi("/auth/me/")
      .then((me) => applyMePayload(me as Record<string, unknown>, updateProfile))
      .catch(() => toast.error("Failed to load profile"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!profile) return null;

  const extras = displayResponsibilities(profile.responsibilities);
  const roleLabel = isTeacherRole(profile.role) ? "Teacher (Encadrant)" : profile.role;
  const filiereDisplay =
    profile.filiere ||
    (profile.filieres && profile.filieres.length > 0 ? profile.filieres.join(", ") : "—");

  async function persistProfile(partial: Record<string, unknown>, successMsg: string) {
    const res = await fetchFromApi("/auth/profile/", {
      method: "PATCH",
      body: JSON.stringify(partial),
    });
    applyMePayload(res as Record<string, unknown>, updateProfile);
    toast.success(successMsg);
  }

  function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Image must be under 500 KB");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const base64Str = reader.result as string;
      updateProfile({ avatarImg: base64Str });
      try {
        await persistProfile({ avatarImg: base64Str }, "Profile photo updated");
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Failed to save photo");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function handleColorPick(color: string) {
    updateProfile({ avatarImg: null, avatarColor: color });
    try {
      await persistProfile({ avatarImg: null, avatarColor: color }, "Avatar colour updated");
    } catch {
      toast.error("Failed to save avatar colour");
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await persistProfile({ phone, bio }, "Profile saved");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleRemovePhoto() {
    updateProfile({ avatarImg: null });
    try {
      await persistProfile({ avatarImg: null }, "Photo removed");
    } catch {
      toast.error("Failed to remove photo");
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPwd) {
      toast.error("Enter your current password");
      return;
    }
    if (!passwordValidation.valid) {
      toast.error(passwordValidation.errors[0] || "Password does not meet requirements");
      return;
    }
    if (newPwd !== confirmPwd) {
      toast.error("Passwords do not match");
      return;
    }

    setSavingPassword(true);
    try {
      await fetchFromApi("/auth/change-password/", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPwd,
          new_password: newPwd,
        }),
      });
      toast.success("Password changed successfully");
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <DashboardLayout activePage="profile">
      <PageTitle
        title="My Profile"
        subtitle="Manage your photo, contact details, and account security"
      />

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
          <RefreshCw className="h-5 w-5 animate-spin" />
          Loading profile…
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[300px_1fr]">
          <aside className="space-y-5">
            <section className="flex flex-col items-center rounded-2xl border border-border/60 bg-dashboard-card p-8 shadow-sm">
              <div className="relative mb-5">
                {profile.avatarImg ? (
                  <img
                    src={profile.avatarImg}
                    alt="Profile"
                    className="h-28 w-28 rounded-full object-cover ring-4 ring-primary/20"
                  />
                ) : (
                  <div
                    className={`flex h-28 w-28 items-center justify-center rounded-full text-3xl font-bold text-white ring-4 ring-primary/20 ${profile.avatarColor}`}
                  >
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

              <h2 className="text-center text-lg font-bold text-dashboard-foreground">{profile.name}</h2>
              <p className="text-sm text-muted-foreground">{roleLabel}</p>
              {extras.length > 0 && (
                <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                  {extras.map((r) => (
                    <span
                      key={r}
                      className="rounded-full bg-chart-3/15 px-2.5 py-0.5 text-xs font-semibold text-chart-3"
                    >
                      {RESPONSIBILITY_LABELS[r] || r}
                    </span>
                  ))}
                </div>
              )}

              {profile.avatarImg && (
                <button
                  type="button"
                  className="mt-3 text-xs text-destructive underline-offset-4 hover:underline"
                  onClick={handleRemovePhoto}
                >
                  Remove photo
                </button>
              )}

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

            <section className="rounded-2xl border border-border/60 bg-dashboard-card p-5 shadow-sm">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Account
              </p>
              {[
                { icon: Shield, label: "Role", value: roleLabel },
                { icon: Building2, label: "Department", value: profile.dept || "—" },
                { icon: BookOpen, label: "Filière", value: filiereDisplay },
                { icon: Mail, label: "Email", value: profile.email },
                ...(isStudentRole(profile.role)
                  ? [{ icon: GraduationCap, label: "N° Apogée", value: profile.code_apogee || "—" }]
                  : []),
                ...(profile.anneeUniversitaire
                  ? [{ icon: GraduationCap, label: "Academic year", value: profile.anneeUniversitaire }]
                  : []),
              ].map(({ icon: Icon, label, value }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 border-b border-border/40 py-2.5 last:border-0"
                >
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="truncate text-sm font-medium text-dashboard-foreground">{value}</p>
                  </div>
                </div>
              ))}
              <p className="mt-3 text-xs text-muted-foreground">
                Name, role, and department are managed by the administrator.
              </p>
            </section>
          </aside>

          <div className="space-y-6">
            <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-chart-3/15">
                  <User className="h-5 w-5 text-chart-3" />
                </div>
                <div>
                  <h2 className="font-bold text-dashboard-foreground">Personal Information</h2>
                  <p className="text-xs text-muted-foreground">Update phone and bio — saved to your account</p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Full Name (Read-only)" id="profile-name">
                    <input
                      id="profile-name"
                      className={readOnlyCls}
                      value={profile.name}
                      disabled
                      readOnly
                    />
                  </Field>
                  <Field label="Role (Read-only)" id="profile-role">
                    <input id="profile-role" className={readOnlyCls} value={roleLabel} disabled readOnly />
                  </Field>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Email (Read-only)" id="profile-email">
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="profile-email"
                        type="email"
                        className={`${readOnlyCls} pl-9`}
                        value={profile.email}
                        disabled
                        readOnly
                      />
                    </div>
                  </Field>
                  <Field label="Phone Number" id="profile-phone">
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="profile-phone"
                        type="tel"
                        className={`${inputCls} pl-9`}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+212 6XX XXX XXX"
                      />
                    </div>
                  </Field>
                </div>

                <Field label="Bio" id="profile-bio">
                  <textarea
                    id="profile-bio"
                    className={inputCls}
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="A short description about yourself…"
                  />
                </Field>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/80 active:scale-95 disabled:opacity-60"
                  >
                    {savingProfile ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Changes
                  </button>
                </div>
              </form>
            </section>

            <section className="rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-sm">
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning/15">
                  <KeyRound className="h-5 w-5 text-warning" />
                </div>
                <div>
                  <h2 className="font-bold text-dashboard-foreground">Change Password</h2>
                  <p className="text-xs text-muted-foreground">
                    8+ chars with upper & lower case, a number, a symbol, and no weak patterns
                  </p>
                </div>
              </div>

              <form onSubmit={handleChangePassword} className="space-y-4">
                <Field label="Current Password" id="pwd-current">
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="pwd-current"
                      type={showCurrent ? "text" : "password"}
                      className={`${inputCls} pl-9 pr-10`}
                      value={currentPwd}
                      onChange={(e) => setCurrentPwd(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrent((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="New Password" id="pwd-new">
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="pwd-new"
                        type={showNew ? "text" : "password"}
                        className={`${inputCls} pl-9 pr-10`}
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        placeholder="e.g. Pfe@2026x"
                        autoComplete="new-password"
                        minLength={8}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNew((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </Field>
                  <Field label="Confirm New Password" id="pwd-confirm">
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="pwd-confirm"
                        type={showConfirm ? "text" : "password"}
                        className={`${inputCls} pl-9 pr-10`}
                        value={confirmPwd}
                        onChange={(e) => setConfirmPwd(e.target.value)}
                        placeholder="Re-enter new password"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </Field>
                </div>

                {newPwd && (
                  <div className="rounded-lg border border-border/60 bg-surface px-4 py-3">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Password requirements</p>
                    <ul className="mb-3 space-y-1.5">
                      {passwordValidation.checks.map((check) => (
                        <li
                          key={check.id}
                          className={`flex items-start gap-2 text-xs ${
                            check.pass ? "text-success" : "text-muted-foreground"
                          }`}
                        >
                          {check.pass ? (
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive/80" />
                          )}
                          <span>{check.label}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mb-1.5 text-xs text-muted-foreground">Strength</p>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((i) => {
                        const colors = ["bg-destructive", "bg-warning", "bg-chart-3", "bg-success"];
                        const activeColor =
                          passwordStrength > 0 ? colors[passwordStrength - 1] : "bg-secondary";
                        return (
                          <div
                            key={i}
                            className={`h-1.5 flex-1 rounded-full transition-all ${
                              i <= passwordStrength && passwordStrength > 0
                                ? activeColor
                                : "bg-secondary"
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={
                      savingPassword ||
                      !currentPwd ||
                      !passwordValidation.valid ||
                      !confirmPwd ||
                      newPwd !== confirmPwd
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-warning/15 px-5 py-2.5 text-sm font-semibold text-warning transition hover:bg-warning/25 active:scale-95 disabled:opacity-60"
                  >
                    {savingPassword ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    Update Password
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
