import type { LucideIcon } from "lucide-react";
import { DashboardLayout, type DashboardPageKey, PageTitle } from "./DashboardLayout";

type ManagementCard = {
  title: string;
  subtitle: string;
  body: string;
  footer: string;
  icon: LucideIcon;
};

export function ManagementPage({
  activePage,
  title,
  subtitle,
  actionLabel,
  cards,
}: {
  activePage: DashboardPageKey;
  title: string;
  subtitle: string;
  actionLabel: string;
  cards: ManagementCard[];
}) {
  return (
    <DashboardLayout activePage={activePage}>
      <PageTitle title={title} subtitle={subtitle} actionLabel={actionLabel} />
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label={title}>
        {cards.map((card) => (
          <article key={card.title} className="rounded-xl border border-border/70 bg-dashboard-card p-5 text-foreground shadow-sm transition hover:-translate-y-0.5 hover:shadow-elegant">
            <div className="mb-4 flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface text-foreground">
                <card.icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold">{card.title}</h2>
                <p className="text-sm text-muted-foreground">{card.subtitle}</p>
              </div>
            </div>
            <p className="mb-4 text-sm leading-6 text-muted-foreground">{card.body}</p>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">{card.footer}</p>
          </article>
        ))}
      </section>
    </DashboardLayout>
  );
}
