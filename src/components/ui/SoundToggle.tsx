"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { motion } from "framer-motion";
import { introGate } from "@/lib/intro";
import { sound } from "@/lib/sound";
import { seriesStage } from "@/lib/seriesStage";

/** The sound switch (bottom right), plus the code that scores the journey: wind from scroll speed, a whoosh and chime per episode. */
export default function SoundToggle() {
  const revealed = useSyncExternalStore(introGate.subscribe, introGate.getRevealed, () => false);
  const on = useSyncExternalStore(sound.subscribe, sound.isOn, () => false);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    if (!revealed) return;
    // a visitor who switched sound on before is reminded that one click brings it back
    const t = setTimeout(() => setHint(true), 1800);
    const h = setTimeout(() => setHint(false), 9000);
    return () => {
      clearTimeout(t);
      clearTimeout(h);
    };
  }, [revealed]);

  useEffect(() => {
    if (!revealed) return;
    let raf = 0;
    let last = window.scrollY;
    let vel = 0;
    let sel = seriesStage.sel;
    const tick = () => {
      const y = window.scrollY;
      vel += (Math.min(Math.abs(y - last) / 70, 1) - vel) * 0.1;
      last = y;
      sound.setWind(vel);
      if (seriesStage.sel !== sel) {
        sel = seriesStage.sel;
        if (sel >= 0) {
          sound.whoosh();
          sound.chime();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [revealed]);

  if (!revealed) return null;
  return (
    <motion.button
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1.4, duration: 0.8 }}
      onClick={() => {
        sound.set(!on);
        setHint(false);
        if (!on) setTimeout(() => sound.zap(), 250);
      }}
      aria-pressed={on}
      aria-label={on ? "Turn sound off" : "Turn sound on"}
      className="holo-flat mono fixed bottom-4 right-4 z-[46] flex items-center gap-2 rounded-full px-4 py-2.5 text-[0.62rem] transition-colors hover:border-accent hover:text-accent md:bottom-5 md:right-6"
    >
      {/* equaliser bars */}
      <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className="w-[2px] rounded-full bg-accent"
            style={{
              height: on ? undefined : 3,
              animation: on ? `eq ${0.7 + i * 0.13}s ease-in-out ${i * 0.09}s infinite alternate` : undefined,
            }}
          />
        ))}
      </span>
      {on ? "Sound on" : hint || sound.remembered() ? "Turn sound on" : "Sound off"}
    </motion.button>
  );
}
