"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Portal from "@/components/ui/Portal";
import PlayerModal from "@/components/ui/PlayerModal";
import SceneBoundary from "@/components/ui/SceneBoundary";
import ShortsUI, { FILTERS, SHORTS } from "@/components/sections/ShortsUI";
import { getLenis } from "@/lib/lenis";
import { useCapabilities } from "@/hooks/useCapabilities";
import { useHoldOverlay } from "@/lib/overlay";
import { works, type Playable } from "@/lib/world";
import type { MoviesApi } from "@/components/three/movies/state";

const ShortsCanvas = dynamic(() => import("@/components/three/ShortsCanvas"), { ssr: false });

/** The Short Films & AI Films screening room. `covered` is true while the list of films is open on top of it. */
export default function ShortsExperience({ open, covered, onClose, onOpenFilms }: { open: boolean; covered: boolean; onClose: () => void; onOpenFilms: () => void }) {
  const caps = useCapabilities();
  useHoldOverlay(open);
  const api = useRef<MoviesApi>({ zoom: { i: -1, p: 0 }, hover: -1, leaving: false, front: 0 });
  const [front, setFront] = useState(0);
  const [filter, setFilter] = useState(0);
  const [reel, setReel] = useState<number | null>(null);
  const [rest, setRest] = useState(false);
  const [failed, setFailed] = useState(false);
  const restRef = useRef(false);
  useEffect(() => {
    const f = () => setFailed(true);
    window.addEventListener("scene-lost", f);
    return () => window.removeEventListener("scene-lost", f);
  }, []);
  const diveTimer = useRef<number | undefined>(undefined);
  const leaveTimer = useRef<number | undefined>(undefined);

  const setFrontTo = useCallback((i: number) => {
    api.current.front = i;
    setFront(i);
  }, []);

  useEffect(() => {
    if (!open) return;
    api.current.zoom = { i: -1, p: 0 };
    api.current.leaving = false;
    api.current.front = 0;
    setFront(0);
    setFilter(0);
    getLenis()?.stop();
    return () => getLenis()?.start();
  }, [open]);

  // the dive eases in when a film is picked, and back out when the list closes
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const z = api.current.zoom;
      const to = covered || diveTimer.current !== undefined ? 1 : 0;
      z.p += (to - z.p) * (1 - Math.exp(-dt * (to ? 3.3 : 4.2)));
      const resting = covered && z.p >= 0.995;
      if (restRef.current !== resting) {
        restRef.current = resting;
        setRest(resting);
      }
      if (Math.abs(to - z.p) < 0.002) z.p = to;
      if (z.p === 0 && z.i >= 0 && !covered && diveTimer.current === undefined) z.i = -1;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [open, covered]);

  const dive = useCallback(() => {
    if (diveTimer.current !== undefined || covered) return;
    api.current.zoom.i = 0;
    diveTimer.current = window.setTimeout(() => {
      diveTimer.current = undefined;
      onOpenFilms();
    }, 950);
  }, [covered, onOpenFilms]);
  useEffect(() => () => window.clearTimeout(diveTimer.current), []);

  const leave = useCallback(() => {
    if (leaveTimer.current !== undefined) return;
    api.current.leaving = true;
    leaveTimer.current = window.setTimeout(() => {
      leaveTimer.current = undefined;
      onClose();
    }, 650);
  }, [onClose]);
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);

  const onFilter = useCallback((i: number) => {
    setFilter(i);
    setFrontTo(FILTERS[i].ids[0]);
  }, [setFrontTo]);

  const onPick = useCallback(
    (kind: "frame" | "card", i: number) => {
      if (kind === "frame") dive();
      else setFrontTo(i);
    },
    [dive, setFrontTo],
  );

  useEffect(() => {
    if (!open || covered) return;
    const key = (e: KeyboardEvent) => {
      if (reel !== null) return;
      const ids = FILTERS[filter].ids;
      const pos = Math.max(0, ids.indexOf(api.current.front));
      if (e.key === "Escape") leave();
      else if (e.key === "ArrowRight") setFrontTo(ids[(pos + 1) % ids.length]);
      else if (e.key === "ArrowLeft") setFrontTo(ids[(pos + ids.length - 1) % ids.length]);
      else if (e.key === "Enter") dive();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, covered, reel, leave, dive, filter, setFrontTo]);

  const cur = SHORTS[front];
  // the first two stories are real films with links; the third is a "coming soon" card
  const real = works.filter((w) => w.world === "shorts");
  const preview: Playable[] = [real[front] ?? { id: cur.id, title: cur.title, kicker: cur.kind, description: "New stories are on the way.", hue: 30, ratio: "16/9" }];

  return (
    <Portal>
      <AnimatePresence>
        {open && (
          <motion.div data-lenis-prevent role="dialog" aria-modal="true" aria-label="Short Films and AI Films" className="fixed inset-0 z-[70] overflow-hidden bg-bg" initial={{ opacity: 0, scale: 1.05 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
            {caps.ready && !failed && (
              <SceneBoundary onError={() => setFailed(true)}>
                <ShortsCanvas api={api} onPick={onPick} onHover={() => {}} lite={caps.lowEnd || caps.mobile} paused={rest && covered} />
              </SceneBoundary>
            )}
            {caps.ready && <ShortsUI api={api} front={front} filter={filter} onFilter={onFilter} onFront={setFrontTo} onPlay={() => setReel(0)} onExplore={dive} onBack={leave} />}
            <PlayerModal items={preview} index={reel} onClose={() => setReel(null)} onChange={setReel} />
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}
