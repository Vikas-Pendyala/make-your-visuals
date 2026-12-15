"use client";
import { useEffect, useRef } from "react";

/**
 * A soft light that trails the cursor and swells over anything clickable. The native cursor stays (it is never hidden), so
 * nothing about pointing gets worse; this only adds atmosphere. Off on touch screens and for reduced motion.
 */
export default function CursorGlow() {
  const glow = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const m = { x: -200, y: -200, gx: -200, gy: -200, rx: -200, ry: -200, s: 1, ts: 1, on: false, lab: 0, ls: 0 };
    const move = (e: PointerEvent) => {
      m.x = e.clientX;
      m.y = e.clientY;
      m.on = true;
      const t = e.target as HTMLElement | null;
      const lab = t?.closest<HTMLElement>("[data-cursor]")?.dataset.cursor ?? "";
      m.ts = lab ? 2.6 : t?.closest("a, button, [role=button], input, textarea, select") ? 2.1 : 1;
      if (text.current && text.current.textContent !== lab) text.current.textContent = lab;
      m.lab = lab ? 1 : 0;
    };
    const leave = () => (m.on = false);
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    let raf = 0;
    const tick = () => {
      m.gx += (m.x - m.gx) * 0.12;
      m.gy += (m.y - m.gy) * 0.12;
      m.rx += (m.x - m.rx) * 0.3;
      m.ry += (m.y - m.ry) * 0.3;
      m.s += (m.ts - m.s) * 0.18;
      if (glow.current) {
        glow.current.style.transform = `translate3d(${m.gx - 160}px, ${m.gy - 160}px, 0) scale(${m.s * 0.9 + 0.1})`;
        glow.current.style.opacity = m.on ? "1" : "0";
      }
      m.ls += (m.lab - m.ls) * 0.2;
      if (pill.current) {
        pill.current.style.transform = `translate3d(${m.rx + 22}px, ${m.ry + 14}px, 0) scale(${0.6 + m.ls * 0.4})`;
        pill.current.style.opacity = m.on ? String(m.ls) : "0";
      }
      if (ring.current) {
        ring.current.style.transform = `translate3d(${m.rx - 16}px, ${m.ry - 16}px, 0) scale(${m.s})`;
        ring.current.style.opacity = m.on ? String(m.s > 1.3 ? 0.9 : 0.5) : "0";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[94] hidden md:block">
      <div ref={glow} className="absolute left-0 top-0 h-80 w-80 rounded-full opacity-0 mix-blend-screen transition-opacity duration-300" style={{ background: "radial-gradient(circle, rgba(77,225,255,0.16) 0%, rgba(77,225,255,0.05) 35%, transparent 65%)" }} />
      <div ref={ring} className="absolute left-0 top-0 h-8 w-8 rounded-full border border-cyan-200/80 opacity-0 transition-opacity duration-200" />
      <div ref={pill} className="absolute left-0 top-0 origin-left rounded-full bg-accent px-3 py-1 opacity-0 shadow-[0_0_24px_rgba(77,225,255,0.6)]">
        <span ref={text} className="mono block text-[0.62rem] font-bold tracking-widest text-[#04121a]" />
      </div>
    </div>
  );
}
