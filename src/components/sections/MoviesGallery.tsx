"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Portal from "@/components/ui/Portal";
import SceneBoundary from "@/components/ui/SceneBoundary";
import { getLenis } from "@/lib/lenis";
import { useCapabilities } from "@/hooks/useCapabilities";
import { useHoldOverlay } from "@/lib/overlay";
import { COUNT, ITEMS, type GApi } from "@/components/three/gallery/data";

const GalleryCanvas = dynamic(() => import("@/components/three/GalleryCanvas"), { ssr: false });

const GOLD = "#f2c26b";
const LAYOUTS = [
  { name: "Cinematic Flight", short: "1" },
  { name: "Orbit Gallery", short: "2" },
];
const serif = { fontFamily: "var(--f-serif), Georgia, serif" } as const;

/**
 * The Movies gallery: about 70 pictures shown in a 3D glass gallery. Two layouts can be tried (switch at the top), the chosen one is
 * kept later. Pick a picture to bring it to the middle, click the one in the middle to open it full, arrow keys / swipe / wheel to move.
 * Until the client's real pictures arrive every card is a generated placeholder (see three/gallery/data.ts).
 */
export default function MoviesGallery({ open, onClose }: { open: boolean; covered?: boolean; onClose: () => void; onOpenFilms?: (screen: number) => void }) {
  const caps = useCapabilities();
  useHoldOverlay(open);
  const api = useRef<GApi>({ pos: 0, huv: [0.5, 0.5], cur: 0, hover: -1, leaving: false, viewer: false, variant: 0 });
  const [cur, setCur] = useState(0);
  const [variant, setVariant] = useState<0 | 1>(0);
  const [viewer, setViewer] = useState(false);
  const [hover, setHover] = useState(-1);
  const [failed, setFailed] = useState(false);
  const leaveTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const f = () => setFailed(true);
    window.addEventListener("scene-lost", f);
    return () => window.removeEventListener("scene-lost", f);
  }, []);

  useEffect(() => {
    if (!open) return;
    const want = new URLSearchParams(window.location.search).get("layout") === "2" ? 1 : 0;
    api.current = { pos: 0, huv: [0.5, 0.5], cur: 0, hover: -1, leaving: false, viewer: false, variant: want };
    setCur(0);
    setViewer(false);
    setVariant(want);
    getLenis()?.stop();
    return () => getLenis()?.start();
  }, [open]);

  // the position is a continuous number: dragging and the wheel move it between pictures, and it settles on a whole one
  const setPos = useCallback((p: number) => {
    api.current.pos = p;
    const n = ((Math.round(p) % COUNT) + COUNT) % COUNT;
    if (n !== api.current.cur) {
      api.current.cur = n;
      setCur(n);
    }
  }, []);
  const go = useCallback((d: number) => setPos(Math.round(api.current.pos) + d), [setPos]);
  const jump = useCallback(
    (n: number) => {
      const base = Math.round(api.current.pos);
      let diff = n - (((base % COUNT) + COUNT) % COUNT);
      diff -= COUNT * Math.round(diff / COUNT); // the short way round
      setPos(base + diff);
    },
    [setPos],
  );
  const setView = useCallback((v: boolean) => {
    api.current.viewer = v;
    setViewer(v);
  }, []);
  const pick = useCallback(
    (i: number) => {
      if (api.current.viewer) return;
      if (i === api.current.cur) setView(true);
      else jump(i);
    },
    [jump, setView],
  );
  const chooseLayout = (v: 0 | 1) => {
    api.current.variant = v;
    setVariant(v);
  };
  const leave = useCallback(() => {
    if (leaveTimer.current !== undefined) return;
    api.current.leaving = true;
    leaveTimer.current = window.setTimeout(() => {
      leaveTimer.current = undefined;
      onClose();
    }, 650);
  }, [onClose]);
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      idleSince.current = performance.now();
      if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "Escape") {
        if (api.current.viewer) setView(false);
        else leave();
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") go(1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") go(-1);
      else if (e.key === "Enter") setView(!api.current.viewer);
      else if (e.key === "1") chooseLayout(0);
      else if (e.key === "2") chooseLayout(1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, go, leave, setView]);

  // wheel: scrubs smoothly along the gallery and settles on the nearest picture when you stop
  const snap = useRef<number | undefined>(undefined);
  const onWheel = (e: React.WheelEvent) => {
    if (api.current.viewer) return;
    bump();
    const dy = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    setPos(api.current.pos + Math.max(-140, Math.min(140, dy)) * 0.0034);
    window.clearTimeout(snap.current);
    snap.current = window.setTimeout(() => setPos(Math.round(api.current.pos)), 150);
  };
  useEffect(() => () => window.clearTimeout(snap.current), []);

  // drag: the gallery follows your hand, and a flick carries on with momentum before it settles
  const [grabbing, setGrabbing] = useState(false);
  const onDown = (e: React.PointerEvent) => {
    if (api.current.viewer || (e.target as HTMLElement).closest("button")) return;
    bump();
    const start = { x: e.clientX, pos: api.current.pos, moved: false };
    const hist: { x: number; t: number }[] = [{ x: e.clientX, t: performance.now() }];
    const per = () => (api.current.variant === 0 ? 230 : 150) * Math.max(0.6, window.innerWidth / 1672); // pixels of dragging per picture
    window.clearTimeout(snap.current);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x;
      if (!start.moved && Math.abs(dx) > 7) {
        start.moved = true;
        setGrabbing(true);
      }
      if (!start.moved) return;
      hist.push({ x: ev.clientX, t: performance.now() });
      if (hist.length > 8) hist.shift();
      setPos(start.pos - dx / per());
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      bump();
      if (!start.moved) return;
      setGrabbing(false);
      const first = hist[0];
      const last = hist[hist.length - 1];
      const v = last.t - first.t > 10 && performance.now() - last.t < 90 ? (last.x - first.x) / (last.t - first.t) : 0; // px per ms
      setPos(Math.round(api.current.pos - (v * 220) / per())); // carries on a little, then settles on a whole picture
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // slow continuous drift: the gallery keeps moving by itself, and stops while you touch it, hover a picture, view one, or the tab is hidden
  const [playing, setPlaying] = useState(true);
  const playRef = useRef(true);
  const idleSince = useRef(0);
  const reduced = useRef(false);
  const hoverRef = useRef(-1);
  hoverRef.current = hover;
  const bump = useCallback(() => {
    idleSince.current = performance.now();
  }, []);
  useEffect(() => {
    playRef.current = playing;
  }, [playing]);
  useEffect(() => {
    if (!open) return;
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced.current) {
      playRef.current = false;
      setPlaying(false);
    }
    idleSince.current = performance.now() + 2500; // a calm start before it begins to move
    let raf = 0;
    let last = performance.now();
    let drifting = false;
    const STEP = 0.5; // seconds: the gallery moves on to the next picture every half second
    let since = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const A = api.current;
      const can = playRef.current && !document.hidden && !A.viewer && !A.leaving && hoverRef.current < 0 && now - idleSince.current > 2200;
      if (can) {
        drifting = true;
        since += dt;
        if (since >= STEP) {
          since = 0;
          setPos(Math.round(A.pos) + 1);
        }
      } else if (drifting) {
        since = 0;
        drifting = false;
        setPos(Math.round(A.pos)); // settle on a whole picture
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, setPos]);

  const it = ITEMS[cur];
  const dots = Array.from({ length: 9 }, (_, k) => cur - 4 + k).filter((n) => n >= 0 && n < COUNT);

  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <motion.div
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-label="Movies"
            className={`fixed inset-0 z-[70] select-none overflow-hidden bg-bg ${grabbing ? "cursor-grabbing" : ""}`}
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            onWheel={onWheel}
            onPointerDown={onDown}
          >
            {caps.ready && !failed && (
              <SceneBoundary onError={() => setFailed(true)}>
                <GalleryCanvas api={api} variant={variant} onPick={pick} onHover={setHover} lite={caps.lowEnd || caps.mobile} paused={false} />
              </SceneBoundary>
            )}

            {/* simple version if the 3D view cannot run: a grid of the same pictures */}
            {failed && (
              <div className="absolute inset-0 overflow-y-auto px-6 pb-24 pt-24 md:px-12" data-lenis-prevent>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
                  {ITEMS.map((x) => (
                    <div key={x.i} className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/15" style={{ background: `linear-gradient(135deg, hsl(${x.hue},70%,55%), hsl(${(x.hue + 60) % 360},60%,14%))` }}>
                      <span className="absolute bottom-2 left-3 text-3xl italic text-white/90" style={serif}>{x.num}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* a soft shade under the controls so the text always reads */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[42%]" style={{ background: "linear-gradient(to top, rgba(2,4,8,.78), rgba(2,4,8,.35) 55%, transparent)" }} />

            {/* top bar */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 px-5 pt-5 md:px-10 md:pt-7">
              <div className="pointer-events-auto">
                <p className="mono text-[0.7rem] tracking-[0.34em] text-fg/85">BHARGAV MERUGU</p>
                <p className="mono mt-2 flex items-center gap-3 text-[0.62rem] tracking-[0.3em]" style={{ color: GOLD }}>
                  THE MOVIE COLLECTION <span className="h-px w-16" style={{ background: GOLD, opacity: 0.6 }} />
                </p>
              </div>
              <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-3">
                {/* for comparing the two designs: this goes away once one is chosen */}
                <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/40 p-1 backdrop-blur-md" role="group" aria-label="Preview layout">
                  {LAYOUTS.map((l, k) => (
                    <button
                      key={l.name}
                      onClick={() => chooseLayout(k as 0 | 1)}
                      aria-pressed={variant === k}
                      data-cursor="Layout"
                      className="mono rounded-full px-3.5 py-1.5 text-[0.62rem] tracking-[0.18em] transition duration-300"
                      style={variant === k ? { background: GOLD, color: "#1a1206" } : { color: "rgba(246,234,208,.75)" }}
                    >
                      {l.short} · {l.name}
                    </button>
                  ))}
                </div>
                <button
                  onClick={leave}
                  data-cursor="Back"
                  className="mono flex items-center gap-2 rounded-full border px-5 py-2.5 text-[0.72rem] tracking-[0.1em] text-fg transition duration-300 hover:bg-white/10"
                  style={{ borderColor: `${GOLD}99` }}
                >
                  Back to World <span aria-hidden>→</span>
                </button>
              </div>
            </div>

            {/* the picture being looked at: its name, and how to open it */}
            <AnimatePresence mode="wait">
              {!viewer && (
                <motion.div
                  key="hud"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-4 px-5 pb-6 md:pb-9"
                >
                  <div className="text-center">
                    <p className="mono text-[0.62rem] tracking-[0.34em]" style={{ color: GOLD }}>
                      {it.num} / {COUNT}
                    </p>
                    <p className="mt-2 text-[1.8rem] leading-none tracking-[0.01em] text-[#f6ead0] md:text-[2.4rem]" style={{ ...serif, textShadow: "0 2px 24px rgba(0,0,0,.6)" }}>
                      {hover >= 0 && hover !== cur ? ITEMS[hover].title : it.title}
                    </p>
                    <p className="mono mt-3 hidden text-[0.56rem] tracking-[0.28em] text-fg/40 md:block">DRAG OR ← → TO BROWSE · CLICK TO OPEN · SPACE TO PAUSE</p>
                  </div>
                  <div className="pointer-events-auto flex items-center gap-4 rounded-full border border-white/15 bg-black/35 px-3 py-2 backdrop-blur-xl">
                    <button onClick={() => go(-1)} aria-label="Previous" data-cursor="Prev" className="grid h-9 w-9 place-items-center rounded-full border border-white/20 text-lg text-fg transition hover:border-[#f2c26b] hover:text-[#f2c26b]">
                      ‹
                    </button>
                    <div className="flex items-center gap-2.5" aria-hidden>
                      {dots.map((n) => (
                        <button key={n} tabIndex={-1} onClick={() => jump(n)} className="grid h-4 w-4 place-items-center">
                          <span className="block rounded-full transition-all duration-300" style={n === cur ? { width: 14, height: 14, boxShadow: `0 0 0 1.5px ${GOLD}, 0 0 14px ${GOLD}`, background: "transparent" } : { width: 4, height: 4, background: Math.abs(n - cur) < 3 ? GOLD : "rgba(255,255,255,.4)" }} />
                        </button>
                      ))}
                    </div>
                    <button onClick={() => go(1)} aria-label="Next" data-cursor="Next" className="grid h-9 w-9 place-items-center rounded-full border border-white/20 text-lg text-fg transition hover:border-[#f2c26b] hover:text-[#f2c26b]">
                      ›
                    </button>
                    <button
                      onClick={() => {
                        bump();
                        setPlaying((p) => !p);
                      }}
                      aria-label={playing ? "Pause" : "Play"}
                      aria-pressed={playing}
                      data-cursor={playing ? "Pause" : "Play"}
                      className="mono grid h-9 min-w-9 place-items-center rounded-full border border-white/20 px-3 text-[0.6rem] tracking-[0.16em] text-fg transition hover:border-[#f2c26b] hover:text-[#f2c26b]"
                    >
                      {playing ? "❚❚" : "▶"}
                    </button>
                  </div>
                  <div className="h-px w-48 overflow-hidden bg-white/15 md:w-72" aria-hidden>
                    <div className="h-full" style={{ width: `${((cur + 1) / COUNT) * 100}%`, background: GOLD, transition: "width .5s" }} />
                  </div>
                  <button
                    className="pointer-events-auto mono group rounded-full border px-7 py-2.5 text-[0.66rem] tracking-[0.3em] backdrop-blur-md transition duration-500 hover:bg-[#f2c26b] hover:text-[#1a1206] hover:shadow-[0_0_34px_rgba(242,194,107,.4)]"
                    style={{ borderColor: `${GOLD}b3`, color: GOLD, background: "rgba(10,8,4,.35)" }}
                    onClick={() => setView(true)}
                    data-cursor="Open"
                  >
                    VIEW FILM <span className="ml-1 inline-block transition-transform duration-500 group-hover:translate-x-1">→</span>
                  </button>
                </motion.div>
              )}

              {viewer && (
                <motion.div
                  key="viewer"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 px-5 pb-7 text-center md:pb-10"
                >
                  <p className="mono text-[0.62rem] tracking-[0.34em]" style={{ color: GOLD }}>
                    SELECTED FILMS · {it.num} / {COUNT}
                  </p>
                  <p className="text-[2rem] leading-none text-[#f6ead0] md:text-[2.6rem]" style={serif}>
                    {it.title}
                  </p>
                  <p className="max-w-md text-[0.9rem] text-fg/70">Placeholder picture. The real still, title and credits of this film go here.</p>
                  <div className="pointer-events-auto mt-1 flex items-center gap-3">
                    <button onClick={() => go(-1)} aria-label="Previous" className="grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/30 text-lg text-fg backdrop-blur-md transition hover:border-[#f2c26b] hover:text-[#f2c26b]">
                      ‹
                    </button>
                    <button onClick={() => setView(false)} data-cursor="Close" className="mono rounded-full border px-6 py-2.5 text-[0.7rem] tracking-[0.2em] text-fg backdrop-blur-md transition hover:bg-white/10" style={{ borderColor: `${GOLD}99` }}>
                      ✕ CLOSE
                    </button>
                    <button onClick={() => go(1)} aria-label="Next" className="grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/30 text-lg text-fg backdrop-blur-md transition hover:border-[#f2c26b] hover:text-[#f2c26b]">
                      ›
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}
