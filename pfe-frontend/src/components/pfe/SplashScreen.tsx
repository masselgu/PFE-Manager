import { useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 550);
    const doneTimer = setTimeout(() => onDone(), 900);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-6 bg-background transition-opacity duration-300 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="flex items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-secondary">
          <GraduationCap className="h-7 w-7 text-foreground" />
        </div>
        <div>
          <p className="text-xl font-bold tracking-tight text-foreground">PFE Manager</p>
          <p className="text-sm text-muted-foreground">Academic System</p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-muted border-t-foreground" />
        Loading…
      </div>
    </div>
  );
}
