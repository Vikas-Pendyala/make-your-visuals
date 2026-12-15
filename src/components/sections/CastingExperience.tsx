"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Portal from "@/components/ui/Portal";
import { getLenis } from "@/lib/lenis";
import { site } from "@/lib/site";
import { useCapabilities } from "@/hooks/useCapabilities";
import { useHoldOverlay } from "@/lib/overlay";
import { fitOf, FIT_DX, FIT_DY } from "@/components/three/CastingReel";
import { LIVE_REEL } from "@/lib/castingMode";
import { LAYOUT, DESIGN_W, DESIGN_H, type FormEl } from "@/lib/castingLayout";

const CastingStage = dynamic(() => import("@/components/three/CastingStage"), { ssr: false });

interface Craft {
  id: string;
  name: string;
  tag: string;
  blurb: string;
}

// The five crafts and what each application form asks for (taken from the client's form designs).
const CRAFTS: Craft[] = [
  { id: "writing", name: "Writing", tag: "01 · Craft", blurb: "Where every story starts: a page, an idea, a voice." },
  { id: "cine", name: "Cinematography", tag: "02 · Craft", blurb: "Light, lenses and movement. Learn to see like a camera." },
  { id: "acting", name: "Acting", tag: "03 · Craft", blurb: "Step on to the stage. New faces and bold performances." },
  { id: "editing", name: "Editing", tag: "04 · Craft", blurb: "Cut, pace and colour. This is where the story is made." },
  { id: "vfx", name: "VFX & Animation", tag: "05 · Craft", blurb: "Creatures, worlds and effects, built from nothing." },
];

/** the film: the poster, then each craft's scene. A craft's application form opens only when its Apply button is pressed */
const SCENES: { craft: number | null }[] = [{ craft: null }, ...CRAFTS.map((_, i) => ({ craft: i }))];
const LAST = SCENES.length - 1;
/** the scene index each progress mark jumps to: the poster, then each craft's scene */
const MARKS = SCENES.map((_, i) => i);

/** clickable areas over the poster (% of the poster picture): each craft's label, the picture it points to, and the two buttons */
const HOT: { c: number; r: [number, number, number, number]; label?: boolean; go?: boolean }[] = [
  { c: 0, r: [60.62, 2.95, 10.95, 4.01], label: true },
  { c: 0, r: [31.42, 2.24, 30.52, 13.56] },
  { c: 1, r: [78.87, 13.8, 18.91, 4.72], label: true },
  { c: 1, r: [59.29, 11.08, 23.56, 18.87] },
  { c: 2, r: [77.54, 33.61, 9.62, 4.25], label: true },
  { c: 2, r: [39.38, 24.65, 35.83, 16.51] },
  { c: 3, r: [74.88, 58.61, 10.62, 4.48], label: true },
  { c: 3, r: [36.73, 57.67, 33.84, 15.33] },
  { c: 4, r: [79.86, 69.81, 16.92, 4.6], label: true },
  { c: 4, r: [46.02, 68.28, 30.19, 18.87] },
  { c: -1, r: [3.0, 61.8, 15.5, 6.4], go: true },
  { c: -1, r: [19.8, 63.2, 7.4, 3.2], go: true },
];

const INTRO = { name: "Every craft. One powerful story.", tag: "Casting call & emerging talent", blurb: "Scroll to roll the film." };
const HU_ = (16 * 941) / 1672;
const AMBER = "#f2a93b";
/** poster pixels -> screen size (the page sets --u to one poster pixel) */
const U = (n: number) => `calc(${n} * var(--u))`;
const SERIF = "Georgia, 'Times New Roman', serif";

const cl01 = (x: number) => Math.max(0, Math.min(1, x));

/** The casting card: one continuous film of scenes and live application forms. */
export default function CastingExperience({ open, onClose }: { open: boolean; onClose: () => void }) {
  const caps = useCapabilities();
  useHoldOverlay(open);
  const ctl = useRef({ cur: 0 });
  const tgt = useRef(0);
  const prog = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState({ w: 1440, h: 810 });
  useEffect(() => {
    const f = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  const formEls = useRef<(HTMLDivElement | null)[]>([]);
  const [step, setStep] = useState(0);
  const [formOf, setFormOf] = useState<number | null>(null);
  const [stageRest, setStageRest] = useState(false);
  // once a form has fully faded in over its scene, the scene behind it stops drawing (it is dimmed and unseen), so typing is never competing with it
  useEffect(() => {
    if (formOf === null) {
      setStageRest(false);
      return;
    }
    const id = window.setTimeout(() => setStageRest(true), 900);
    return () => window.clearTimeout(id);
  }, [formOf]);
  const formRef = useRef<number | null>(null);
  const fo = useRef<number[]>(CRAFTS.map(() => 0));
  const openForm = useCallback((c: number | null) => {
    formRef.current = c;
    setFormOf(c);
  }, []);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Record<string, string[]>>({});
  const [files, setFiles] = useState<Record<string, string>>({});
  const N = LAST;

  const go = useCallback(
    (i: number) => {
      tgt.current = Math.max(0, Math.min(N, i));
    },
    [N],
  );

  useEffect(() => {
    if (!open) return;
    ctl.current.cur = 0;
    tgt.current = 0;
    setStep(0);
    openForm(null);
    fo.current = CRAFTS.map(() => 0);
    getLenis()?.stop();
    let raf = 0;
    let last = performance.now();
    let vel = 0;
    let lastInput = 0;
    let settled = true;
    let dir = 1;
    // a critically damped spring: the film glides after your scroll and eases to a stop, with no overshoot
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      // a moment after you let go, the film glides on to the next scene in the direction you were going,
      // so even a small scroll moves forward (or back) instead of snapping home
      if (!settled && now - lastInput > 110) {
        tgt.current = dir > 0 ? Math.ceil(tgt.current - 0.02) : Math.floor(tgt.current + 0.02);
        settled = true;
      }
      const om = 2 / 0.7;
      const x = om * dt;
      const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const ch = ctl.current.cur - tgt.current;
      const tp = (vel + om * ch) * dt;
      vel = (vel - om * tp) * ex;
      const cur = tgt.current + (ch + tp) * ex;
      ctl.current.cur = cur;
      if (prog.current) prog.current.style.transform = `scaleX(${cl01(cur / N).toFixed(4)})`;
      // the live forms fade in as their scene arrives and out as it leaves
      let fa = 0;
      const kf = 1 - Math.exp(-dt * 7);
      CRAFTS.forEach((_, c) => {
        const el = formEls.current[c];
        if (!el) return;
        const to = formRef.current === c ? 1 : 0;
        let a = fo.current[c] + (to - fo.current[c]) * kf;
        if (Math.abs(to - a) < 0.002) a = to;
        fo.current[c] = a;
        fa = Math.max(fa, a);
        el.style.opacity = a.toFixed(3);
        el.style.visibility = a > 0.01 ? "visible" : "hidden";
        el.style.pointerEvents = a > 0.7 ? "auto" : "none";
        el.style.transform = `translate3d(0, ${((1 - a) * 46).toFixed(1)}px, 0) scale(${(0.955 + a * 0.045).toFixed(4)})`;
      });
      if (hero.current) {
        const ho = cl01(1 - cur * 2.4);
        hero.current.style.opacity = ho.toFixed(3);
        hero.current.style.visibility = ho > 0.01 ? "visible" : "hidden";
        hero.current.style.transform = `translate3d(${(-cur * 90).toFixed(1)}px, 0, 0)`;
      }
      if (dim.current) dim.current.style.opacity = (fa * 0.62).toFixed(3);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const push = (d: number) => {
      if (formRef.current !== null) return;
      if (d !== 0) dir = d > 0 ? 1 : -1;
      tgt.current = Math.max(0, Math.min(N, tgt.current + d));
      lastInput = performance.now();
      settled = false;
    };
    const jump = (d: number) => {
      if (formRef.current !== null) return;
      const c = tgt.current;
      tgt.current = Math.max(0, Math.min(N, d > 0 ? Math.floor(c + 0.01) + 1 : Math.ceil(c - 0.01) - 1));
      lastInput = performance.now();
      settled = true;
    };
    const wheel = (e: WheelEvent) => {
      // a form taller than the screen scrolls first; once it hits its end, the film rolls on
      const box = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-formscroll]");
      if (box && box.scrollHeight > box.clientHeight + 1) {
        if (e.deltaY > 0 && box.scrollTop + box.clientHeight < box.scrollHeight - 1) return;
        if (e.deltaY < 0 && box.scrollTop > 0) return;
      }
      e.preventDefault();
      push(Math.max(-160, Math.min(160, e.deltaY)) * 0.0011);
    };
    let ty = 0;
    const ts = (e: TouchEvent) => (ty = e.touches[0].clientY);
    const tm = (e: TouchEvent) => {
      const y = e.touches[0].clientY;
      if (!(e.target as HTMLElement | null)?.closest("[data-formscroll]")) push((ty - y) * 0.0035);
      ty = y;
    };
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest("input, textarea, select");
      if (e.key === "Escape") {
        if (typing) (e.target as HTMLElement).blur();
        else if (formRef.current !== null) openForm(null);
        else onClose();
      } else if (typing) return;
      else if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        jump(1);
      } else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        jump(-1);
      }
    };
    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("touchstart", ts, { passive: true });
    window.addEventListener("touchmove", tm, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf);
      getLenis()?.start();
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("touchstart", ts);
      window.removeEventListener("touchmove", tm);
      window.removeEventListener("keydown", key);
    };
  }, [open, onClose, N, openForm]);

  const scene = SCENES[Math.min(step, LAST)];
  const craft = scene.craft !== null ? CRAFTS[scene.craft] : null;
  const isForm = formOf !== null;

  const v = (id: string, k: string) => vals[`${id}.${k}`] ?? "";
  const setV = (id: string, k: string, x: string) => setVals((p) => ({ ...p, [`${id}.${k}`]: x }));
  const sl = (id: string, k: string) => sel[`${id}.${k}`] ?? [];
  const setSl = (id: string, k: string, x: string[]) => setSel((p) => ({ ...p, [`${id}.${k}`]: x }));

  // No backend yet: opens the visitor's mail app with everything filled in.
  const submit = (c: Craft) => (e: React.FormEvent) => {
    e.preventDefault();
    const els = LAYOUT[c.id].els;
    let body = `Craft: ${c.name}\n`;
    els.filter((x) => x.t === "in" || x.t === "ta").forEach((x) => v(c.id, x.k) && (body += `${x.label}: ${v(c.id, x.k)}\n`));
    (["skills", "interests", "checks"] as const).forEach((g) => {
      const on = sl(c.id, g);
      if (on.length) body += `${g === "checks" ? "Tools / cameras" : g[0].toUpperCase() + g.slice(1)}: ${on.join(", ")}\n`;
    });
    if (files[c.id]) body += `File chosen (please attach it to this email): ${files[c.id]}\n`;
    window.location.href = `mailto:${site.email}?subject=${encodeURIComponent("Casting call: " + c.name)}&body=${encodeURIComponent(body)}`;
  };

  // The client's own form designs, made live: the picture is the form, and real fields, chips, checkboxes and buttons sit
  // exactly over it (positions in castingLayout.ts). Plain functions, not components, so inputs keep focus while typing.
  const renderForm = (c: Craft, ci: number) => {
    const lay = LAYOUT[c.id];
    const parch = c.id === "writing";
    const ink = parch ? "#2b1b0a" : "#ffffff";
    const cq = (px: number) => `${((px / DESIGN_W) * 100).toFixed(3)}cqw`;
    const box = (r: FormEl["r"]) => ({ left: `${((r[0] / DESIGN_W) * 100).toFixed(3)}%`, top: `${((r[1] / DESIGN_H) * 100).toFixed(3)}%`, width: `${((r[2] / DESIGN_W) * 100).toFixed(3)}%`, height: `${((r[3] / DESIGN_H) * 100).toFixed(3)}%` });
    const glow = { boxShadow: "0 0 0 2px #f2a93b, inset 0 0 18px rgba(242,169,59,0.45), 0 0 18px rgba(242,169,59,0.55)", background: "rgba(242,169,59,0.2)" };
    const el = (e: FormEl) => {
      const key = `${e.t}-${e.g ?? ""}-${e.k}`;
      if (e.t === "chip") {
        const on = sl(c.id, e.g!).includes(e.k);
        return (
          <button key={key} type="button" aria-pressed={on} aria-label={e.label} onClick={() => setSl(c.id, e.g!, on ? sl(c.id, e.g!).filter((x) => x !== e.k) : [...sl(c.id, e.g!), e.k])} className="absolute rounded-full transition duration-200 hover:bg-white/10" style={{ ...box(e.r), ...(on ? glow : null) }} />
        );
      }
      if (e.t === "check") {
        const on = sl(c.id, e.g!).includes(e.k);
        const [dx, sz] = lay.cb;
        return (
          <button key={key} type="button" aria-pressed={on} aria-label={e.label} onClick={() => setSl(c.id, e.g!, on ? sl(c.id, e.g!).filter((x) => x !== e.k) : [...sl(c.id, e.g!), e.k])} className="absolute rounded-full transition duration-200 hover:bg-white/10" style={{ ...box(e.r), ...(on ? glow : null) }}>
            {on && (
              <span className="absolute flex items-center justify-center rounded-[3px] bg-[#f2a93b] font-bold text-black" style={{ left: cq(dx), top: "50%", width: cq(sz), height: cq(sz), marginTop: `calc(${cq(sz)} / -2)`, fontSize: cq(sz * 0.85), lineHeight: 1 }}>
                ✓
              </span>
            )}
          </button>
        );
      }
      if (e.t === "in" || e.t === "ta") {
        const h = e.r[3];
        const pad = e.k === "link" || e.k === "reel" ? 46 : e.k === "toolsearch" ? 57 : 16;
        const fill = pad > 20 ? `linear-gradient(90deg, transparent ${cq(pad - 5)}, ${e.bg} ${cq(pad - 5)})` : e.bg;
        const common = {
          value: v(c.id, e.k),
          "aria-label": e.label,
          onChange: (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV(c.id, e.k, ev.target.value),
          className: "absolute border-0 bg-transparent outline-none transition-shadow focus:shadow-[0_0_0_2px_#f2a93b] focus:[background:var(--fill)] data-[has=true]:[background:var(--fill)]",
          "data-has": v(c.id, e.k) !== "",
          style: { ...box(e.r), "--fill": fill, color: ink, caretColor: ink, fontSize: cq(e.t === "ta" ? 17 : Math.min(h * 0.44, 21)), paddingLeft: cq(pad), paddingRight: cq(12), borderRadius: cq(e.t === "ta" ? 8 : 10), fontFamily: parch ? SERIF : undefined } as React.CSSProperties,
        };
        return e.t === "ta" ? <textarea key={key} {...common} style={{ ...common.style, paddingTop: cq(10), resize: "none" }} /> : <input key={key} {...common} />;
      }
      if (e.t === "upload") {
        return (
          <label key={key} aria-label={`Upload ${e.label}`} data-cursor="Upload" className="absolute cursor-pointer rounded-lg transition duration-200 hover:bg-[#f2a93b]/10" style={box(e.r)}>
            <input type="file" className="hidden" onChange={(ev) => setFiles((p) => ({ ...p, [c.id]: ev.target.files?.[0]?.name ?? "" }))} />
            {files[c.id] && (
              <span className="absolute inset-x-[8%] bottom-[7%] truncate rounded-full px-3 py-1 text-center font-semibold" style={{ background: parch ? "#f2e2bb" : "rgba(8,6,20,0.92)", color: parch ? "#6b3d05" : "#f2a93b", fontSize: cq(15), boxShadow: "0 0 0 1px #f2a93b" }}>
                ✓ {files[c.id]}
              </span>
            )}
          </label>
        );
      }
      return <button key={key} type="submit" aria-label="Send application" data-cursor="Send" className="absolute rounded-full transition duration-200 hover:bg-white/15 hover:shadow-[0_0_30px_rgba(242,169,59,0.7)] active:scale-[0.98]" style={box(e.r)} />;
    };
    return (
      <div
        key={c.id}
        ref={(node) => {
          formEls.current[ci] = node;
        }}
        className="absolute inset-0 z-[15] flex items-center justify-center opacity-0"
        style={{ visibility: "hidden", pointerEvents: "none" }}
      >
        <div className="relative shrink-0" style={{ width: `min(100vw, calc(100vh * ${DESIGN_W} / ${DESIGN_H}))`, aspectRatio: `${DESIGN_W} / ${DESIGN_H}`, containerType: "inline-size" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/casting/fx-${c.id}.webp`} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none" />
          <form onSubmit={submit(c)} className="absolute inset-0">
            {lay.els.map(el)}
          </form>
        </div>
      </div>
    );
  };

  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <motion.div
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-label="Casting call and emerging talent"
            className="fixed inset-0 z-[70] overflow-hidden bg-bg"
            style={{ "--u": `${((HU_ * fitOf(vp.w / vp.h)) / 8.598 * vp.h / 1125).toFixed(5)}px` } as React.CSSProperties}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            {caps.ready && <CastingStage ctl={ctl} onStation={setStep} onPick={(c) => go(c + 1)} lite={caps.lowEnd || caps.mobile} paused={stageRest} />}

            <div ref={dim} className="pointer-events-none absolute inset-0 bg-[#05060c] opacity-0" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-bg/70 to-transparent" />
            <div className={`pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-bg via-bg/80 to-transparent transition-opacity duration-500 ${isForm ? "opacity-40" : ""}`} />

            <div className="absolute right-6 top-6 z-30 md:right-10">
              <button onClick={onClose} data-cursor="Close" className="mono rounded-full border border-white/25 bg-white/[0.06] px-5 py-2 text-white/80 transition hover:-translate-y-0.5 hover:border-[#f2a93b] hover:text-white">
                ← Back to World
              </button>
            </div>
            <div className={`absolute left-6 top-6 z-30 transition-opacity duration-300 md:left-10 ${isForm ? "opacity-100" : "pointer-events-none opacity-0"}`}>
              <button onClick={() => openForm(null)} data-cursor="Back" className="mono rounded-full border border-[#f2a93b]/70 bg-[#0b0814]/90 px-5 py-2 text-[#f2a93b] transition hover:-translate-y-0.5 hover:bg-[#1a1208]">
                ← Back to {formOf !== null ? CRAFTS[formOf].name : "film"}
              </button>
            </div>

            {/* the current craft */}
            <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center px-6 pb-20 text-center md:pb-24 ${isForm ? "invisible" : ""}`}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="max-w-2xl"
                >
                  {craft && !isForm && <p className="mono mb-2" style={{ color: AMBER }}>{craft.tag}</p>}
                  {craft && !isForm && <h2 className="text-5xl leading-[0.95] text-white [text-shadow:0_0_40px_rgba(242,169,59,0.45)] md:text-7xl">{craft.name}</h2>}
                  <p className={`mx-auto mt-3 text-white/70 ${craft ? "" : "mono text-[0.7rem] tracking-widest"}`}>{craft ? craft.blurb : INTRO.blurb}</p>
                  {craft && (
                    <button
                      onClick={() => openForm(step - 1)}
                      data-cursor="Apply"
                      className="pointer-events-auto mt-5 rounded-full px-7 py-3 text-sm font-bold text-[#1a0f02] shadow-[0_0_30px_rgba(242,169,59,0.45)] transition hover:-translate-y-0.5 hover:shadow-[0_0_44px_rgba(242,169,59,0.75)]"
                      style={{ background: "linear-gradient(#ffc766,#f2a93b)" }}
                    >
                      Apply for {craft.name} →
                    </button>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* the poster's headline, written live: a box the exact size of the 3D poster (u = one poster pixel on screen) */}
            {!LIVE_REEL && step === 0 && !isForm && (
              // a box exactly the size of the poster as the 3D stage frames it, so the hotspots sit on the picture at any window shape
              <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2" style={{ width: "calc(2000 * var(--u))", height: "calc(1125 * var(--u))" }}>
                {HOT.map((h, i) => (
                  <button
                    key={i}
                    onClick={() => go(h.go ? 1 : h.c + 1)}
                    aria-label={h.label ? `Open ${CRAFTS[h.c].name}` : h.go ? "Find your role" : undefined}
                    aria-hidden={h.label || h.go ? undefined : true}
                    tabIndex={h.label || h.go ? 0 : -1}
                    data-cursor={h.go ? "Enter" : CRAFTS[h.c].name}
                    className="pointer-events-auto absolute rounded-2xl border border-transparent transition duration-300 hover:border-[#f2a93b]/70 hover:bg-[#f2a93b]/[0.12] hover:shadow-[0_0_40px_rgba(242,169,59,0.35)] focus-visible:border-[#f2a93b]"
                    style={{ left: `${h.r[0]}%`, top: `${h.r[1]}%`, width: `${h.r[2]}%`, height: `${h.r[3]}%` }}
                  />
                ))}
              </div>
            )}

            {LIVE_REEL && <div className="pointer-events-none absolute left-1/2 top-1/2 z-10" style={{ width: "calc(2000 * var(--u))", height: "calc(1125 * var(--u))", transform: `translate(calc(-50% + ${(FIT_DX / 8.598 * vp.h).toFixed(1)}px), calc(-50% + ${(-FIT_DY / 8.598 * vp.h).toFixed(1)}px))` }}>
              <div ref={hero} className="absolute inset-0">
                <div className="absolute flex items-center" style={{ animation: "castIn 1s 0.35s both cubic-bezier(.22,1,.36,1)", left: U(57), top: U(184), gap: U(24), color: AMBER, fontSize: U(21), letterSpacing: "0.09em", fontFamily: "var(--font-body, system-ui), sans-serif" }}>
                  <span>CASTING CALL &amp; EMERGING TALENT</span>
                  <span style={{ width: U(60), height: 1, background: AMBER }} />
                </div>
                <h2 className="absolute m-0 font-normal text-[#f7ecd6]" style={{ animation: "castIn 1.1s 0.5s both cubic-bezier(.22,1,.36,1)", left: U(55), top: U(240), fontSize: U(98), lineHeight: 0.95, letterSpacing: "-0.02em", textTransform: "none", fontWeight: 400, fontFamily: "Georgia, 'Times New Roman', serif", width: U(640) }}>
                  Every craft. One powerful story.
                </h2>
                <p className="absolute m-0 text-white/90" style={{ animation: "castIn 1s 0.75s both cubic-bezier(.22,1,.36,1)", left: U(62), top: U(572), fontSize: U(36), lineHeight: 1.18, width: U(480) }}>A place for new voices and bold creators.</p>
                <button
                  onClick={() => go(1)}
                  data-cursor="Enter"
                  className="pointer-events-auto absolute flex items-center justify-center font-semibold text-[#1a0f02] shadow-[0_0_34px_rgba(242,169,59,0.35)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_52px_rgba(242,169,59,0.8)]"
                  style={{ animation: "castIn 1s 0.95s both cubic-bezier(.22,1,.36,1)", left: U(62), top: U(698), width: U(306), height: U(67), borderRadius: 999, fontSize: U(33), gap: U(12), background: "linear-gradient(#ffc766,#f2a93b)" }}
                >
                  Find your role <span>→</span>
                </button>
                <button onClick={() => go(1)} data-cursor="Enter" className="pointer-events-auto absolute text-white underline underline-offset-4 decoration-white/70 transition hover:text-[#ffc766]" style={{ left: U(403), top: U(716), fontSize: U(23) }}>
                  How it works
                </button>
                <p className="absolute m-0 italic text-white/75" style={{ left: U(63), top: U(832), fontSize: U(22) }}>Students and emerging talent welcome</p>
              </div>
            </div>}

            {/* the live application forms: each fades in on top of its scene as the film reaches it */}
            {CRAFTS.map(renderForm)}

            {/* progress: the film's own length, filling as you roll through it */}
            <div className="absolute inset-x-0 bottom-6 z-30 flex justify-center">
              <div className="relative h-[3px] w-[min(560px,72vw)] rounded-full bg-white/20">
                <div ref={prog} className="absolute inset-0 origin-left rounded-full shadow-[0_0_14px_rgba(242,169,59,0.8)]" style={{ background: AMBER, transform: "scaleX(0)" }} />
                {MARKS.map((m, i) => (
                  <button
                    key={m}
                    onClick={() => {
                      openForm(null);
                      go(m);
                    }}
                    aria-label={i === 0 ? INTRO.name : CRAFTS[i - 1].name}
                    data-cursor={i === 0 ? "Poster" : CRAFTS[i - 1].name}
                    className="absolute top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                    style={{ left: `${(m / LAST) * 100}%` }}
                  >
                    <span className={`block h-2.5 w-2.5 rounded-full border border-white/60 transition ${step >= m ? "bg-[#f2a93b]" : "bg-[#0b0814]"} ${(i === 0 ? step === 0 : craft && CRAFTS[i - 1].id === craft.id) ? "scale-150 border-[#f2a93b]" : ""}`} />
                  </button>
                ))}
              </div>
            </div>
            <p className="mono pointer-events-none absolute bottom-1.5 left-0 right-0 z-30 text-center text-[0.58rem] text-white/40">Scroll to roll the film · Apply opens the form · Esc to close</p>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}
