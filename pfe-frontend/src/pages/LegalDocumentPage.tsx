import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import type { LegalSection } from "@/content/legalDocuments";
import { LEGAL_LAST_UPDATED } from "@/content/legalDocuments";

type Props = {
  title: string;
  subtitle: string;
  sections: LegalSection[];
  markdownPath?: string;
};

export default function LegalDocumentPage({ title, subtitle, sections, markdownPath }: Props) {
  return (
    <AuthShell
      footer={
        <p className="mt-6 text-center text-sm text-muted-foreground">
          <Link to="/" className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </p>
      }
    >
      <header className="mb-6">
        <p className="mb-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">Legal</p>
        <h1 className="font-display text-3xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
        <p className="mt-1 text-xs text-muted-foreground">Last updated: {LEGAL_LAST_UPDATED}</p>
        {markdownPath && (
          <p className="mt-2 text-xs text-muted-foreground">
            Full text file:{" "}
            <a href={markdownPath} className="text-foreground underline-offset-4 hover:underline" target="_blank" rel="noreferrer">
              {markdownPath}
            </a>
          </p>
        )}
      </header>

      <div className="max-h-[55vh] space-y-6 overflow-y-auto pr-1 text-sm leading-relaxed text-muted-foreground">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="mb-2 font-semibold text-foreground">{section.title}</h2>
            {section.paragraphs.map((p) => (
              <p key={p} className="mb-2 last:mb-0">
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>
    </AuthShell>
  );
}
