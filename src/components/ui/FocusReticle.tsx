"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

/**
 * Click in the hero and a camera autofocus mark locks onto that spot: four corner brackets close in, hold with a tiny
 * "FOCUS" tag, then fade. Fits a film studio's site, adds no light or movement to the picture, and is easy on the eyes.
 */
interface Mark {
  id: number;
  x: number;
  y: number;
}

let seq = 0;

export default function FocusReticle() {
  const [marks, setMarks] = useState<Mark[]>([]);

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      // only the empty hero counts as "the room"
      if (window.scrollY > window.innerHeight * 0.9 || t?.closest("button, a, input, textarea, select, [data-cursor]")) return;
      const id = ++seq;
      setMarks((m) => [...m.slice(-2), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => setMarks((m) => m.filter((k) => k.id !== id)), 1500);
    };
    window.addEventListener("pointerdown", down, { passive: true });
    return () => window.removeEventListener("pointerdown", down);
  }, []);

  const S = 76; // mark size in px
  const corner = (rot: number) => (
    <span
      key={rot}
      className="absolute h-[18px] w-[18px] border-l-2 border-t-2 border-white/85"
      style={{
        left: rot === 0 || rot === 270 ? 0 : "auto",
        right: rot === 90 || rot === 180 ? 0 : "auto",
        top: rot === 0 || rot === 90 ? 0 : "auto",
        bottom: rot === 180 || rot === 270 ? 0 : "auto",
        transform: `rotate(${rot}deg)`,
        transformOrigin: "center",
      }}
    />
  );

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      <AnimatePresence>
        {marks.map((m) => (
          <motion.div
            key={m.id}
            className="absolute"
            style={{ left: m.x - S / 2, top: m.y - S / 2, width: S, height: S }}
            initial={{ opacity: 0, scale: 1.9 }}
            animate={{ opacity: [0, 1, 1, 0.55, 1, 0.9], scale: [1.9, 1, 1, 1, 1, 1] }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 1.3, times: [0, 0.22, 0.5, 0.58, 0.66, 1], ease: "easeOut" }}
          >
            {[0, 90, 180, 270].map(corner)}
            <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7fe9ff]/90" />
            <span className="mono absolute left-1/2 top-full mt-2 -translate-x-1/2 text-[9px] tracking-[0.3em] text-white/70">FOCUS</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
