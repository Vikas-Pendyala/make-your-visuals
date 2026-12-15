"use client";
import { useState } from "react";
import { motion } from "framer-motion";

const ease = [0.16, 1, 0.3, 1] as const;

/**
 * Masked line reveal for headings. The in-view trigger sits on the (unclipped) wrapper,
 * because an observer on the clipped, translated child would never see it as visible.
 */
export function RevealLine({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <motion.span
      className={`block pb-[0.08em] ${className}`}
      // The mask is lifted once the reveal ends so glows and shadows are not clipped.
      style={{ overflow: done ? "visible" : "hidden" }}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-10% 0px" }}
    >
      <motion.span
        className="block"
        variants={{ hidden: { y: "118%", rotate: 5, skewY: 4 }, show: { y: 0, rotate: 0, skewY: 0 } }}
        style={{ transformOrigin: "0% 100%" }}
        transition={{ duration: 1, delay, ease }}
        onAnimationComplete={() => setDone(true)}
      >
        {children}
      </motion.span>
    </motion.span>
  );
}

export function FadeUp({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 56, scale: 0.97, filter: "blur(10px)" }}
      whileInView={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-10% 0px" }}
      transition={{ duration: 0.8, delay, ease }}
    >
      {children}
    </motion.div>
  );
}
