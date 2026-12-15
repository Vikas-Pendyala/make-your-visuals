"use client";
import { useEffect, useRef } from "react";
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from "framer-motion";

/**
 * Opening title sequence built from the brand logo, split into layers (public/brand/logo-parts):
 *  1. the reel ring spins in (vector, so it stays crisp when zoomed), its six holes pop in, the play triangle lands upright;
 *  2. the film strip draws in, the script / director's chair / light pop in one by one;
 *  3. "MAKE YOUR VISUALS / WE FIX YOUR VISION" rises in under the emblem;
 *  4. the camera zooms into the reel: the ring grows until its opening is the whole screen and the website is behind it.
 * `go` holds the sequence at black until the hero scene is ready, so shader-compile hitches land on the dark screen.
 */
const LW = 684; // logo-parts are all drawn on this canvas
const LH = 402;
const CX = 207; // reel centre
const CY = 136.5;
const R_IN = 111; // ring inner radius (the "window")
const R_MID = 116.5;
const HOLE_R = 79;
const HOLE_S = 16.5;
const YELLOW = "#FBDA12";
const PIV = `${(CX / LW) * 100}% ${(CY / LH) * 100}%`;
const T_ZOOM = 3.3; // seconds after `go`
const D_ZOOM = 1.35;

const HOLES = [-90, -30, 30, 90, 150, 210].map((a) => {
  const r = (a * Math.PI) / 180;
  return [CX + Math.cos(r) * HOLE_R, CY + Math.sin(r) * HOLE_R] as const;
});

const wait = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000));
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

function Layer({ src, style }: { src: string; style?: Record<string, unknown> }) {
  return (
    <motion.img
      src={`/brand/logo-parts/${src}.png`}
      alt=""
      draggable={false}
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
      style={style}
    />
  );
}

export default function LogoIntro({ go, onRelease, onDone }: { go: boolean; onRelease: () => void; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cover = useRef<SVGPathElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const geo = useRef({ u: 1, cx0: 0, cy0: 0, dx: 0, dy: 0, lnS: 0, vw: 0, vh: 0 });
  const cbs = useRef({ onRelease, onDone });
  useEffect(() => {
    cbs.current = { onRelease, onDone };
  }, [onRelease, onDone]);

  const glow = useMotionValue(0);
  const ringIn = useMotionValue(0);
  const spin = useMotionValue(-560);
  const holeS = useMotionValue(0);
  const triS = useMotionValue(0);
  const strip = useMotionValue(0);
  const pad = useMotionValue(0);
  const chair = useMotionValue(0);
  const light = useMotionValue(0);
  const text = useMotionValue(0);
  const rest = useMotionValue(1); // fades everything except the ring away as the zoom starts
  const zp = useMotionValue(0); // zoom progress 0..1
  const swap = useMotionValue(0); // 1 once the zoom has started: the ring is then drawn in screen space

  const ringScale = useTransform(ringIn, (v) => 0.7 + 0.3 * v);
  const ringOp = useTransform([ringIn, swap], ([a, b]: number[]) => a * (1 - b));
  const scale = useTransform(zp, (p) => Math.min(3, Math.exp(p * geo.current.lnS))); // the layers inside fade out long before this matters
  const tx = useTransform(zp, (p) => geo.current.dx * p);
  const ty = useTransform(zp, (p) => geo.current.dy * p);
  const stripClip = useTransform(strip, (v) => `inset(0 ${(1 - v) * 100}% 0 0)`);
  const textBlur = useTransform(text, (v) => `blur(${(1 - v) * 10}px)`);
  const textY = useTransform(text, (v) => (1 - v) * 18);
  const usePop = (mv: MotionValue<number>) => ({
    opacity: mv,
    scale: useTransform(mv, (v) => 0.6 + 0.4 * v),
    y: useTransform(mv, (v) => (1 - v) * 10),
    transformOrigin: "50% 50%",
  });
  const padS = usePop(pad);
  const chairS = usePop(chair);
  const lightS = usePop(light);
  const textOp = useTransform([text, rest], ([t, r]: number[]) => t * r);
  const vignette = useTransform(zp, (p) => 1 - p);

  // From the first zoom frame the ring and the cover's opening are drawn directly in screen space (one small vector
  // path + one circle, updated per frame), so nothing huge is ever scaled or re-rasterised.
  useMotionValueEvent(zp, "change", (p) => {
    const g = geo.current;
    const s = Math.exp(p * g.lnS);
    const cx = g.cx0 + g.dx * p;
    const cy = g.cy0 + g.dy * p;
    const r = Math.max(0, R_IN * g.u * s);
    if (cover.current) {
      cover.current.setAttribute(
        "d",
        `M0 0H${g.vw}V${g.vh}H0Z M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`,
      );
    }
    const el = ring.current;
    if (el) {
      el.setAttribute("cx", String(cx));
      el.setAttribute("cy", String(cy));
      el.setAttribute("r", String(R_MID * g.u * s));
      el.setAttribute("stroke-width", String(11 * g.u * s));
    }
  });

  useEffect(() => {
    if (!go) return;
    let dead = false;
    const anims: { stop: () => void }[] = [];
    const run = <T extends { stop: () => void }>(a: T) => (anims.push(a), a);

    const b = box.current!.getBoundingClientRect();
    const u = b.width / LW;
    const cx0 = b.left + CX * u;
    const cy0 = b.top + CY * u;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const far = Math.hypot(vw, vh) / 2;
    geo.current = { u, cx0, cy0, dx: vw / 2 - cx0, dy: vh / 2 - cy0, lnS: Math.log((far * 1.02) / (R_IN * u)), vw, vh };

    (async () => {
      run(animate(glow, 1, { duration: 1.8, ease: "easeOut" }));
      run(animate(ringIn, 1, { duration: 0.9, ease: EASE_OUT }));
      run(animate(spin, 0, { duration: 3.1, ease: [0.16, 0.8, 0.3, 1] }));
      run(animate(holeS, 1, { type: "spring", stiffness: 140, damping: 14, delay: 0.35 }));
      run(animate(triS, 1, { type: "spring", stiffness: 170, damping: 13, delay: 0.7 }));
      run(animate(strip, 1, { duration: 1.0, delay: 0.75, ease: [0.55, 0, 0.2, 1] }));
      run(animate(pad, 1, { duration: 0.6, delay: 1.45, ease: EASE_OUT }));
      run(animate(chair, 1, { duration: 0.6, delay: 1.65, ease: EASE_OUT }));
      run(animate(light, 1, { duration: 0.6, delay: 1.85, ease: EASE_OUT }));
      run(animate(text, 1, { duration: 1.1, delay: 2.0, ease: EASE_OUT }));
      await wait(T_ZOOM);
      if (dead) return;
      swap.set(1);
      ring.current?.setAttribute("visibility", "visible");
      zp.set(0.00001);
      // once the logo layers have faded, take them out of the page entirely so the zoom only paints the ring and cover
      const fade = run(animate(rest, 0, { duration: 0.5, ease: "easeIn" }));
      fade.then(() => {
        if (!dead && box.current) box.current.style.display = "none";
      });
      run(animate(glow, 0, { duration: 0.9, ease: "easeIn" }));
      run(animate(spin, 110, { duration: D_ZOOM, ease: [0.2, 0.05, 0.7, 0.9] }));
      // the hero scene resumes (and its text animates in) only near the end of the zoom, so the zoom itself has the GPU/CPU to itself
      wait(D_ZOOM * 0.72).then(() => !dead && cbs.current.onRelease());
      await animate(zp, 1, { duration: D_ZOOM, ease: [0.2, 0.05, 0.7, 0.9] });
      if (!dead) cbs.current.onDone();
    })();
    return () => {
      dead = true;
      anims.forEach((a) => a.stop());
    };
  }, [go, glow, ringIn, spin, holeS, triS, strip, pad, chair, light, text, rest, zp, swap]);

  return (
    <div aria-hidden className="fixed inset-0 z-[90] overflow-hidden">
      {/* dark cover with a circular opening that tracks the ring's inner edge */}
      <svg className="absolute inset-0 h-full w-full">
        <path ref={cover} fillRule="evenodd" fill="var(--bg)" d="M0 0H20000V20000H0Z" />
        <circle ref={ring} fill="none" stroke={YELLOW} visibility="hidden" />
      </svg>

      <div className="absolute inset-0 flex items-center justify-center">
        <motion.div style={{ x: tx, y: ty }}>
          <motion.div
            ref={box}
            className="relative w-[min(84vw,700px)]"
            style={{ aspectRatio: `${LW} / ${LH}`, scale, transformOrigin: PIV }}
          >
            {/* warm bloom behind the reel */}
            <motion.div
              className="absolute rounded-full"
              style={{
                left: `${((CX - 260) / LW) * 100}%`,
                top: `${((CY - 260) / LH) * 100}%`,
                width: `${(520 / LW) * 100}%`,
                height: `${(520 / LH) * 100}%`,
                opacity: glow,
                background: "radial-gradient(circle, rgba(251,218,18,0.18) 0%, rgba(251,218,18,0.05) 40%, transparent 68%)",
              }}
            />

            {/* film strip, camera and beam draw in from the reel outward */}
            <motion.div className="absolute inset-0" style={{ opacity: rest }}>
              <Layer src="strip" style={{ clipPath: stripClip }} />
              <Layer src="pad" style={padS} />
              <Layer src="chair" style={chairS} />
              <Layer src="light" style={lightS} />
            </motion.div>

            {/* the reel: ring (always on), holes pop in and turn with it, play triangle stays upright */}
            <motion.div className="absolute inset-0" style={{ rotate: spin, transformOrigin: PIV }}>
              <motion.svg
                viewBox={`0 0 ${LW} ${LH}`}
                className="absolute inset-0 h-full w-full overflow-visible"
                style={{ opacity: ringOp, scale: ringScale, transformOrigin: PIV }}
              >
                <circle cx={CX} cy={CY} r={R_MID} fill="none" stroke={YELLOW} strokeWidth={11} />
              </motion.svg>
              <motion.svg
                viewBox={`0 0 ${LW} ${LH}`}
                className="absolute inset-0 h-full w-full overflow-visible"
                style={{ scale: holeS, opacity: rest, transformOrigin: PIV }}
              >
                {HOLES.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r={HOLE_S} fill={YELLOW} />
                ))}
              </motion.svg>
            </motion.div>
            <motion.div className="absolute inset-0" style={{ opacity: rest }}>
              <Layer src="tri" style={{ scale: triS, opacity: triS, transformOrigin: `${(212 / LW) * 100}% ${(CY / LH) * 100}%` }} />
            </motion.div>

            {/* wordmark */}
            <motion.div className="absolute inset-0" style={{ opacity: textOp, y: textY, filter: textBlur }}>
              <Layer src="text" />
            </motion.div>
          </motion.div>
        </motion.div>
      </div>

      <motion.div style={{ opacity: vignette }} className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(0,0,0,0.55)_100%)]" />
    </div>
  );
}
