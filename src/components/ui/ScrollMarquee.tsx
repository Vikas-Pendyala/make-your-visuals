"use client";
import { useRef } from "react";
import { motion, useAnimationFrame, useMotionValue, useScroll, useSpring, useTransform, useVelocity } from "framer-motion";

function Row({ text, base, outline }: { text: string; base: number; outline?: boolean }) {
  const x = useMotionValue(0);
  const dir = useRef(base > 0 ? 1 : -1);
  const { scrollY } = useScroll();
  const vel = useSpring(useVelocity(scrollY), { damping: 50, stiffness: 400 });
  const boost = useTransform(vel, [-2000, 0, 2000], [-5, 0, 5], { clamp: false });
  const skew = useTransform(vel, [-2000, 0, 2000], [8, 0, -8], { clamp: true });
  const el = useRef<HTMLDivElement>(null);

  useAnimationFrame((_, delta) => {
    const w = (el.current?.scrollWidth ?? 2000) / 2;
    let move = dir.current * Math.abs(base) * (delta / 1000) * 60;
    const b = boost.get();
    // scrolling pushes the text along, and flips it when you scroll the other way
    if (Math.abs(b) > 0.05) {
      dir.current = b > 0 ? (base > 0 ? 1 : -1) : base > 0 ? -1 : 1;
      move += dir.current * Math.abs(b) * (delta / 16);
    }
    let nx = x.get() + move;
    if (nx <= -w) nx += w;
    if (nx > 0) nx -= w;
    x.set(nx);
  });

  const chunk = `${text} • `.repeat(5);
  return (
    <motion.div style={{ skewX: skew }} className="overflow-hidden whitespace-nowrap">
      <motion.div ref={el} style={{ x }} className={`display flex w-max text-[15vw] leading-[0.95] md:text-[9vw] ${outline ? "outline-text" : "text-fg"}`}>
        <span>{chunk}</span>
        <span aria-hidden>{chunk}</span>
      </motion.div>
    </motion.div>
  );
}

/** Giant type bands that ride the scroll: they speed up and lean with how fast you scroll, and reverse when you scroll back. */
export default function ScrollMarquee() {
  return (
    <div aria-hidden className="relative z-[1] overflow-hidden bg-bg py-10 md:py-16">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,rgba(77,225,255,0.08),transparent_70%)]" />
      <Row text="WE FIX YOUR VISION" base={-1.1} />
      <Row text="VISUAL STORIES" base={1.1} outline />
    </div>
  );
}
