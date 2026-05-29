import { validatePasswordPolicy } from "@/lib/passwordPolicy";

type Props = {
  password: string;
  name?: string;
  email?: string;
};

export function PasswordPolicyHints({ password, name, email }: Props) {
  if (!password) return null;

  const { checks } = validatePasswordPolicy(password, { name, email });

  return (
    <ul className="space-y-1 rounded-lg border border-border/60 bg-secondary/30 p-3">
      {checks.map((check) => (
        <li
          key={check.id}
          className={`text-xs ${check.pass ? "text-success" : "text-muted-foreground"}`}
        >
          {check.pass ? "✓" : "○"} {check.label}
        </li>
      ))}
    </ul>
  );
}
