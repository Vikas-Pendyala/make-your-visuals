"use client";
import { useEffect, useState } from "react";
import { useOverlayOpen } from "@/lib/overlay";

/**
 * The monster from the client's "Monster Anim 1": it steps out of a blue portal and runs across the landing screen (a transparent
 * animated WebP, 10 s, cut from the client's 1672x941 GIF). It is a full 16:9 frame, laid over its section with a "cover" fit. Each
 * time `active` turns on it plays once after `delay` ms (and again every half minute if `repeat`). While it is not playing nothing
 * is mounted, and it stays away while a full-screen overlay is open, for reduced motion, and when the tab is hidden.
 */
const SRC = "/characters/monster-run.webp";
const PLAY_MS = 10600; // 129 frames at 80 ms
const EVERY_MS = 32000;
// the clip is the middle 1440 px of the original 1672 px wide frame
const LEFT = (120 / 1672) * 100;
const WIDTH = (1440 / 1672) * 100;

export default function MonsterRun({ active, delay = 400, repeat = false, z = "z-[3]" }: { active: boolean; delay?: number; repeat?: boolean; z?: string }) {
  const overlay = useOverlayOpen();
  const [run, setRun] = useState(0); // 0 = not playing; a new number mounts a fresh image, which restarts the clip
  const blocked = overlay || !active;

  useEffect(() => {
    if (blocked || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    new Image().src = SRC; // fetch it ahead, so it starts at once
    let stop: number | undefined;
    const play = () => {
      if (document.hidden) return;
      setRun((n) => n + 1);
      window.clearTimeout(stop);
      stop = window.setTimeout(() => setRun(0), PLAY_MS);
    };
    const first = window.setTimeout(play, delay);
    const again = repeat ? window.setInterval(play, EVERY_MS) : undefined;
    return () => {
      window.clearTimeout(first);
      if (again !== undefined) window.clearInterval(again);
      window.clearTimeout(stop);
      setRun(0);
    };
  }, [blocked, delay, repeat]);

  if (!run || blocked) return null;
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 ${z} overflow-hidden`}>
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: "max(100vw, 177.78svh)", aspectRatio: "1672 / 941" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={run} src={SRC} alt="" draggable={false} className="absolute top-0 h-full select-none" style={{ left: `${LEFT}%`, width: `${WIDTH}%` }} />
      </div>
    </div>
  );
}
