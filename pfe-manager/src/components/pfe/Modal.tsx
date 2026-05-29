import { AlertTriangle, X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

/** Shared input / select / textarea class */
export const inputCls =
  "w-full rounded-lg border border-border/60 bg-surface px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary/50 transition";

/** Reusable labelled form field */
export function Field({
  label,
  id,
  children,
}: {
  label: string;
  id: string;
  children: ReactNode;
}) {
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Primary submit button */
export function SubmitBtn({ label = "Save Changes" }: { label?: string }) {
  return (
    <button
      type="submit"
      className="mt-2 w-full rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/80 active:scale-95"
    >
      {label}
    </button>
  );
}

/** Modal overlay dialog */
export function Modal({
  open,
  onClose,
  title,
  children,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) { document.addEventListener("keydown", handler); document.body.style.overflow = "hidden"; }
    return () => { document.removeEventListener("keydown", handler); document.body.style.overflow = ""; };
  }, [open, onClose]);

  if (!open) return null;

  const maxW = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-lg" }[size];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className={`relative z-10 w-full ${maxW} max-h-[90vh] overflow-y-auto rounded-2xl border border-border/60 bg-dashboard-card p-6 shadow-elegant animate-fade-in`}>
        <div className="mb-5 flex items-center justify-between">
          <h2 id="modal-title" className="font-body text-xl font-bold text-dashboard-foreground">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-muted-foreground transition hover:bg-surface hover:text-foreground" type="button" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Styled confirmation dialog — replaces window.confirm().
 * Shows a warning icon, item name, Cancel + action buttons.
 * confirmStyle: 'danger' (red, default) | 'primary' (green)
 */
export function ConfirmDialog({
  open,
  title = "Confirm Delete",
  message,
  confirmLabel = "Delete",
  confirmStyle = "danger",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  confirmStyle?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    if (open) { document.addEventListener("keydown", handler); document.body.style.overflow = "hidden"; }
    return () => { document.removeEventListener("keydown", handler); document.body.style.overflow = ""; };
  }, [open, onCancel]);

  if (!open) return null;

  const isDanger = confirmStyle === "danger";
  const btnCls = isDanger
    ? "flex-1 rounded-lg bg-destructive py-2.5 text-sm font-semibold text-white transition hover:bg-destructive/80 active:scale-95"
    : "flex-1 rounded-lg bg-success py-2.5 text-sm font-semibold text-white transition hover:bg-success/80 active:scale-95";
  const iconBgCls = isDanger ? "bg-destructive/15" : "bg-success/15";
  const iconCls = isDanger ? "text-destructive" : "text-success";
  const borderCls = isDanger ? "border-destructive/30" : "border-success/30";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="alertdialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onCancel} aria-hidden="true" />
      <div className={`relative z-10 w-full max-w-sm rounded-2xl border ${borderCls} bg-dashboard-card p-6 shadow-elegant animate-fade-in`}>
        {/* Icon + title */}
        <div className="mb-4 flex items-center gap-3">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${iconBgCls}`}>
            <AlertTriangle className={`h-6 w-6 ${iconCls}`} />
          </div>
          <h2 className="font-body text-lg font-bold text-dashboard-foreground">{title}</h2>
        </div>
        {/* Message */}
        <p className="mb-6 text-sm leading-relaxed text-muted-foreground">{message}</p>
        {/* Actions */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-lg border border-border/60 bg-surface py-2.5 text-sm font-semibold text-foreground transition hover:bg-secondary active:scale-95"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={btnCls}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
