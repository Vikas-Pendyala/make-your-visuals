"use client";
import { useCallback, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Work, World } from "@/lib/world";
import { getLenis } from "@/lib/lenis";
import { artwork } from "@/components/ui/VideoPlayer";
import Portal from "@/components/ui/Portal";
import { useHoldOverlay } from "@/lib/overlay";

/** One work: a 3D-tilting card with a light that follows the cursor, a parallax poster, a hover preview and a lifting title. */
function WorkCard({ w, i, onPick }: { w: Work; i: number; onPick: () => void }) {
  const card = useRef<HTMLButtonElement>(null);
  const img = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const hasPoster = !!w.poster;

  const move = (e: React.PointerEvent) => {
    const el = card.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.transform = `perspective(900px) rotateY(${(px - 0.5) * 16}deg) rotateX(${(0.5 - py) * 14}deg) translateZ(18px)`;
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    el.style.setProperty("--gx", `${(px - 0.5) * 100}%`);
    if (img.current) img.current.style.transform = `translate3d(${(0.5 - px) * 26}px, ${(0.5 - py) * 20}px, 0) scale(1.12)`;
  };
  const enter = () => void vid.current?.play().catch(() => {});
  const leave = () => {
    const el = card.current;
    if (el) el.style.transform = "";
    if (img.current) img.current.style.transform = "";
    vid.current?.pause();
  };

  return (
    <button
      ref={card}
      onClick={onPick}
      onPointerMove={move}
      onPointerEnter={enter}
      onPointerLeave={leave}
      aria-label={`Play ${w.title}`}
      data-cursor="Play"
      className="group relative block h-full w-full overflow-hidden rounded-[18px] text-left shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/10 transition-[transform,box-shadow] duration-200 ease-out hover:shadow-[0_30px_80px_-18px_rgba(77,225,255,0.45)] hover:ring-accent/70"
      style={{ background: artwork(w.hue), transformStyle: "preserve-3d" }}
    >
      <div ref={img} className="absolute inset-0 transition-transform duration-300 ease-out">
        {hasPoster && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={w.poster} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
        )}
        {w.preview && <video ref={vid} src={w.preview} muted loop playsInline preload="none" className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />}
      </div>
      {/* the card's own colour, alive even without a poster */}
      {!hasPoster && <div className="absolute inset-0 opacity-70 mix-blend-screen transition-transform duration-700 group-hover:scale-125" style={{ background: `radial-gradient(60% 50% at var(--mx,50%) var(--my,40%), hsl(${w.hue} 90% 60% / 0.55), transparent 70%)` }} />}
      {/* light that follows the cursor + a glare sweep */}
      <span className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: "radial-gradient(320px circle at var(--mx,50%) var(--my,50%), rgba(255,255,255,0.22), rgba(77,225,255,0.12) 38%, transparent 70%)" }} />
      <span className="pointer-events-none absolute inset-0 -translate-x-full skew-x-[-18deg] bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-[900ms] ease-out group-hover:translate-x-full" />
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />

      {/* index number: huge, outlined, drifts on hover */}
      <span className="outline-text pointer-events-none absolute -right-2 top-1 select-none text-[7.5rem] font-bold leading-none opacity-40 transition-all duration-500 group-hover:-translate-y-1 group-hover:opacity-80" style={{ transform: "translateZ(30px)" }}>
        {String(i + 1).padStart(2, "0")}
      </span>

      {/* play button: pops up and pulses */}
      <span className="absolute left-1/2 top-[44%] flex h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 scale-50 items-center justify-center rounded-full bg-accent pl-1 text-2xl text-[#04121a] opacity-0 shadow-[0_0_40px_rgba(77,225,255,0.7)] transition-all duration-300 ease-out group-hover:scale-100 group-hover:opacity-100" style={{ transform: "translate(-50%,-50%) translateZ(50px)" }}>
        <span className="absolute inset-0 animate-ping rounded-full bg-accent/40" />
        <span className="relative">▶</span>
      </span>

      {/* title block: slides up, reveals the description */}
      <span className="absolute inset-x-0 bottom-0 block p-5 transition-transform duration-500 ease-out group-hover:-translate-y-1" style={{ transform: "translateZ(40px)" }}>
        <span className="flex items-center gap-2">
          <span className="mono rounded-full border border-accent/50 bg-bg/50 px-2.5 py-0.5 text-accent">{w.year}</span>
          <span className="mono text-white/60">{w.kicker}</span>
        </span>
        <span className="display mt-2 block text-3xl leading-[0.95] transition-colors duration-300 group-hover:text-accent md:text-4xl">{w.title}</span>
        <span className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-500 ease-out group-hover:grid-rows-[1fr]">
          <span className="overflow-hidden">
            <span className="mt-2 block max-w-[34ch] text-sm leading-snug text-white/75">{w.description}</span>
            <span className="mono mt-3 inline-flex items-center gap-2 text-accent">
              Watch now <span aria-hidden className="transition-transform duration-300 group-hover:translate-x-1.5">→</span>
            </span>
          </span>
        </span>
        <span className="absolute bottom-0 left-0 h-[3px] w-0 bg-accent shadow-[0_0_14px_rgba(77,225,255,0.9)] transition-all duration-700 ease-out group-hover:w-full" />
      </span>
    </button>
  );
}

const heightFor = (r: Work["ratio"]) => (r === "9/16" ? "64vh" : r === "1/1" ? "50vh" : "44vh");

interface Props {
  world: World | null;
  items: Work[];
  onClose: () => void;
  onPick: (i: number) => void;
}

/** 3D carousel of one category's works. Panels rotate and recede with distance from the centre. */
export default function CategoryView({ world, items, onClose, onPick }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const open = !!world;
  useHoldOverlay(open);

  const update = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    el.querySelectorAll<HTMLElement>("[data-panel]").forEach((p) => {
      const d = (p.offsetLeft + p.offsetWidth / 2 - mid) / el.clientWidth;
      const a = Math.min(Math.abs(d), 1.2);
      p.style.transform = `rotateY(${-d * 36}deg) translateZ(${-a * 260}px) scale(${1 - a * 0.1})`;
      p.style.filter = a > 0.35 ? `brightness(${1 - Math.min(a, 1) * 0.45})` : "none";
      p.style.opacity = String(1 - a * 0.4);
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    getLenis()?.stop();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    const id = requestAnimationFrame(update);
    window.addEventListener("resize", update);
    return () => {
      getLenis()?.start();
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", update);
    };
  }, [open, onClose, update]);

  return (
    <Portal>
    <AnimatePresence>
      {world && (
        <motion.div
          data-lenis-prevent
          role="dialog"
          aria-modal="true"
          aria-label={world.title}
          className="fixed inset-0 z-[70] flex flex-col bg-bg/95 backdrop-blur-md"
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="flex items-start justify-between px-6 pb-4 pt-6 md:px-10">
            <div>
              <button onClick={onClose} className="mono text-mute hover:text-accent">← Back to World</button>
              <h2 className="glow mt-3 text-6xl leading-[0.9] md:text-8xl">{world.title}</h2>
              <p className="mono mt-2 text-mute">{items.length} {items.length === 1 ? "work" : "works"} · {world.blurb}</p>
            </div>
          </div>

          <div
            ref={scroller}
            onScroll={update}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) scroller.current!.scrollLeft += e.deltaY;
            }}
            className="flex flex-1 snap-x snap-mandatory items-center gap-[5vw] overflow-x-auto overflow-y-hidden px-[18vw] [scrollbar-width:none]"
            style={{ perspective: "1300px" }}
          >
            {items.length === 0 && <p className="mono mx-auto text-mute">Works coming soon</p>}
            {items.map((w, i) => (
              <div
                key={w.id}
                data-panel
                className="relative shrink-0 snap-center will-change-transform"
                style={{ height: heightFor(w.ratio), aspectRatio: w.ratio }}
              >
                <WorkCard w={w} i={i} onPick={() => onPick(i)} />
              </div>
            ))}
          </div>
          <p className="mono pb-6 text-center text-mute">Scroll or drag sideways · Esc to close</p>
        </motion.div>
      )}
    </AnimatePresence>
    </Portal>
  );
}
