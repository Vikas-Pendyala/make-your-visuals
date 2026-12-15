"use client";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

/**
 * Keeps a 3D overlay smooth on a weak machine. If, once the opening is over, frames keep taking longer than about 38 fps allows,
 * it asks for the next lower pixel density (the overlay's pictures are only ~1700 px wide, so this costs little sharpness).
 * It only ever steps down, and it ignores the opening itself (texture uploads, shader compiles) and gaps when the tab was hidden,
 * so a hiccup at the start can never leave the scene blurry for good.
 */
export default function Governor({ onDown, warmup = 3, limit = 0.026 }: { onDown: () => void; warmup?: number; limit?: number }) {
  const s = useRef({ t: 0, acc: 0, n: 0, bad: 0 });
  // ?hq in the address pins full quality (for judging the artwork on a slow machine or a software renderer)
  const pinned = useRef(typeof window !== "undefined" && new URLSearchParams(window.location.search).has("hq"));
  useFrame((_, dt) => {
    if (pinned.current) return;
    const x = s.current;
    x.t += dt;
    if (x.t < warmup || dt > 0.25) return;
    x.acc += dt;
    x.n++;
    if (x.acc < 1) return;
    const mean = x.acc / x.n;
    x.bad = mean > limit ? x.bad + 1 : 0;
    x.acc = 0;
    x.n = 0;
    if (x.bad >= 2) {
      x.bad = 0;
      x.t = 0; // let the resize settle before judging again
      onDown();
    }
  });
  return null;
}
