import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";

export function AuthPageFrame({ children }: { children: ReactNode }) {
  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 auth-grid opacity-70" />
      <div className="pointer-events-none absolute -left-32 top-1/4 h-80 w-80 rounded-full auth-blob blur-[100px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-80 w-80 rounded-full auth-blob blur-[100px]" />
      <div className="absolute right-4 top-4 z-20 sm:right-8 sm:top-8">
        <ThemeToggle />
      </div>
      <div className="relative z-10 flex min-h-screen items-center justify-center p-6 sm:p-12">
        {children}
      </div>
    </main>
  );
}
