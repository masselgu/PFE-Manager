import { useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 550);
    const doneTimer = setTimeout(() => onDone(), 900);
    return () => { clearTimeout(fadeTimer); clearTimeout(doneTimer); };
  }, [onDone]);

  return (
    <>
      <style>{`
        @keyframes pfe-spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
      <div style={{
        position: "fixed", inset: 0, zIndex: 9999,
        background: "#0a0a0f",
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", gap: "24px",
        opacity: fading ? 0 : 1,
        transition: "opacity 0.35s ease",
        pointerEvents: fading ? "none" : "all",
      }}>

        {/* Logo — matches the sidebar exactly, scaled up */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          {/* Icon box */}
          <div style={{
            width: "56px", height: "56px", borderRadius: "16px",
            background: "rgba(255,255,255,0.08)",
            display: "flex", alignItems: "center", justifyContent: "center",
            flexShrink: 0,
          }}>
            <GraduationCap size={28} color="#ffffff" />
          </div>

          {/* Text */}
          <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
            <span style={{
              fontFamily: "'Inter','SF Pro Display',system-ui,sans-serif",
              fontSize: "1.35rem", fontWeight: 700,
              color: "#ffffff", letterSpacing: "-0.02em", lineHeight: 1,
            }}>PFE Manager</span>
            <span style={{
              fontFamily: "'Inter',system-ui,sans-serif",
              fontSize: "0.82rem", fontWeight: 400,
              color: "rgba(255,255,255,0.45)",
            }}>Academic System</span>
          </div>
        </div>

        {/* Spinner + Loading text */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <svg width="16" height="16" viewBox="0 0 16 16"
            style={{ animation: "pfe-spin 0.85s linear infinite", flexShrink: 0 }}>
            <circle cx="8" cy="8" r="6" fill="none"
              stroke="rgba(255,255,255,0.15)" strokeWidth="2" />
            <circle cx="8" cy="8" r="6" fill="none"
              stroke="#ffffff" strokeWidth="2"
              strokeLinecap="round" strokeDasharray="18 22" />
          </svg>
          <span style={{
            fontFamily: "'Inter',system-ui,sans-serif",
            fontSize: "0.8rem", fontWeight: 400,
            color: "rgba(255,255,255,0.45)",
            letterSpacing: "0.03em",
          }}>Loading...</span>
        </div>
      </div>
    </>
  );
}
