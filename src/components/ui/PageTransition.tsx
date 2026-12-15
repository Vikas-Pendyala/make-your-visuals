"use client";
import { useEffect, useRef } from "react";
import { animate } from "framer-motion";
import { setTransition, type Origin, type TransitionOpts } from "@/lib/transition";
import { sound } from "@/lib/sound";

/** The film-iris page transition (see lib/transition.ts). Lives above everything, invisible until it runs. */
export default function PageTransition() {
  const cover = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const reel = useRef<HTMLImageElement>(null);
  const cap = useRef<HTMLParagraphElement>(null);
  const busy = useRef(false);
  const panels = useRef<HTMLDivElement>(null);
  const scap = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const wait = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));
    // hold the cover shut for at least `min` ms, and longer (up to 3.5 s) while the new place is still getting ready
    const hold = (min: number, opts?: TransitionOpts) => Promise.all([wait(min), opts?.ready ? Promise.race([opts.ready(), wait(opts.maxWait ?? 3500)]) : Promise.resolve()]);
    const iris = async (o: Origin, mid: () => void, opts?: TransitionOpts) => {
      const c = cover.current;
      const r = ring.current;
      const rl = reel.current;
      const cp = cap.current;
      if (!c || !r || !rl || !cp || busy.current) {
        mid();
        opts?.reveal?.();
        return;
      }
      busy.current = true;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const reach = (x: number, y: number) => Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 60;
      const ease = [0.7, 0, 0.2, 1] as const;

      c.style.display = "block";
      c.style.maskImage = "none";
      c.style.webkitMaskImage = "none";
      c.style.clipPath = `circle(0px at ${o.x}px ${o.y}px)`;
      r.style.display = "block";
      rl.style.opacity = "0";
      cp.textContent = o.label ?? "";
      cp.style.opacity = "0";
      sound.whoosh();

      // 1. the dark circle blooms out from the click
      const R1 = reach(o.x, o.y);
      await animate(0, 1, {
        duration: 0.62,
        ease,
        onUpdate: (v) => {
          const rad = v * R1;
          c.style.clipPath = `circle(${rad}px at ${o.x}px ${o.y}px)`;
          r.style.left = `${o.x}px`;
          r.style.top = `${o.y}px`;
          r.style.width = r.style.height = `${rad * 2}px`;
          r.style.marginLeft = r.style.marginTop = `${-rad}px`;
          r.style.opacity = String(1 - v * 0.65);
        },
      });
      c.style.clipPath = "none";
      r.style.display = "none";

      // 2. while it is covered: the content changes, the reel spins
      mid();
      rl.style.opacity = "1";
      cp.style.opacity = "1";
      animate(0, 360, { duration: 0.7, ease: "easeInOut", onUpdate: (v) => (rl.style.transform = `translate(-50%, -50%) rotate(${v}deg) scale(${0.8 + (v / 360) * 0.2})`) });
      await hold(420, opts);
      sound.chime();
      opts?.reveal?.();

      // 3. a round hole opens from the centre onto the new place
      rl.style.opacity = "0";
      cp.style.opacity = "0";
      const cx = W / 2;
      const cy = H / 2;
      const R2 = reach(cx, cy);
      r.style.display = "block";
      r.style.left = `${cx}px`;
      r.style.top = `${cy}px`;
      await animate(0, 1, {
        duration: 0.78,
        ease,
        onUpdate: (v) => {
          const rad = v * R2;
          const m = `radial-gradient(circle at ${cx}px ${cy}px, transparent ${rad}px, #000 ${rad + 1.5}px)`;
          c.style.maskImage = m;
          c.style.webkitMaskImage = m;
          r.style.width = r.style.height = `${rad * 2}px`;
          r.style.marginLeft = r.style.marginTop = `${-rad}px`;
          r.style.opacity = String(Math.max(0, 1 - v * 1.1));
        },
      });
      c.style.display = "none";
      r.style.display = "none";
      busy.current = false;
    };
    const COLS = 6;
    // the shutter: vertical panels rise in a stagger, the content changes behind them, then they lift away
    const shutter = async (o: Origin, mid: () => void, opts?: TransitionOpts) => {
      const host = panels.current;
      const cp = scap.current;
      if (!host || !cp || busy.current) {
        mid();
        opts?.reveal?.();
        return;
      }
      busy.current = true;
      const els = Array.from(host.children).filter((n) => n.tagName === "DIV") as HTMLElement[];
      host.style.display = "flex";
      cp.textContent = o.label ?? "";
      cp.style.opacity = "0";
      els.forEach((e) => {
        e.style.transformOrigin = "50% 100%";
        e.style.transform = "scaleY(0)";
      });
      sound.whoosh();
      const ease = [0.76, 0, 0.24, 1] as const;
      await Promise.all(els.map((e, i) => animate(e, { transform: ["scaleY(0)", "scaleY(1)"] }, { duration: 0.5, delay: i * 0.05, ease })));
      mid();
      cp.style.opacity = "1";
      await hold(380, opts);
      cp.style.opacity = "0";
      sound.chime();
      opts?.reveal?.();
      els.forEach((e) => (e.style.transformOrigin = "50% 0%"));
      await Promise.all(els.map((e, i) => animate(e, { transform: ["scaleY(1)", "scaleY(0)"] }, { duration: 0.55, delay: (COLS - 1 - i) * 0.05, ease })));
      host.style.display = "none";
      busy.current = false;
    };
    const run = (o: Origin, mid: () => void, opts?: TransitionOpts) => (o.style === "iris" ? iris(o, mid, opts) : shutter(o, mid, opts));
    setTransition(run);
    return () => setTransition(null);
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[95]">
      <div ref={cover} className="absolute inset-0 hidden bg-[radial-gradient(ellipse_at_50%_55%,#0c2a3a_0%,#05080d_70%)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={reel} src="/brand/reel-icon.png" alt="" className="absolute left-1/2 top-1/2 h-24 w-24 opacity-0" style={{ transform: "translate(-50%, -50%)" }} />
        <p ref={cap} className="mono absolute left-1/2 top-[calc(50%+72px)] -translate-x-1/2 text-accent opacity-0 transition-opacity duration-200" />
      </div>
      <div ref={panels} className="absolute inset-0 hidden">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-full flex-1"
            style={{ background: i === 3 ? "linear-gradient(#0e5a74,#05080d)" : i % 2 ? "linear-gradient(#0a3345,#05080d)" : "#05080d", boxShadow: i === 3 ? "inset 0 0 60px rgba(77,225,255,0.35)" : undefined }}
          />
        ))}
        <p ref={scap} className="display absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[11vw] leading-none text-white opacity-0 transition-opacity duration-200" />
      </div>
      <div
        ref={ring}
        className="absolute hidden rounded-full border-2 border-cyan-200/90"
        style={{ boxShadow: "0 0 40px 6px rgba(77,225,255,0.55), inset 0 0 40px 4px rgba(77,225,255,0.35)" }}
      />
    </div>
  );
}
