import { GraduationCap, MessageSquare, Phone, Shield, X } from "lucide-react";
import type { DirectoryUser } from "@/lib/userDirectory";
import { isTeacherRole, displayResponsibilities, RESPONSIBILITY_LABELS } from "@/lib/roles";

const roleColors: Record<string, string> = {
  Admin: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  Teacher: "bg-chart-3/20 text-chart-3 border-chart-3/30",
  Student: "bg-blue-500/20 text-blue-400 border-blue-500/30",
};

const avatarColors: Record<string, string> = {
  Admin: "bg-purple-500/20 text-purple-400",
  Teacher: "bg-chart-3/20 text-chart-3",
  Student: "bg-blue-500/20 text-blue-400",
};


export function UserProfileModal({
  user,
  onClose,
}: {
  user: DirectoryUser;
  onClose: () => void;
}) {
  const roleColor = roleColors[user.role] || "bg-secondary text-muted-foreground border-border";
  const avatarColor = avatarColors[user.role] || "bg-secondary text-muted-foreground";
  const extraResponsibilities = displayResponsibilities(
    Array.isArray(user.responsibilities) ? user.responsibilities : []
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      <div
        className="relative z-10 w-full max-w-md rounded-2xl border border-border/60 bg-dashboard-card shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-24 bg-gradient-to-br from-chart-3/30 via-chart-4/20 to-transparent">
          <div className="absolute inset-0 academic-grid opacity-20" />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/30 text-white hover:bg-black/50 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative px-6 pb-6">
          {user.avatarImg ? (
            <img
              src={user.avatarImg}
              alt="avatar"
              className="-mt-10 mb-4 h-20 w-20 rounded-2xl border-4 border-dashboard-card object-cover shadow-xl bg-dashboard-card"
            />
          ) : (
            <div
              className={`-mt-10 mb-4 flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-dashboard-card text-3xl font-bold shadow-xl ${avatarColor}`}
            >
              {(user.full_name || "?").charAt(0).toUpperCase()}
            </div>
          )}

          <div className="mb-4">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <h2 className="text-xl font-bold">{user.full_name || user.email}</h2>
              {user.role && (
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleColor}`}>
                  {user.role}
                </span>
              )}
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  user.is_active !== false ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"
                }`}
              >
                {user.is_active !== false ? "● Active" : "○ Inactive"}
              </span>
            </div>
            {user.bio && (
              <p className="text-sm text-muted-foreground italic">&ldquo;{user.bio}&rdquo;</p>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-xl bg-secondary/40 px-4 py-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-chart-3/15">
                <MessageSquare className="h-4 w-4 text-chart-3" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Email</p>
                <p className="text-sm font-medium truncate">{user.email || "—"}</p>
              </div>
            </div>

            {user.phone && (
              <div className="flex items-center gap-3 rounded-xl bg-secondary/40 px-4 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning/15">
                  <Phone className="h-4 w-4 text-warning" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Phone</p>
                  <p className="text-sm font-medium">{user.phone}</p>
                </div>
              </div>
            )}

            {user.code_apogee && (
              <div className="flex items-center gap-3 rounded-xl bg-secondary/40 px-4 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15">
                  <GraduationCap className="h-4 w-4 text-blue-400" />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Code Apogée</p>
                  <p className="text-sm font-mono font-bold">{user.code_apogee}</p>
                </div>
              </div>
            )}

            {(user.filiere || user.department) && (
              <div className="grid grid-cols-2 gap-3">
                {user.filiere && (
                  <div className="rounded-xl bg-secondary/40 px-4 py-3">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Filière</p>
                    <p className="text-sm font-medium">{user.filiere}</p>
                  </div>
                )}
                {user.department && (
                  <div className="rounded-xl bg-secondary/40 px-4 py-3">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Département</p>
                    <p className="text-sm font-medium">{user.department}</p>
                  </div>
                )}
              </div>
            )}

            {(isTeacherRole(user.role) || extraResponsibilities.length > 0) && (
              <div className="rounded-xl bg-secondary/40 px-4 py-3">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Responsabilités</p>
                <div className="flex flex-wrap gap-2">
                  {isTeacherRole(user.role) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-3 py-1 text-xs font-semibold text-purple-400">
                      <Shield className="h-3 w-3" />
                      Encadrant PFE
                    </span>
                  )}
                  {extraResponsibilities.map((r) => (
                    <span
                      key={r}
                      className="inline-flex items-center gap-1 rounded-full bg-chart-3/15 px-3 py-1 text-xs font-semibold text-chart-3"
                    >
                      <Shield className="h-3 w-3" />
                      {RESPONSIBILITY_LABELS[r] || r.replace("_", " ")}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full rounded-xl border border-border bg-secondary/40 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
