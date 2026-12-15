"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { introGate } from "@/lib/intro";
import { warpTo } from "@/lib/transition";

const STOPS = [
  { id: "welcome", label: "Control room" },
  { id: "worlds", label: "Worlds" },
  { id: "series", label: "Series" },
  { id: "cast", label: "Cast" },
  { id: "about", label: "About" },
  { id: "casting", label: "Careers" },
  { id: "play", label: "Play" },
  { id: "contact", label: "Contact" },
];

/** A thin scroll-progress line across the top, and a rail of dots at the right edge to see where you are and jump anywhere. */
export default function SectionRail() {
  const revealed = useSyncExternalStore(introGate.subscribe, introGate.getRevealed, () => false);
  const bar = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);

  useEffect(() => {
    if (!revealed) return;
    let raf = 0;
    let n = 0;
    const tick = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? Math.min(window.scrollY / max, 1) : 0})`;
      if (n++ % 8 === 0) {
        let c = 0;
        STOPS.forEach((s, i) => {
          const el = document.getElementById(s.id);
          if (el && el.getBoundingClientRect().top < window.innerHeight * 0.5) c = i;
        });
        setCur((p) => (p === c ? p : c));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [revealed]);

  if (!revealed) return null;
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px]">
        <div ref={bar} className="h-full origin-left bg-gradient-to-r from-cyan-300 via-accent to-amber-300 shadow-[0_0_12px_rgba(77,225,255,0.8)]" style={{ transform: "scaleX(0)" }} />
      </div>
      <nav aria-label="Sections" className="fixed right-3 top-1/2 z-[46] hidden -translate-y-1/2 flex-col items-end gap-3 md:flex">
        {STOPS.map((s, i) => (
          <button
            key={s.id}
            onClick={(e) => warpTo(`#${s.id}`, { x: e.clientX, y: e.clientY, label: s.label })}
            aria-label={`Go to ${s.label}`}
            aria-current={i === cur}
            className="group flex items-center gap-3"
          >
            <span className="mono translate-x-2 text-[0.6rem] text-fg/0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-fg">{s.label}</span>
            <span
              className="block rounded-full transition-all duration-300"
              style={{
                width: i === cur ? 10 : 6,
                height: i === cur ? 10 : 6,
                background: i === cur ? "#4de1ff" : "rgba(232,241,245,0.35)",
                boxShadow: i === cur ? "0 0 14px 3px rgba(77,225,255,0.7)" : "none",
              }}
            />
          </button>
        ))}
      </nav>
    </>
  );
}
