"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Portal from "@/components/ui/Portal";
import PlayerModal from "@/components/ui/PlayerModal";
import { getLenis } from "@/lib/lenis";
import { useCapabilities } from "@/hooks/useCapabilities";
import { useHoldOverlay } from "@/lib/overlay";
import type { Playable } from "@/lib/world";
import { CODE_SCENE } from "@/lib/moviesMode";
import MoviesUI from "@/components/sections/MoviesUI";
import SceneBoundary from "@/components/ui/SceneBoundary";
import type { MoviesApi } from "@/components/three/movies/state";

const MoviesStage = dynamic(() => import("@/components/three/MoviesStage"), { ssr: false });
const MoviesCanvas = dynamic(() => import("@/components/three/MoviesCanvas"), { ssr: false });

const IW = 1672;
const IH = 941;
const HU = (16 * IH) / IW;
const fitOf = (aspect: number) => Math.min(8.598 / HU, (8.598 * aspect) / 16) * 1.01;

/** the three screens, by their labels in the picture */
const SCREEN_NAMES = ["Selected films", "Visual worlds", "Behind the scenes"];

/** the picture's own buttons, as clickable areas (picture pixels) */
const BUTTONS: { id: "explore" | "reel" | "back"; r: [number, number, number, number]; label: string }[] = [
  { id: "explore", r: [64, 424, 275, 472], label: "Explore films" },
  { id: "reel", r: [291, 424, 491, 468], label: "Watch showreel" },
  { id: "back", r: [1326, 26, 1537, 66], label: "Back to World" },
];

const SHOWREEL: Playable[] = [{ id: "showreel", title: "Showreel", kicker: "Bhargav Merugu", description: "Light becomes a world.", hue: 28, ratio: "16/9" }];

/**
 * The movies scene: the projector throws three glass screens into the room. Hover a screen to light it, click it to dive in.
 * `covered` is true while the list of films is open on top, so the scene can wait and then come back when it closes.
 */
export default function MoviesExperience({ open, covered, onClose, onOpenFilms }: { open: boolean; covered: boolean; onClose: () => void; onOpenFilms: (screen: number) => void }) {
  const caps = useCapabilities();
  useHoldOverlay(open);
  const api = useRef<MoviesApi>({ zoom: { i: -1, p: 0 }, hover: -1, leaving: false, front: 0 });
  const [hover, setHover] = useState(-1);
  const [front, setFront] = useState(0);
  const [failed, setFailed] = useState(false);
  const code = CODE_SCENE && !failed;
  useEffect(() => {
    const f = () => setFailed(true);
    window.addEventListener("scene-lost", f);
    return () => window.removeEventListener("scene-lost", f);
  }, []);
  const frontRef = useRef(0);
  const setFrontTo = useCallback((i: number) => {
    frontRef.current = i;
    api.current.front = i;
    setFront(i);
  }, []);
  const [reel, setReel] = useState<number | null>(null);
  const [vp, setVp] = useState({ w: 1440, h: 810 });
  const [rest, setRest] = useState(false);
  const restRef = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const f = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  useEffect(() => {
    if (!open) return;
    api.current.zoom = { i: -1, p: 0 };
    api.current.leaving = false;
    api.current.front = 0;
    frontRef.current = 0;
    setFront(0);
    getLenis()?.stop();
    return () => getLenis()?.start();
  }, [open]);

  // the dive eases in when a screen is picked, and back out when the list is closed again
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const z = api.current.zoom;
      const to = covered || timer.current !== undefined ? 1 : 0;
      z.p += (to - z.p) * (1 - Math.exp(-dt * (to ? 3.3 : 4.2)));
      // once the list has fully covered the scene there is nothing to see: the scene stops drawing, and starts again the moment it is needed
      const resting = covered && z.p >= 0.995;
      if (restRef.current !== resting) {
        restRef.current = resting;
        setRest(resting);
      }
      if (Math.abs(to - z.p) < 0.002) z.p = to;
      if (z.p === 0 && z.i >= 0 && !covered && timer.current === undefined) z.i = -1;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [open, covered]);

  const pick = useCallback(
    (i: number) => {
      if (timer.current !== undefined || covered) return;
      // a screen behind the front one first comes forward; the one in front is dived into
      if (code && i !== frontRef.current) {
        setFrontTo(i);
        return;
      }
      api.current.zoom.i = i;
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        onOpenFilms(i);
      }, 950);
    },
    [covered, onOpenFilms, setFrontTo, code],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // leaving plays the opening backwards: the screens fly back into the projector, then the scene closes
  const leaveTimer = useRef<number | undefined>(undefined);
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
    if (!open || covered) return;
    const key = (e: KeyboardEvent) => {
      if (reel !== null) return;
      if (e.key === "Escape") leave();
      else if (CODE_SCENE && e.key === "ArrowRight") setFrontTo((frontRef.current + 1) % 3);
      else if (CODE_SCENE && e.key === "ArrowLeft") setFrontTo((frontRef.current + 2) % 3);
      else if (CODE_SCENE && e.key === "Enter") pick(frontRef.current);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, covered, reel, leave, setFrontTo, pick]);

  const fit = fitOf(vp.w / vp.h);
  const boxH = ((HU * fit) / 8.598) * vp.h;
  const boxW = (boxH * IW) / IH;
  const act = (id: (typeof BUTTONS)[number]["id"]) => {
    if (id === "back") leave();
    else if (id === "explore") pick(0);
    else setReel(0);
  };

  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <motion.div
            data-lenis-prevent
            role="dialog"
            aria-modal="true"
            aria-label="Movies"
            className="fixed inset-0 z-[70] overflow-hidden bg-bg"
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            {caps.ready && (code ? <SceneBoundary onError={() => setFailed(true)}><MoviesCanvas api={api} onPick={pick} onHover={setHover} lite={caps.lowEnd || caps.mobile} paused={rest && covered} /></SceneBoundary> : <MoviesStage api={api} onPick={pick} onHover={setHover} lite={caps.lowEnd || caps.mobile} paused={rest && covered} />)}

            {/* the picture's own buttons, made real, sitting exactly on them */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2" style={{ width: boxW, height: boxH, display: code ? "none" : undefined }}>
              {BUTTONS.map((b) => (
                <button
                  key={b.id}
                  onClick={() => act(b.id)}
                  aria-label={b.label}
                  data-cursor={b.id === "back" ? "Back" : b.id === "reel" ? "Play" : "Explore"}
                  className="pointer-events-auto absolute rounded-full transition duration-300 hover:bg-[#f2c26b]/15 hover:shadow-[0_0_34px_rgba(242,194,107,0.5)]"
                  style={{ left: `${(b.r[0] / IW) * 100}%`, top: `${(b.r[1] / IH) * 100}%`, width: `${((b.r[2] - b.r[0]) / IW) * 100}%`, height: `${((b.r[3] - b.r[1]) / IH) * 100}%` }}
                />
              ))}
            </div>
            {code && caps.ready && <MoviesUI api={api} front={front} onFront={setFrontTo} onExplore={() => pick(frontRef.current)} onReel={() => setReel(0)} onBack={leave} />}
            <p className="sr-only" aria-live="polite">
              {hover >= 0 ? SCREEN_NAMES[hover] : ""}
            </p>
            <PlayerModal items={SHOWREEL} index={reel} onClose={() => setReel(null)} onChange={setReel} />
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}
