"use client";
import { useEffect, useRef, useState } from "react";
import { stageGate } from "@/lib/stageGate";
import type { MoviesApi } from "@/components/three/movies/state";
import { Fit, at } from "@/components/sections/MoviesUI";

/**
 * The interface of the Short Films & AI Films screening room, written as live text over the 3D room, at the client's design positions
 * (design pixels; `--u` is one design pixel on screen).
 */
const GOLD = "#f0c05a";
const GOLD_LINE = "#caa352";
const CREAM = "#f6ecd5";
const CYAN = "#33d9ff";
const SERIF = "var(--f-serif), Georgia, serif";
const SANS = "var(--f-sans), system-ui, sans-serif";

export const SHORTS = [
  { id: "short", kind: "Featured short film", tag: "Short film", title: "I’M RIGHT HERE", cta: "Explore film" },
  { id: "ai", kind: "Featured AI film", tag: "AI film", title: "A MIRROR IN THE VILLAGE", cta: "Explore film" },
  { id: "soon", kind: "Coming soon", tag: "Upcoming", title: "New stories ahead", cta: "Explore" },
] as const;
export const FILTERS = [
  { label: "All Films", ids: [0, 1, 2] },
  { label: "Short Films", ids: [0] },
  { label: "AI Films", ids: [1] },
  { label: "Upcoming", ids: [2] },
];

export default function ShortsUI({ api, front, filter, onFilter, onFront, onPlay, onExplore, onBack }: { api: React.RefObject<MoviesApi>; front: number; filter: number; onFilter: (i: number) => void; onFront: (film: number) => void; onPlay: () => void; onExplore: () => void; onBack: () => void }) {
  const [vp, setVp] = useState({ w: 1440, h: 810 });
  const [go, setGo] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!stageGate.waiting) {
        setGo(true);
        window.clearInterval(id);
      }
    }, 40);
    return () => window.clearInterval(id);
  }, []);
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

  const v = vp.h / 941;
  const u = v * Math.min(1, vp.w / vp.h / (1672 / 941));
  const rise = (d: number): React.CSSProperties => ({ animation: go ? `moviesRise 1s ${d}s both cubic-bezier(.22,1,.36,1)` : undefined, opacity: go ? undefined : 0 });
  const line = (x: number, y: number, w: number, d: number): React.CSSProperties => ({ ...at(x, y), width: `calc(${w} * var(--u))`, height: Math.max(1, u * 1.5), background: `linear-gradient(90deg, transparent, ${GOLD_LINE}, transparent)`, ...rise(d) });
  const ids = FILTERS[filter].ids;
  const pos = Math.max(0, ids.indexOf(front));
  const step = (d: number) => onFront(ids[(pos + d + ids.length) % ids.length]);
  const cur = SHORTS[front];
  const cards = [(front + 1) % 3, (front + 2) % 3];
  const edge = Math.max(1, u * 1.6);
  const pad2 = (n: number) => String(n).padStart(2, "0");

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-10 select-none" style={{ ["--u" as string]: `${u}px`, ["--v" as string]: `${v}px`, transition: "opacity .25s linear" }}>
      <div className="absolute top-0" style={{ left: `calc(50% - ${836 * u}px)`, width: 1672 * u, height: "100%" }}>
        {/* brand */}
        <div style={{ ...at(86, 22), ...rise(0.2), display: "flex", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/reel-icon.png" alt="" style={{ width: `calc(68 * var(--u))`, height: `calc(68 * var(--u))`, objectFit: "contain", filter: "grayscale(1) brightness(2.6)" }} />
          <span style={{ width: Math.max(1, u * 1.5), height: `calc(58 * var(--u))`, background: GOLD_LINE, marginLeft: `calc(14 * var(--u))` }} />
        </div>
        <div style={{ ...at(187, 52), transform: "translateY(-85%)", ...rise(0.25) }}>
          <Fit text="MAKE YOUR VISUALS" width={331} ls="-0.005em" style={{ fontFamily: SANS, fontWeight: 700, color: CREAM, lineHeight: 1 }} />
        </div>
        <div style={{ ...at(188, 73), transform: "translateY(-85%)", ...rise(0.3) }}>
          <Fit text="We fix your vision." width={245} ls="0.16em" style={{ fontFamily: SANS, fontWeight: 500, color: GOLD, lineHeight: 1 }} />
        </div>

        {/* title and filters */}
        <div style={{ ...at(93, 166), transform: "translateY(-82%)", ...rise(0.35) }}>
          <Fit text="Short Films & AI Films" width={645} style={{ fontFamily: SERIF, fontWeight: 600, color: CREAM, lineHeight: 1, textShadow: "0 4px 30px rgba(0,0,0,0.5)" }} />
        </div>
        <div style={line(773, 154, 150, 0.45)} />
        {[[953, 133], [1106, 145], [1272, 144], [1437, 144]].map(([x, w], i) => (
          <div key={i} style={{ ...at(x, 133), ...rise(0.45 + i * 0.07), pointerEvents: "auto" }}>
            <button
              onClick={() => onFilter(i)}
              aria-pressed={filter === i}
              data-cursor="Filter"
              className="transition duration-300 hover:-translate-y-0.5"
              style={{ width: `calc(${w} * var(--u))`, height: `calc(37 * var(--u))`, borderRadius: `calc(11 * var(--u))`, border: `${edge}px solid ${filter === i ? CYAN : "rgba(255,255,255,0.7)"}`, background: filter === i ? "rgba(51,217,255,0.12)" : "rgba(5,10,16,0.62)", color: CREAM, fontFamily: SANS, fontWeight: 500, fontSize: `calc(17 * var(--u))`, boxShadow: filter === i ? "0 0 18px rgba(51,217,255,0.55), inset 0 0 12px rgba(51,217,255,0.25)" : undefined }}
            >
              {FILTERS[i].label}
            </button>
          </div>
        ))}
        <div style={{ ...at(1382, 29), ...rise(0.3), pointerEvents: "auto" }}>
          <button onClick={onBack} data-cursor="Back" aria-label="Back to World" className="flex items-center justify-center transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_26px_rgba(240,192,90,0.5)]" style={{ width: `calc(199 * var(--u))`, height: `calc(41 * var(--u))`, borderRadius: `calc(9 * var(--u))`, border: `${edge}px solid ${GOLD}`, background: "rgba(5,10,16,0.6)", color: CREAM, fontFamily: SANS, fontWeight: 500, fontSize: `calc(18 * var(--u))`, gap: `calc(12 * var(--u))` }}>
            <span>←</span> Back to World
          </button>
        </div>

        {/* the featured film */}
        <div key={`k${front}`} style={{ ...at(133, 253), transform: "translateY(-80%)", animation: go ? "moviesFade .6s both" : undefined }}>
          <Fit text={cur.kind.toUpperCase()} width={257 * (cur.kind.length / 19)} ls="0.28em" style={{ fontFamily: SANS, fontWeight: 500, color: CREAM, lineHeight: 1 }} />
        </div>
        <div style={{ ...at(133, 273), width: `calc(55 * var(--u))`, height: Math.max(2, u * 2), background: GOLD, ...rise(0.9) }} />
        <div style={{ ...at(1063, 253), transform: "translate(-100%,-80%)", ...rise(0.95) }}>
          <Fit text="Concept preview" width={128} style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", color: "rgba(246,236,213,0.85)", lineHeight: 1 }} />
        </div>
        <div key={`t${front}`} style={{ ...at(133, 643), transform: "translateY(-80%)", animation: go ? "moviesFade .7s .1s both" : undefined }}>
          <Fit text={cur.title.toUpperCase()} width={488 * (cur.title.length / 14)} style={{ fontFamily: SERIF, fontWeight: 600, color: CREAM, lineHeight: 1, textShadow: "0 4px 30px rgba(0,0,0,0.6)" }} />
        </div>
        <div style={{ ...at(133, 670), ...rise(1.05), pointerEvents: "auto" }}>
          <button onClick={onPlay} data-cursor="Play" aria-label="Watch preview" className="flex items-center justify-center transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_34px_rgba(240,192,90,0.6)]" style={{ width: `calc(248 * var(--u))`, height: `calc(48 * var(--u))`, borderRadius: `calc(7 * var(--u))`, background: "linear-gradient(180deg,#ffc94d,#f0a91c)", color: "#2a1a03", fontFamily: SANS, fontWeight: 600, fontSize: `calc(20 * var(--u))`, gap: `calc(14 * var(--u))` }}>
            <svg viewBox="0 0 10 12" style={{ width: `calc(18 * var(--u))`, height: `calc(20 * var(--u))` }} fill="#1a1002"><path d="M0 0l10 6-10 6z" /></svg>
            Watch preview
          </button>
        </div>
        <div style={{ ...at(403, 670), ...rise(1.12), pointerEvents: "auto" }}>
          <button onClick={onExplore} data-cursor="Explore" aria-label="View film" className="flex items-center justify-center transition duration-300 hover:-translate-y-0.5 hover:bg-white/10" style={{ width: `calc(187 * var(--u))`, height: `calc(48 * var(--u))`, borderRadius: `calc(7 * var(--u))`, border: `${edge}px solid rgba(255,255,255,0.8)`, background: "rgba(5,10,16,0.5)", color: CREAM, fontFamily: SANS, fontWeight: 500, fontSize: `calc(20 * var(--u))`, gap: `calc(12 * var(--u))` }}>
            View film <span>→</span>
          </button>
        </div>

        {/* carousel */}
        <div style={line(340, 795, 132, 1.2)} />
        <div style={line(773, 795, 130, 1.2)} />
        {[[501, -1, "Previous"], [701, 1, "Next"]].map(([x, d, l]) => (
          <div key={String(l)} style={{ ...at(x as number, 779), ...rise(1.25), pointerEvents: "auto" }}>
            <button onClick={() => step(d as number)} data-cursor={String(l)} aria-label={`${l} film`} className="flex items-center justify-center transition duration-300 hover:scale-110 hover:bg-white/10" style={{ width: `calc(43 * var(--u))`, height: `calc(34 * var(--u))`, borderRadius: `calc(7 * var(--u))`, border: `${edge}px solid rgba(255,255,255,0.7)`, background: "rgba(5,10,16,0.6)", color: CREAM, fontFamily: SANS, fontSize: `calc(18 * var(--u))` }}>
              {(d as number) < 0 ? "‹" : "›"}
            </button>
          </div>
        ))}
        <div style={{ ...at(626, 797), transform: "translate(-50%,-50%)", ...rise(1.3), fontFamily: SANS, fontWeight: 400, color: CREAM, fontSize: `calc(19 * var(--u))`, letterSpacing: "0.12em", whiteSpace: "nowrap" }} aria-live="polite">
          {pad2(pos + 1)} / {pad2(ids.length)}
        </div>

        {/* the panel of stories */}
        <div style={{ ...at(1158, 247), transform: "translateY(-80%)", ...rise(0.8) }}>
          <Fit text="Choose a story" width={228} style={{ fontFamily: SERIF, fontWeight: 600, color: CREAM, lineHeight: 1 }} />
        </div>
        <div style={{ ...at(1407, 238), width: `calc(166 * var(--u))`, height: Math.max(1, u * 1.5), background: `linear-gradient(90deg, ${GOLD_LINE}, transparent)`, ...rise(0.85) }} />
        {cards.map((film, i) => {
          const s = SHORTS[film];
          const y0 = i === 0 ? 379 : 608;
          const dy = i === 0 ? 0 : 0;
          return (
            <div key={`${front}-${i}`} style={{ animation: go ? "moviesFade .6s both" : undefined, opacity: go ? undefined : 0 }}>
              <div style={{ ...at(1175, y0 + dy), transform: "translateY(-80%)" }}>
                <Fit text={s.tag.toUpperCase() === "UPCOMING" ? "Upcoming" : s.tag.toUpperCase()} width={s.tag === "Upcoming" ? 82 : s.tag === "AI film" ? 56 : 90} ls={s.tag === "Upcoming" ? "0.02em" : "0.12em"} style={{ fontFamily: SANS, fontWeight: 500, color: CYAN, lineHeight: 1 }} />
                <span style={{ display: "inline-block", width: `calc(26 * var(--u))`, height: 1, background: CYAN, marginLeft: `calc(12 * var(--u))`, verticalAlign: "middle" }} />
              </div>
              <div style={{ ...at(1175, i === 0 ? 432 : 654), transform: "translateY(-50%)", width: `calc(215 * var(--u))` }}>
                <div style={{ fontFamily: SERIF, fontWeight: 600, color: CREAM, fontSize: `calc(30 * var(--u))`, lineHeight: 1.12, textTransform: film === 2 ? "none" : "uppercase", textShadow: "0 2px 16px rgba(0,0,0,0.7)" }}>{s.title}</div>
              </div>
              <div style={{ ...at(1175, i === 0 ? 488 : 716), transform: "translateY(-80%)", pointerEvents: "auto" }}>
                <button onClick={() => onFront(film)} data-cursor="Open" className="transition hover:translate-x-1" style={{ color: GOLD, fontFamily: SANS, fontWeight: 500, fontSize: `calc(18 * var(--u))`, whiteSpace: "nowrap" }}>
                  {s.cta} →
                </button>
              </div>
              <div style={{ ...at(1560, i === 0 ? 491 : 725), transform: "translate(-100%,-80%)", fontFamily: SERIF, fontStyle: "italic", color: "rgba(246,236,213,0.8)", fontSize: `calc(15 * var(--u))`, whiteSpace: "nowrap" }}>Concept preview</div>
            </div>
          );
        })}

        {/* footer line */}
        <div style={{ ...at(64, 914), transform: "translateY(-80%)", ...rise(1.4) }}>
          <Fit text="Stories made to stay with you." width={331} style={{ fontFamily: SERIF, fontWeight: 500, fontStyle: "italic", color: CREAM, lineHeight: 1 }} />
        </div>
        <div style={line(430, 910, 948, 1.45)} />
        <div style={{ ...at(1607, 914), transform: "translate(-100%,-80%)", ...rise(1.5), pointerEvents: "auto" }}>
          <button onClick={onExplore} data-cursor="Explore" className="transition hover:-translate-x-1" style={{ color: GOLD, fontFamily: SANS, fontWeight: 500, fontSize: `calc(22 * var(--u))`, whiteSpace: "nowrap" }}>
            Explore all films →
          </button>
        </div>
      </div>
    </div>
  );
}
