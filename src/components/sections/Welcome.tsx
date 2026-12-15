"use client";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef, useSyncExternalStore } from "react";
import { introGate } from "@/lib/intro";
import { useState } from "react";
import { warpTo } from "@/lib/transition";
import PlayerModal from "@/components/ui/PlayerModal";
import type { Playable } from "@/lib/world";

const ease = [0.16, 1, 0.3, 1] as const;
const WORDS = ["Visual", "World"];

/** the showreel; until the client supplies the film, the player shows its "coming soon" card */
const SHOWREEL: Playable[] = [{ id: "showreel", title: "Showreel", kicker: "Maker Visual", description: "Stories, imagination and craft, brought to life through cinema.", hue: 200, ratio: "16/9" }];

// /** Running camera timecode (HH:MM:SS:FF at 24 fps), a small piece of film-set UI. */
// function Timecode() {
//   const [tc, setTc] = useState("00:00:00:00");
//   useEffect(() => {
//     const start = performance.now();
//     const id = setInterval(() => {
//       const f = Math.floor(((performance.now() - start) / 1000) * 24);
//       const p = (n: number) => String(n).padStart(2, "0");
//       setTc(
//         `${p(Math.floor(f / 86400))}:${p(Math.floor(f / 1440) % 60)}:${p(Math.floor(f / 24) % 60)}:${p(f % 24)}`,
//       );
//     }, 80);
//     return () => clearInterval(id);
//   }, []);
//   return (
//     <span className="flex items-center gap-2 tabular-nums">
//       <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" /> REC{" "}
//       {tc}
//     </span>
//   );
// }

export default function Welcome() {
  const ref = useRef<HTMLElement>(null);
  const [reel, setReel] = useState<number | null>(null);
  const go = useSyncExternalStore(
    introGate.subscribe,
    introGate.getRevealed,
    () => false,
  );
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "25%"]);
  const fade = useTransform(scrollYProgress, [0, 0.32], [1, 0]);
  // Letterbox bars are pinned to the screen edges and dissolve as you leave the hero.
  const barFade = useTransform(scrollYProgress, [0, 0.25], [1, 0]);

  return (
    <section
      id="welcome"
      ref={ref}
      className="relative h-[100svh] min-h-[620px] w-full overflow-hidden"
    >
      {/* Readability vignette */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,rgba(5,8,13,0.28)_0%,rgba(5,8,13,0)_50%)]" />
      {/* Colour grade: cool shadows, warm lows */}
      <motion.div
        style={{ opacity: barFade }}
        className="pointer-events-none fixed inset-0 z-[4] bg-[linear-gradient(to_bottom,rgba(20,70,120,0.16),transparent_45%,rgba(255,130,40,0.1))]"
      />
      {/* Lens vignette */}
      <motion.div
        style={{ opacity: barFade }}
        className="pointer-events-none fixed inset-0 z-[4] bg-[radial-gradient(ellipse_at_center,transparent_62%,rgba(0,0,0,0.32)_100%)]"
      />

      {/* Hero content waits for the reel to open onto it */}
      {go && (
        <>
          {/* Anamorphic light streak through the title */}
          <div className="pointer-events-none absolute inset-x-0 top-[39%] z-[5] flex justify-center">
            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: [0, 1, 0.55] }}
              transition={{ delay: 0.9, duration: 1.8, ease }}
              className="relative h-[2px] w-[86%] bg-gradient-to-r from-transparent via-cyan-200 to-transparent"
            >
              <div className="absolute inset-x-[10%] -inset-y-3 bg-gradient-to-r from-transparent via-accent/40 to-transparent blur-xl" />
            </motion.div>
          </div>

          <motion.div
            style={{ y, opacity: fade }}
            className="relative z-10 flex h-full flex-col items-center justify-center px-6 pb-24 text-center"
          >
            <motion.p
              initial={{ opacity: 0, letterSpacing: "0.9em" }}
              animate={{ opacity: 1, letterSpacing: "0.4em" }}
              transition={{ delay: 0.7, duration: 1.6, ease }}
              className="mono mb-4 text-[0.8rem] text-fg/80 md:text-sm"
            >
              Welcome to a
            </motion.p>

            <h1
              aria-label="Welcome to a Visual World"
              className="glow pb-2 text-[17vw] font-bold leading-[0.85] md:text-[9.5vw]"
            >
              {WORDS.map((word, wi) => (
                <span
                  key={word}
                  aria-hidden
                  className="inline-block whitespace-nowrap"
                >
                  {[...word].map((c, ci) => (
                    <motion.span
                      key={ci}
                      className="inline-block"
                      initial={{ opacity: 0, y: 70, filter: "blur(16px)" }}
                      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                      transition={{
                        delay: 0.9 + (wi * 6 + ci) * 0.055,
                        duration: 1.2,
                        ease,
                      }}
                    >
                      {c}
                    </motion.span>
                  ))}
                  {wi < WORDS.length - 1 && (
                    <span className="inline-block w-[0.28em]" />
                  )}
                </span>
              ))}
            </h1>

            {/* Subline and the Explore Our World / Watch Showreel buttons, commented out for now:
            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.8, duration: 1, ease }}
              className="mt-5 max-w-xl text-balance text-base text-fg/80 md:text-lg"
            >
              Stories, imagination and craft, brought to life through cinema.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 2.1, duration: 1, ease }}
              className="mt-8 flex flex-wrap items-center justify-center gap-4"
            >
              <button
                onClick={(e) => warpTo("#worlds", { x: e.clientX, y: e.clientY, label: "Choose your world" })}
                data-cursor="Explore"
                className="mono rounded-full bg-accent px-7 py-3.5 font-bold text-bg shadow-[0_0_34px_rgba(77,225,255,0.35)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_52px_rgba(77,225,255,0.7)]"
              >
                Explore Our World
              </button>
              <button
                onClick={() => setReel(0)}
                data-cursor="Play"
                className="mono rounded-full border border-white/30 bg-white/[0.06] px-7 py-3.5 text-fg transition duration-300 hover:-translate-y-0.5 hover:border-accent hover:text-accent"
              >
                ▶ Watch Showreel
              </button>
            </motion.div>
            */}

            {/* the one thing to do here: Explore, which glides down to "Choose Your World" */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 2.0, duration: 1.2, ease }}
              className="mt-10 md:mt-12"
            >
              <button
                onClick={(e) => warpTo("#worlds", { x: e.clientX, y: e.clientY, label: "Choose your world" })}
                data-cursor="Explore"
                aria-label="Explore, choose your world"
                className="mono group relative inline-flex items-center gap-3 rounded-full border border-accent/60 bg-white/[0.06] px-9 py-4 text-sm font-bold uppercase tracking-[0.3em] text-fg backdrop-blur-md transition duration-500 hover:-translate-y-0.5 hover:border-accent hover:bg-accent hover:text-bg hover:shadow-[0_0_52px_rgba(77,225,255,0.6)]"
              >
                <span className="pointer-events-none absolute inset-0 -z-10 animate-pulse rounded-full shadow-[0_0_34px_rgba(77,225,255,0.3)]" />
                Explore
                <span aria-hidden className="transition-transform duration-500 group-hover:translate-y-1">↓</span>
              </button>
            </motion.div>
          </motion.div>

          {/* Top letterbox bar, disabled (it showed as a dark band across the scene):
          <motion.div
            aria-hidden
            className="pointer-events-none fixed inset-x-0 top-0 z-20 bg-black"
            style={{ opacity: barFade }}
            initial={{ height: "18%" }}
            animate={{ height: "6.5vh" }}
            transition={{ delay: 0.4, duration: 1.4, ease: [0.76, 0, 0.24, 1] }}
          />
          */}
          {/* Bottom letterbox bar (with tagline, timecode and scroll hint inside), disabled:
          <motion.div
            className="mono pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-center justify-end bg-black px-6 text-mute md:px-10"
            style={{ opacity: barFade }}
            initial={{ height: "18%" }}
            animate={{ height: "6.5vh" }}
            transition={{ delay: 0.4, duration: 1.4, ease: [0.76, 0, 0.24, 1] }}
          >

            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.7 }}
              className="hidden sm:block"
            >
              Cinema · Imagination · Storytelling
            </motion.span>
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.7 }}
            >
              <Timecode />
            </motion.span>
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.7 }}
              className="hidden sm:block"
            >
              Scroll to explore ↓
            </motion.span>
          </motion.div>
          */}
        </>
      )}
      <PlayerModal items={SHOWREEL} index={reel} onClose={() => setReel(null)} onChange={setReel} />
    </section>
  );
}
