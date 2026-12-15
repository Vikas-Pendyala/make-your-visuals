"use client";
import { useEffect, useState } from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";

/**
 * Opening title sequence: a one-line film-reel drawing is traced across a black screen, the camera then pushes
 * into the reel until its hole becomes the window onto the website.
 */
const RX = 0.606; // reel centre inside reel.jpg (fraction of width)
const RY = 0.497; // ... and height
const HOLE = 0.062; // reel's inner radius as a fraction of the image width
const ASPECT = 980 / 1400;

/** 2D fallback (no WebGL): the line-drawn reel from reel.jpg. */
export default function IntroLine({ onDone }: { onDone: () => void }) {
  const [done, setDone] = useState(false);
  const draw = useMotionValue(0);
  const zoom = useMotionValue(1);
  const fade = useMotionValue(1);
  const holeR = useMotionValue(0);

  const clip = useTransform(draw, (v) => `inset(0 ${(1 - v) * 100}% 0 0)`);
  const mask = useTransform(holeR, (r) => {
    const g = `radial-gradient(circle at 50% 50%, transparent ${Math.max(r - 2, 0)}px, #000 ${r}px)`;
    return g;
  });

  useEffect(() => {
    const W = Math.max(window.innerWidth * 1.1, 900);
    const diag = Math.hypot(window.innerWidth, window.innerHeight);
    const sEnd = (diag * 0.55) / (HOLE * W) + 1;
    const unsub = zoom.on("change", (s) => holeR.set(HOLE * W * s * Math.min(1, (s - 1) / 0.25)));

    let cancelled = false;
    (async () => {
      await animate(draw, 1, { duration: 1.7, delay: 0.25, ease: [0.45, 0, 0.25, 1] });
      if (cancelled) return;
      await new Promise((r) => setTimeout(r, 150));
      animate(fade, 0, { duration: 0.5, delay: 1.2, ease: "easeIn" });
      await animate(zoom, sEnd, { duration: 1.8, ease: [0.7, 0, 0.9, 0.35] });
      if (!cancelled) setDone(true);
    })();
    return () => {
      cancelled = true;
      unsub();
    };
  }, [draw, zoom, fade, holeR]);

  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);

  if (done) return null;
  return (
    <div aria-hidden className="fixed inset-0 z-[90] overflow-hidden">
      <motion.div
        className="absolute inset-0 bg-bg"
        style={{ WebkitMaskImage: mask, maskImage: mask }}
      />
      <motion.div
        className="absolute"
        style={{
          width: "max(110vw, 900px)",
          aspectRatio: `${1 / ASPECT}`,
          left: `calc(50% - ${RX} * max(110vw, 900px))`,
          top: `calc(50% - ${RY * ASPECT} * max(110vw, 900px))`,
          transformOrigin: `${RX * 100}% ${RY * 100}%`,
          scale: zoom,
          opacity: fade,
          mixBlendMode: "screen",
          filter: "drop-shadow(0 0 6px rgba(77,225,255,0.7))",
        }}
      >
        <motion.img src="/videos/reel.jpg" alt="" draggable={false} className="h-full w-full" style={{ clipPath: clip }} />
      </motion.div>
    </div>
  );
}
