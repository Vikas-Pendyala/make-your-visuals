"use client";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { sound } from "@/lib/sound";
import { stageGate } from "@/lib/stageGate";
import type { MoviesApi } from "@/components/three/movies/state";

/**
 * The Movies scene's interface, written as live text over the 3D room. Every piece sits where the client's picture has it
 * (positions are picture pixels: `--u` is one picture pixel on screen) and is set in the same kind of type: an old-style serif for
 * the name, the title and the buttons, a light sans for the paragraph. Each piece rises into place one after another.
 */
const GOLD = "#e4c273";
const GOLD_LINE = "#caa352";
const CREAM = "#f6ecd5";
const NAMES = ["Selected films", "Visual worlds", "Behind the scenes"];

const SERIF = "var(--f-serif), Georgia, serif";
const SANS = "var(--f-sans), system-ui, sans-serif";

/** fits a line of text to the exact width it has in the picture */
export function Fit({ text, width, style, className, ls }: { text: string; width: number; style: React.CSSProperties; className?: string; ls?: string }) {
  const meas = useRef<HTMLSpanElement>(null);
  const [fs, setFs] = useState(40);
  useLayoutEffect(() => {
    const run = () => {
      const w = meas.current?.getBoundingClientRect().width;
      if (w) setFs((100 * width) / w);
    };
    run();
    void document.fonts?.ready.then(run);
    document.fonts?.addEventListener?.("loadingdone", run);
    return () => document.fonts?.removeEventListener?.("loadingdone", run);
  }, [width, text]);
  const base = { whiteSpace: "nowrap" as const, letterSpacing: ls, ...style };
  return (
    <>
      <span ref={meas} aria-hidden style={{ ...base, position: "absolute", visibility: "hidden", fontSize: 100, pointerEvents: "none", left: 0, top: 0 }}>
        {text}
      </span>
      <span className={className} style={{ ...base, fontSize: `calc(${fs} * var(--u))` }}>
        {text}
      </span>
    </>
  );
}

export const at = (x: number, y: number): React.CSSProperties => ({ position: "absolute", left: `calc(${x} * var(--u))`, top: `calc(${y} * var(--v))` });

export default function MoviesUI({
  api,
  front,
  onFront,
  onExplore,
  onReel,
  onBack,
}: {
  api: React.RefObject<MoviesApi>;
  front: number;
  onFront: (i: number) => void;
  onExplore: () => void;
  onReel: () => void;
  onBack: () => void;
}) {
  const [vp, setVp] = useState({ w: 1440, h: 810 });
  const [go, setGo] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const snd = useSyncExternalStore(sound.subscribe, sound.isOn, () => false);

  useEffect(() => {
    const f = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  // the interface starts rising when the room's entrance begins (the page's iris has opened)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!stageGate.waiting) {
        setGo(true);
        window.clearInterval(id);
      }
    }, 40);
    return () => window.clearInterval(id);
  }, []);

  // it fades away as a screen is dived into, and as the visitor leaves
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = root.current;
      if (el) {
        const a = api.current;
        const o = Math.max(0, 1 - a.zoom.p * 1.6) * (a.leaving ? 0 : 1);
        el.style.opacity = String(o);
        el.style.pointerEvents = o < 0.5 ? "none" : "";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [api]);

  const aspect = vp.w / vp.h;
  const fit = Math.min(1, aspect / (1672 / 941));
  const v = vp.h / 941;
  const u = v * fit;

  // each piece: when it arrives
  const rise = (d: number): React.CSSProperties => ({ animation: go ? `moviesRise 1.1s ${d}s both cubic-bezier(.22,1,.36,1)` : undefined, opacity: go ? undefined : 0 });
  const btn = "transition duration-300 ease-out";

  return (
    <div
      ref={root}
      className="pointer-events-none absolute inset-0 z-10 select-none"
      style={{ ["--u" as string]: `${u}px`, ["--v" as string]: `${v}px`, transition: "opacity .25s linear" }}
    >
      <div className="absolute top-0" style={{ left: `calc(50% - ${836 * u}px)`, width: 1672 * u, height: "100%" }}>
        {/* the name */}
        <div style={{ ...at(55, 28), ...rise(0.3) }}>
          <Fit text="BHARGAV MERUGU" width={275} ls="0.18em" style={{ fontFamily: SERIF, fontWeight: 500, color: CREAM, lineHeight: 1 }} />
        </div>
        <div style={{ ...at(357, 44), width: `calc(125 * var(--u))`, height: 1, background: `linear-gradient(90deg, ${GOLD_LINE}, transparent)`, ...rise(0.4) }} />

        {/* top right */}
        <div style={{ ...at(1327, 27), ...rise(0.5), pointerEvents: "auto" }}>
          <button
            onClick={onBack}
            data-cursor="Back"
            className={`${btn} flex items-center justify-center hover:-translate-y-0.5 hover:shadow-[0_0_26px_rgba(228,194,115,0.45)]`}
            style={{ width: `calc(208 * var(--u))`, height: `calc(39 * var(--u))`, borderRadius: 999, border: `${Math.max(1, u * 1.6)}px solid ${GOLD_LINE}`, background: "rgba(5,12,18,0.62)", color: CREAM, fontFamily: SERIF, fontWeight: 500, fontSize: `calc(21 * var(--u))`, gap: `calc(14 * var(--u))` }}
            aria-label="Back to World"
          >
            Back to World <span style={{ fontSize: `calc(24 * var(--u))` }}>→</span>
          </button>
        </div>
        <div style={{ ...at(1564, 34), width: Math.max(1, u * 1.6), height: `calc(25 * var(--v))`, background: GOLD_LINE, ...rise(0.55) }} />
        <div style={{ ...at(1591, 22), ...rise(0.6), pointerEvents: "auto" }}>
          <button
            onClick={() => sound.set(!sound.isOn())}
            data-cursor={snd ? "Mute" : "Sound"}
            aria-label={snd ? "Turn sound off" : "Turn sound on"}
            aria-pressed={snd}
            className={`${btn} flex items-center justify-center hover:scale-105 hover:shadow-[0_0_26px_rgba(228,194,115,0.45)]`}
            style={{ width: `calc(48 * var(--u))`, height: `calc(48 * var(--u))`, borderRadius: 999, border: `${Math.max(1, u * 1.6)}px solid ${GOLD_LINE}`, background: "rgba(5,12,18,0.62)", color: CREAM }}
          >
            <svg viewBox="0 0 24 24" style={{ width: `calc(24 * var(--u))`, height: `calc(24 * var(--u))` }} fill="currentColor">
              <path d="M3 9v6h4l5 4V5L7 9H3z" />
              {snd ? <path d="M14.5 8.5a5 5 0 010 7M17 6a8.5 8.5 0 010 12" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" /> : <path d="M15 9l6 6M21 9l-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
            </svg>
          </button>
        </div>

        {/* the title block */}
        <div style={{ ...at(72, 140), transform: "translateY(-82%)", ...rise(0.5) }}>
          <Fit text="THE MOVIE COLLECTION" width={336} ls="0.34em" style={{ fontFamily: SERIF, fontWeight: 600, color: GOLD, lineHeight: 1 }} />
        </div>
        <div style={{ ...at(427, 134), width: `calc(73 * var(--u))`, height: 1, background: `linear-gradient(90deg, ${GOLD_LINE}, transparent)`, ...rise(0.55) }} />
        <div style={{ ...at(70, 262), transform: "translateY(-80%)", ...rise(0.65) }}>
          <Fit text="Movies" width={448} ls="-0.01em" style={{ fontFamily: SERIF, fontWeight: 600, color: CREAM, lineHeight: 1, textShadow: "0 4px 30px rgba(0,0,0,0.45)" }} />
        </div>
        <div style={{ ...at(74, 305), transform: "translateY(-80%)", ...rise(0.85) }}>
          <Fit text="Light becomes a world." width={329} style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", color: CREAM, lineHeight: 1 }} />
        </div>
        <div style={{ ...at(72, 328), width: `calc(88 * var(--u))`, height: Math.max(2, u * 2), background: `linear-gradient(90deg, ${GOLD}, ${GOLD_LINE})`, ...rise(0.95) }} />
        <div style={{ ...at(70, 366), transform: "translateY(-84%)", ...rise(1.0) }}>
          <Fit text="Explore the stories and the craft" width={347} style={{ fontFamily: SANS, fontWeight: 300, color: "#dedacd", lineHeight: 1 }} />
        </div>
        <div style={{ ...at(70, 395), transform: "translateY(-84%)", ...rise(1.05) }}>
          <Fit text="behind the frame." width={186} style={{ fontFamily: SANS, fontWeight: 300, color: "#dedacd", lineHeight: 1 }} />
        </div>

        {/* the two buttons */}
        <div style={{ ...at(64, 426), ...rise(1.15), pointerEvents: "auto" }}>
          <button
            onClick={onExplore}
            data-cursor="Explore"
            aria-label="Explore films"
            className={`${btn} flex items-center justify-center hover:-translate-y-0.5 hover:brightness-110 hover:shadow-[0_0_40px_rgba(228,194,115,0.6)]`}
            style={{ width: `calc(210 * var(--u))`, height: `calc(45 * var(--u))`, borderRadius: 999, background: "linear-gradient(180deg,#fadf98 0%,#e2b655 55%,#c99a42 100%)", color: "#3a2608", fontFamily: SERIF, fontWeight: 600, fontSize: `calc(24 * var(--u))`, gap: `calc(14 * var(--u))`, boxShadow: "0 0 26px rgba(228,194,115,0.28), inset 0 1px 0 rgba(255,255,255,0.5)" }}
          >
            Explore films <span style={{ fontSize: `calc(26 * var(--u))` }}>→</span>
          </button>
        </div>
        <div style={{ ...at(291, 426), ...rise(1.22), pointerEvents: "auto" }}>
          <button
            onClick={onReel}
            data-cursor="Play"
            aria-label="Watch showreel"
            className={`${btn} flex items-center justify-center hover:-translate-y-0.5 hover:shadow-[0_0_30px_rgba(228,194,115,0.4)]`}
            style={{ width: `calc(199 * var(--u))`, height: `calc(41 * var(--u))`, marginTop: `calc(2 * var(--u))`, borderRadius: 999, border: `${Math.max(1, u * 1.3)}px solid rgba(202,163,82,0.85)`, background: "rgba(5,12,18,0.55)", color: CREAM, fontFamily: SERIF, fontWeight: 500, fontSize: `calc(21 * var(--u))`, gap: `calc(13 * var(--u))` }}
          >
            <svg viewBox="0 0 10 12" style={{ width: `calc(14 * var(--u))`, height: `calc(16 * var(--u))` }} fill={CREAM}>
              <path d="M0 0l10 6-10 6z" />
            </svg>
            Watch showreel
          </button>
        </div>

        {/* the carousel caption, arrows and progress */}
        <div style={{ ...at(82, 905), transform: "translateY(-80%)", ...rise(1.35) }}>
          <span key={front} style={{ display: "inline-block", animation: "moviesFade .6s both" }}>
            <Fit text={NAMES[front]} width={125 * (NAMES[front].length / 14)} style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", color: CREAM, lineHeight: 1 }} />
          </span>
        </div>
        {[
          { x: 238, dir: -1, label: "Previous" },
          { x: 287, dir: 1, label: "Next" },
        ].map((a) => (
          <div key={a.dir} style={{ ...at(a.x, 881), ...rise(1.4), pointerEvents: "auto" }}>
            <button
              onClick={() => onFront((front + a.dir + 3) % 3)}
              data-cursor={a.label}
              aria-label={`${a.label} film set`}
              className={`${btn} flex items-center justify-center hover:scale-110 hover:shadow-[0_0_22px_rgba(228,194,115,0.5)]`}
              style={{ width: `calc(35 * var(--u))`, height: `calc(35 * var(--u))`, borderRadius: 999, border: `${Math.max(1, u * 1.5)}px solid ${GOLD_LINE}`, background: "rgba(5,12,18,0.4)", color: GOLD, fontFamily: SANS, fontSize: `calc(19 * var(--u))` }}
            >
              {a.dir < 0 ? "←" : "→"}
            </button>
          </div>
        ))}
        <div style={{ ...at(348, 897), width: `calc(280 * var(--u))`, height: Math.max(2, u * 2), background: "rgba(255,255,255,0.28)", ...rise(1.45) }}>
          <div style={{ width: `${((front + 1) / 3) * 100}%`, height: "100%", background: `linear-gradient(90deg, ${GOLD}, #f6dc95)`, boxShadow: "0 0 10px rgba(228,194,115,0.6)", transition: "width .7s cubic-bezier(.22,1,.36,1)" }} />
        </div>

        <div style={{ ...at(1318, 903), transform: "translateY(-80%)", ...rise(1.5) }}>
          <Fit text="Concept visuals · Project content to be added" width={325} style={{ fontFamily: SERIF, fontWeight: 400, fontStyle: "italic", color: "rgba(246,236,213,0.72)", lineHeight: 1 }} />
        </div>
      </div>
    </div>
  );
}
