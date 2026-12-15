"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

/**
 * Click in the hero and a small clapperboard appears under the pointer, its clapper snaps shut and "ACTION" lights up,
 * then it fades. A film-set gesture for a film studio; it adds no light or movement to the picture.
 */
interface Mark {
  id: number;
  x: number;
  y: number;
  take: number;
}

let seq = 0;
const W = 112;
const H = 84;

export default function ClapMark() {
  const [marks, setMarks] = useState<Mark[]>([]);

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      // only the empty hero counts as "the room"
      if (window.scrollY > window.innerHeight * 0.9 || t?.closest("button, a, input, textarea, select, [data-cursor]")) return;
      const id = ++seq;
      setMarks((m) => [...m.slice(-2), { id, x: e.clientX, y: e.clientY, take: id }]);
      window.setTimeout(() => setMarks((m) => m.filter((k) => k.id !== id)), 1900);
    };
    window.addEventListener("pointerdown", down, { passive: true });
    return () => window.removeEventListener("pointerdown", down);
  }, []);

  const stripes = "repeating-linear-gradient(115deg, #0b0f14 0 9px, #f2f5f7 9px 18px)";

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      <AnimatePresence>
        {marks.map((m) => (
          <motion.div
            key={m.id}
            className="absolute"
            style={{ left: m.x - W / 2, top: m.y - H / 2 - 8, width: W, height: H }}
            initial={{ opacity: 0, y: 10, scale: 0.88 }}
            animate={{ opacity: [0, 1, 1, 1, 0], y: [10, 0, 0, 0, -6], scale: [0.88, 1, 1, 1, 1] }}
            transition={{ duration: 1.8, times: [0, 0.14, 0.3, 0.78, 1], ease: "easeOut" }}
          >
            {/* the board */}
            <div
              className="absolute inset-x-0 bottom-0 rounded-b-[5px] border-[1.5px] border-white/80 bg-[#070b10]/85 backdrop-blur-sm"
              style={{ top: 17 }}
            >
              <div className="mono flex h-full flex-col justify-between px-2 py-1.5 text-[8px] leading-none tracking-[0.18em] text-white/80">
                <span>SCENE 01</span>
                <span>TAKE {String(m.take).padStart(2, "0")}</span>
                <motion.span
                  className="text-[#fbda12]"
                  initial={{ opacity: 0.25 }}
                  animate={{ opacity: [0.25, 0.25, 1] }}
                  transition={{ duration: 0.5, times: [0, 0.6, 1] }}
                >
                  ● ACTION
                </motion.span>
              </div>
            </div>
            {/* the fixed stick */}
            <div className="absolute inset-x-0 top-[9px] h-[8px] border-[1.5px] border-white/80" style={{ background: stripes }} />
            {/* the clapper: hinged at the left, snaps shut */}
            <motion.div
              className="absolute inset-x-0 top-0 h-[9px] origin-bottom-left border-[1.5px] border-white/80"
              style={{ background: stripes }}
              initial={{ rotate: -26 }}
              animate={{ rotate: [-26, -26, 0] }}
              transition={{ duration: 0.45, times: [0, 0.55, 1], ease: [0.5, 0, 0.9, 0.4] }}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
